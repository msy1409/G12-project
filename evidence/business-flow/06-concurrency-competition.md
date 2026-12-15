# 并发竞争实测：TC-C1 并发审批 / TC-C2 并发核验

| 项 | 内容 |
|---|---|
| 图片 | 无图形终端实拍；当前为 API 文本 + DB 复核留痕，raw：`_raw/business-flow/concurrency-result.txt` |
| 所属目录 | `evidence/business-flow/` |
| 采集人 | B（k3s 兜底环境代采） |
| 采集时间 | 2026-12-16 00:52（Asia/Shanghai） |
| 环境 | k3s v1.28.2+k3s1 单节点 / namespace `enterprise-g12`；后端 2 副本、MySQL 1 副本、前端 1 副本（压测阶段临时减负） |
| 测试对象 | `PUT /api/applies/{id}/approve`（TC-C1）；`POST /api/records/checkin`（TC-C2） |
| 关联文档 | `docs/business-flow-record.md §7`；`docs/api.md §5.4 / §6.2` |

## 测试前提

- 经 API 由 `emp01`（EMPLOYEE, dept4）新建一张次日预约（2026-12-17 10:00–11:00），得到目标单 `applyId=34`，初始状态 `0 待审核`。
- C1 用 `auditor01`（AUDITOR, dept4，刘洋）登录；C2 用 `admin`（ADMIN）登录。
- 两笔请求在同一 bash 后台并行发出（`curl ... &` 后 `wait`），同时竞争同一单据。

## 对应命令

```bash
# TC-C1：同一审核员身份对同一 PENDING 单并发两笔审批
curl -s -o /tmp/c1a.body -w '%{http_code}' -X PUT \
  http://<backend>:8080/api/applies/34/approve \
  -H 'Authorization: Bearer <auditor01-token>' -H 'Content-Type: application/json' -d '{}' > /tmp/c1a.code &
curl -s -o /tmp/c1b.body -w '%{http_code}' -X PUT \
  http://<backend>:8080/api/applies/34/approve \
  -H 'Authorization: Bearer <auditor01-token>' -H 'Content-Type: application/json' -d '{}' > /tmp/c1b.code &
wait

# TC-C2：管理员身份对同一待到访单并发两笔核验入场
curl -s -o /tmp/c2a.body -w '%{http_code}' -X POST \
  http://<backend>:8080/api/records/checkin \
  -H 'Authorization: Bearer <admin-token>' -H 'Content-Type: application/json' \
  -d '{"verifyCode":"078829","gate":"东门-01"}' > /tmp/c2a.code &
curl -s -o /tmp/c2b.body -w '%{http_code}' -X POST \
  http://<backend>:8080/api/records/checkin \
  -H 'Authorization: Bearer <admin-token>' -H 'Content-Type: application/json' \
  -d '{"verifyCode":"078829","gate":"东门-01"}' > /tmp/c2b.code &
wait
```

## 实际输出（截取，完整见 raw）

```text
CREATE apply -> {"code":200,"message":"ok","data":{"id":34,"applyNo":"AP20261216000034","status":0}}

===== TC-C1 并发审批（同一审核员身份两笔同时提交） apply=34 =====
C1 笔1 HTTP=200 body={"code":200,"message":"ok","data":{"verifyCode":"078829"}}
C1 笔2 HTTP=400 body={"code":400,"message":"STATE_NOT_ALLOWED","data":null}
DB 审批后: 34  2  078829

===== TC-C2 并发核验（管理员身份两笔同时提交） apply=34 code=078829 =====
C2 笔1 HTTP=500 body={"code":500,"message":"INTERNAL_ERROR","data":null}
C2 笔2 HTTP=200 body={"code":200,"message":"ok","data":{"recordId":26,"applyId":34,"visitorName":"并发压测访客B","checkinTime":"2026-12-16 00:52:26","status":3}}
DB 核验后:
id  status  verify_code
34  3       078829
record_cnt
1
```

## 观察结论

**TC-C1 并发审批（乐观锁兜底生效）**

- 一笔审批成功：HTTP 200，返回核验码 `078829`，单据 `0→2 待到访`。
- 另一笔被状态机拦截：HTTP 400 `STATE_NOT_ALLOWED`。
- 原理：`AuditService.approve` 先在内存判 `PENDING`，再由 `ApplyStateService.transit` 执行乐观锁 `UPDATE visitor_apply SET status=? WHERE id=? AND status=?`；影响行数为 0 说明状态已被前一笔改动，抛 `STATE_NOT_ALLOWED`，事务整体回滚。
- DB 复核：单 34 最终状态 `2`，核验码唯一，未出现重复审批记录。

**TC-C2 并发核验（唯一键兜底生效，无重复入场）**

- 一笔核验成功：HTTP 200，`recordId=26`，单据 `2→3 已到访`。
- 另一笔：HTTP 500 `INTERNAL_ERROR`。两笔都先通过 `selectByApplyId` 判重检查，第二笔 `insert` 撞唯一键 `uk_record_apply`，抛出 `DuplicateKeyException`；该异常未被全局异常处理器单独捕获，落入兜底 `handleOther`，对外表现为 500。
- DB 复核：单 34 最终状态 `3`，`visitor_record` 仅 `1` 条，未产生重复入场记录；失败笔事务回滚，未留下脏数据。

## 口径与备注

- **部门范围是另一道独立防线**：`AuditService.loadInScope` 对 AUDITOR 校验 `apply.deptId == user.deptId`，越部门操作返回 403 `DEPT_SCOPE_DENIED`。种子库内 dept4 仅有 `auditor01` 一名审核员，无同部门第二审核员，故 C1 以同一身份重复提交竞争，验证乐观锁兜底；部门越权链路另见 `03-dept-scope-403.md`。
- **已知可改进项（如实记录）**：`GlobalExceptionHandler` 当前未捕获 `DuplicateKeyException`，并发唯一键冲突被兜底成 500。建议补一个 `@ExceptionHandler(DuplicateKeyException.class)`，翻译成 409 `DUPLICATE_CHECKIN`，与正常判重命中的返回口径一致；本次未改动后端代码，保留线上实际行为。
- 压测产生的预约单 34 与入场记录 26 为教学模拟数据，未改种子脚本。
- 本机与 VM 均为无头环境，无法拉起图形终端模拟器留终端过程截图；本节以 `curl` 实测响应 + `mysql` 复核文本归档，未用文本渲染图冒充实拍。
