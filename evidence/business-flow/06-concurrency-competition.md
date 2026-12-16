# 并发竞争实测：TC-C1 并发审批 / TC-C2 并发核验

| 项 | 内容 |
|---|---|
| 图片 | 无图形终端实拍；当前为 API 文本 + DB 复核留痕，raw：`_raw/business-flow/concurrency-result.txt`、`_raw/business-flow/c2-race-loop.txt`、`_raw/business-flow/c2-result.txt` |
| 所属目录 | `evidence/business-flow/` |
| 采集人 | B（k3s 兜底环境代采） |
| 采集时间 | 2026-12-16 17:51–17:56（Asia/Shanghai，v11 复测）；首轮 00:52 记录见文末历史口径 |
| 环境 | k3s v1.28.2+k3s1 单节点 / namespace `enterprise-g12`；后端 `g12-api:v11` 2 副本、MySQL 1 副本、前端 2 副本 |
| 测试对象 | `PUT /api/applies/{id}/approve`（TC-C1）；`POST /api/records/checkin`（TC-C2） |
| 关联文档 | `docs/business-flow-record.md §7`；`docs/api.md §5.4 / §6.2` |

## 测试前提

- 经 API 由 `emp01`（EMPLOYEE, dept4）新建次日预约（2026-12-17 10:00–11:00）：C1 目标单 `applyId=39`，C2 竞争轮目标单 `applyId=40`，初始状态 `0 待审核`。
- C1 用 `auditor01`（AUDITOR, dept4，刘洋）登录；C2 用 `admin`（ADMIN）登录。
- 两笔请求在同一 bash 后台并行发出（`curl ... &` 后 `wait`），同时竞争同一单据。

## 对应命令

```bash
# TC-C1：同一审核员身份对同一 PENDING 单并发两笔审批
curl -s -o /tmp/c1a.body -w '%{http_code}' -X PUT \
  http://<backend>:8080/api/applies/39/approve \
  -H 'Authorization: Bearer <auditor01-token>' -H 'Content-Type: application/json' -d '{}' > /tmp/c1a.code &
curl -s -o /tmp/c1b.body -w '%{http_code}' -X PUT \
  http://<backend>:8080/api/applies/39/approve \
  -H 'Authorization: Bearer <auditor01-token>' -H 'Content-Type: application/json' -d '{}' > /tmp/c1b.code &
wait

# TC-C2：管理员身份对同一待到访单并发两笔核验入场
curl -s -o /tmp/ra.body -w '%{http_code}' -X POST \
  http://<backend>:8080/api/records/checkin \
  -H 'Authorization: Bearer <admin-token>' -H 'Content-Type: application/json' \
  -d '{"verifyCode":"140901","gate":"东门-01"}' > /tmp/ra.code &
curl -s -o /tmp/rb.body -w '%{http_code}' -X POST \
  http://<backend>:8080/api/records/checkin \
  -H 'Authorization: Bearer <admin-token>' -H 'Content-Type: application/json' \
  -d '{"verifyCode":"140901","gate":"东门-01"}' > /tmp/rb.code &
wait
```

## 实际输出（截取，完整见 raw）

```text
===== TC-C1 并发审批 apply=39（2026-12-16 17:52） =====
C1 笔1 HTTP=200 body={"code":200,"message":"ok","data":{"verifyCode":"776892"}}
C1 笔2 HTTP=400 body={"code":400,"message":"STATE_NOT_ALLOWED","data":null}
DB 复核: 39  2  776892（单 39 最终状态 2 待到访，核验码唯一）

===== TC-C2 并发核验 apply=40 code=140901（2026-12-16 17:56，v11） =====
round1 笔1 HTTP=409 body={"code":409,"message":"DUPLICATE_CHECKIN","data":null}
round1 笔2 HTTP=200 body={"code":200,"message":"ok","data":{"recordId":35,"applyId":40,"visitorName":"并发压测访客R","checkinTime":"2026-12-16 17:55:51","status":3}}
GOT_409 round1

===== TC-C2 另一轮 apply=39 code=776892（2026-12-16 17:54，v11） =====
C2 笔1 HTTP=200 body={"code":200,"message":"ok","data":{"recordId":34,"applyId":39,...,"status":3}}
C2 笔2 HTTP=400 body={"code":400,"message":"STATE_NOT_ALLOWED","data":null}
DB 核验后: 39  3  / record_cnt=1
```

