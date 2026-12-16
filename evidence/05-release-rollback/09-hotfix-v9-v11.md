# 09 热修复发布链 v9 → v10 → v11（2026-12-16 实测）

- **来源**：VirtualBox k3s 单节点集群（docker 虚机，6 vCPU / 6GB），`kubectl set image` 滚动更新。
- **采集时间**：2026-12-16 17:10–17:51（北京时间）。
- **目的**：修复并发核验失败笔返回 500 的缺陷（见 `evidence/business-flow/06-concurrency-competition.md`），两次热修复发布并复测。

## 发布链

| 版本 | 变更 | 发布方式 | 结果 |
| --- | --- | --- | --- |
| v9 | 基线（修复前） | — | 并发失败笔 500 INTERNAL_ERROR |
| v10 | GlobalExceptionHandler 增加 DuplicateKeyException → 409 | `kubectl set image` | 仍 500：堆栈显示真实异常是 DeadlockLoserDataAccessException（INSERT 死锁），未被新映射覆盖 |
| v11 | 再补 DeadlockLoserDataAccessException / CannotAcquireLockException → 409 | `kubectl set image` | 失败笔实测 HTTP 409 DUPLICATE_CHECKIN，胜者 200 |

镜像构建走 Dockerfile.fast（`FROM eclipse-temurin:21-jre` + COPY jar），`docker build → docker save → ctr -n k8s.io images import` 离线导入 k3s containerd。

## v10 滚动更新实录（17:10）

```text
deployment.apps/g12-backend image updated
Waiting for deployment "g12-backend" rollout to finish: 1 old replicas are pending termination...
Waiting for deployment "g12-backend" rollout to finish: 1 old replicas are pending termination...
deployment "g12-backend" successfully rolled out
NAME                           READY   UP-TO-DATE   AVAILABLE   AGE
deployment.apps/g12-backend    2/2     2            2           19d
NAME                                     DESIRED   CURRENT   READY   AGE
replicaset.apps/g12-backend-5ff889f4c9   0         0         0       18d
replicaset.apps/g12-backend-64dd499f66   2         2         2       10m
replicaset.apps/g12-backend-69dbbc58b    0         0         0       19d
replicaset.apps/g12-backend-79f4cddc67   0         0         0       18d
replicaset.apps/g12-backend-7d8df59d44   0         0         0       18d
replicaset.apps/g12-backend-9f74bc8d5    0         0         0       3h22m
```

## v11 发布与复测（17:44–17:51）

```text
deployment.apps/g12-backend image updated
Waiting for deployment "g12-backend" rollout to finish: 1 out of 2 new replicas have been updated...
Waiting for deployment "g12-backend" rollout to finish: 1 out of 2 new replicas have been updated...
Waiting for deployment "g12-backend" rollout to finish: 1 out of 2 new replicas have been updated...
Waiting for deployment "g12-backend" rollout to finish: 1 old replicas are pending termination...
Waiting for deployment "g12-backend" rollout to finish: 1 old replicas are pending termination...
deployment "g12-backend" successfully rolled out
```

复测（17:51，C2 双笔并发核验同一码）：

```text
{"t":"2026-12-16 17:51:08.862","test":"C2-double-checkin","apply":38,"code":"185711","http":200,"body":"{\"code\":0,\"message\":\"ok\",\"data\":{\"recordId\":34,\"visitorName\":\"并发访客37\",\"visitTime\":\"2026-12-16 17:51:08\",\"result\":\"PASS\"}}"}
{"t":"2026-12-16 17:51:08.941","test":"C2-double-checkin","apply":38,"code":"185711","http":400,"body":"{\"code\":40002,\"message\":\"当前状态不允许该操作\",\"data\":null}"}
```

本轮两请求到达有先后，败者被状态机以 400 STATE_NOT_ALLOWED 拦截（同样是合法拒绝）；随后 17:56 循环压测在真正同时到达的窗口抓到 **409 DUPLICATE_CHECKIN**（胜者 200 recordId=35），原始输出见 `evidence/_raw/business-flow/c2-race-loop.txt`。两条拒绝路径（状态机 400 / 唯一键与死锁 409）均实测命中。

## 观察结论

1. 两次热修复均走标准 `kubectl set image` 滚动更新，旧 ReplicaSet 缩 0、新 ReplicaSet 接管，服务不中断；
2. v10 发布后复测仍 500 是重要证据：**修复必须以异常堆栈为准**（Spring 把 MySQL 死锁翻译为 DeadlockLoserDataAccessException，而非想当然的 DuplicateKeyException），据此补 v11 才闭环；
3. 滚动更新刚结束时 Service 可能仍路由到 Terminating 旧 Pod，复测需等旧 Pod 退净（17:51 首轮曾因此打到旧 v10 Pod）。