# 06 —— 重启后实时日志 / 事件 / Pod 状态（运行态实测）

| 项 | 内容 |
|---|---|
| 所属目录 | `evidence/04-logs-events/` |
| 采集时间 | 2026-12-16 00:45（Asia/Shanghai CST） |
| 环境 | k3s v1.28.2+k3s1 单节点，namespace `enterprise-g12` |
| 关联 | `03-k8s-deploy/10-realtime-rerun.md` |

## 对应命令

```bash
kubectl logs -n enterprise-g12 <backend-pod> --tail=40
kubectl logs -n enterprise-g12 <frontend-pod> --tail=20
kubectl logs -n enterprise-g12 <mysql-pod> --tail=20
kubectl describe pod/<backend-pod> -n enterprise-g12
kubectl get events -n enterprise-g12 --sort-by=.lastTimestamp
kubectl get pods -n kube-system
```

## 实测输出（截取，raw：`_raw/04-logs-events/realtime-*.txt`、`_raw/03-k8s-deploy/realtime-events.txt`）

### 后端日志（`realtime-backend-logs.txt`）

```text
Starting VisitorApplication v1.0.0 using Java 21.0.13
Tomcat started on port 8080 (http) with context path '/api'
Started VisitorApplication in 117.382 seconds (process running for 135.696)
HikariPool-1 - Added connection com.mysql.cj.jdbc.ConnectionImpl@...
HikariPool-1 - Start completed.
```

后端 Spring Boot 启动完成、Tomcat 8080、上下文 `/api`，HikariPool 连上 MySQL；日志内无异常栈、无数据库密码或 JWT 明文。

### 前端日志（`realtime-frontend-logs.txt`）

```text
10.42.0.1 - - [15/Dec/2026:16:45:38 +0000] "GET / HTTP/1.1" 200 508 "-" "kube-probe/1.28" "-"
```

Nginx 存活/就绪探针 `GET /` 持续返回 200，前端静态资源正常响应。

### MySQL 日志（`realtime-mysql-logs.txt`）

```text
InnoDB initialization has ended.
Starting XA crash recovery...
XA crash recovery finished.
/mysqlx.sock ... ready for connections. Version: '8.0.46'  port: 3306  MySQL Community Server - GPL.
```

MySQL 8.0.46 启动完成，完成 XA crash recovery（重启后正常的崩溃恢复流程），3306 可接受连接；`--skip-host-cache` 仅为 deprecation 警告，不影响运行。

### 后端 Pod Conditions / Events（`realtime-describe-backend.txt`）

```text
Conditions: Initialized True / Ready True / ContainersReady True / PodScheduled True
QoS Class: Burstable
Events: Scheduled → Pulled(g12-api:v4 already present) → Created → Started
        Startup probe failed: connection refused / context deadline exceeded（启动窗口内，最终成功）
```

### 事件链（`realtime-events.txt`）

- MySQL 初始 `FailedScheduling: pod has unbound immediate PersistentVolumeClaims`，PVC 绑定后 `Scheduled → Pulled → Created → Started`。
- Backend / Frontend 依次 `ScalingReplicaSet → SuccessfulCreate → Pulled → Created → Started`；后端第二个副本由 HPA `SuccessfulRescale: New size: 2; reason: Current number of replicas below Spec.MinReplicas` 拉起。
- 后端启动期两条 `Startup probe failed: connection refused / context deadline exceeded`，属慢启动窗口内探测未就绪，startupProbe 容忍期内转 Ready。
- HPA `FailedGetResourceMetric / FailedComputeMetricsReplicas`：resource metrics API 404（metrics-server 未启用），口径同 `03-k8s-deploy/10-realtime-rerun.md` 备注。

### kube-system（`realtime-kube-system.txt`）

```text
local-path-provisioner-...  1/1  Running
coredns-...                1/1  Running
```

兜底环境按减负口径未部署 metrics-server、traefik、helm-controller；仅保留 local-path-provisioner 与 coredns。

## 观察结论

三个工作负载日志均显示服务在正常工作：后端应用启动并连库、前端探针持续 200、MySQL 完成恢复并对外提供连接；事件链从调度、镜像拉取、容器创建启动到就绪探针完整可追溯，无 CrashLoopBackOff、无 ImagePullBackOff、无 Endpoints 为空。

## 备注

- 本目录历史五份证据（`01`–`05`）对应早期归档；本份 `06` 为重启后实时复跑留痕，二者不互相覆盖。
- 终端过程截图口径同目录 README：兜底环境本地终端模拟器无法在 SSH 会话拉起，各项以 kubectl 实测输出文本留痕，未以文本渲染图冒充实拍。
- 所有日志、事件均已脱敏，不含真实密码、Token 或 kubeconfig 内容。