## 观察结论

**TC-C1 并发审批（乐观锁兜底生效）**

- 一笔审批成功：HTTP 200，返回核验码 `776892`，单据 `0→2 待到访`。
- 另一笔被状态机拦截：HTTP 400 `STATE_NOT_ALLOWED`。
- 原理：`AuditService.approve` 先在内存判 `PENDING`，再由 `ApplyStateService.transit` 执行乐观锁 `UPDATE visitor_apply SET status=? WHERE id=? AND status=?`；影响行数为 0 说明状态已被前一笔改动，抛 `STATE_NOT_ALLOWED`，事务整体回滚。
- DB 复核：单 39 最终状态 `2`，核验码唯一，未出现重复审批记录。

**TC-C2 并发核验（两条拒绝路径都实测命中，无重复入场）**

- 一笔核验成功：HTTP 200，`recordId=35`，单据 `2→3 已到访`；DB 复核 `visitor_record` 仅 1 条，失败笔事务回滚无脏数据。
- 失败笔按竞争时序落在两条路径之一：
  1. **状态机先拦**（17:54 轮）：胜者已提交，败者 `selectByApplyId`/状态检查发现单据已 `3 已到访`，HTTP 400 `STATE_NOT_ALLOWED`。
  2. **真并发竞争**（17:56 轮）：两笔同时通过状态检查、同时 `INSERT visitor_record`，InnoDB 死锁检测回滚其中一笔（`MySQLTransactionRollbackException: Deadlock found`），Spring 翻译为 `DeadlockLoserDataAccessException`；`GlobalExceptionHandler.handleLockConflict` 捕获后返回 **HTTP 409 `DUPLICATE_CHECKIN`**。唯一键冲突路径（`DuplicateKeyException`）同样映射 409。
- 结论：无论竞争时序如何，重复入场都被拒绝且只留 1 条记录；竞争冲突对外口径统一为 409。

## 修复闭环（本轮代码改动）

- 首轮（00:52，`g12-api:v9`）实测失败笔为 HTTP 500 `INTERNAL_ERROR`：堆栈定位到 `RecordService.checkin:54` 的 INSERT 死锁，异常类型 `DeadlockLoserDataAccessException`，当时未被单独捕获、落入兜底 `handleOther`。
- 修复：`GlobalExceptionHandler` 新增 `@ExceptionHandler(DuplicateKeyException.class)` 与 `@ExceptionHandler({DeadlockLoserDataAccessException.class, CannotAcquireLockException.class})`，统一翻译 409 `DUPLICATE_CHECKIN`。
- 发布：`kubectl set image` 滚动更新 `g12-api:v9 → v10 → v11`（v10 为唯一键映射版，v11 补死锁映射版），`rollout status/history` 见 `evidence/05-release-rollback/`。
- 复测：v11 上 17:56 轮实测失败笔返回 409，修复闭环完成。

## 口径与备注

- **部门范围是另一道独立防线**：`AuditService.loadInScope` 对 AUDITOR 校验 `apply.deptId == user.deptId`，越部门操作返回 403 `DEPT_SCOPE_DENIED`。种子库内 dept4 仅有 `auditor01` 一名审核员，故 C1 以同一身份重复提交竞争，验证乐观锁兜底；部门越权链路另见 `03-dept-scope-403.md`。
- 压测产生的预约单 39/40 与入场记录 34/35 为教学模拟数据，未改种子脚本。
- 本机与 VM 均为无头环境，无法拉起图形终端模拟器留终端过程截图；本节以 `curl` 实测响应 + `mysql` 复核文本归档，未用文本渲染图冒充实拍。
- 历史口径：首轮 00:52 的 500 记录保留在 `_raw/business-flow/concurrency-result-v9.txt`（如归档）与本节"修复闭环"描述中，未伪造、未抹除。