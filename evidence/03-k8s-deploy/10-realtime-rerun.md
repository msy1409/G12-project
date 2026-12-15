# 10 —— 集群重启后实时复跑（运行态实测，非历史归档）

| 项 | 内容 |
|---|---|
| 所属目录 | `evidence/03-k8s-deploy/` |
| 采集人 | 本组（k3s 兜底环境实测） |
| 采集时间 | 2026-12-16 00:45（Asia/Shanghai CST） |
| 环境 | k3s v1.28.2+k3s1 单节点（Ubuntu 22.04.5 / 内核 6.8.0-138 / containerd 1.7.6-k3s1），namespace `enterprise-g12` |
| 关联文档 | `docs/runbook.md §7`、`k8s/06-backend.yaml`、`k8s/07-frontend.yaml` |

## 背景与口径

本轮虚拟机重启后，k3s 的 kine（SQLite）业务对象被重置（namespace、工作负载、Service、PVC 绑定关系均清空），已按仓库 `k8s/` 清单按序重新 apply：namespace → ConfigMap `g12-config` → 真实 Secret `g12-secret` → ConfigMap `g12-mysql-init` → StorageClass/PV/PVC → MySQL → Backend → Frontend → Ingress → HPA。MySQL 数据落在 hostPath `/data/g12-mysql`（PV `reclaimPolicy: Retain`），重启后库表与种子数据完整保留，未重灌。

> 本份是**重启后实时复跑**的运行态结论，与目录内 `05-get-all.md` 等历史归档互为对照，不互相覆盖。

## 对应命令

```bash
kubectl get nodes -o wide
kubectl get deploy,pods,svc,endpoints,pvc,ingress,hpa -n enterprise-g12 -o wide
kubectl get pv,pvc -n enterprise-g12
kubectl get events -n enterprise-g12 --sort-by=.lastTimestamp
kubectl get pods -n kube-system
kubectl describe hpa g12-backend-hpa -n enterprise-g12
# 健康 / 登录（token 不落盘）
kubectl exec <backend-pod> -- curl -s http://localhost:8080/api/actuator/health
kubectl exec <backend-pod> -- curl -s -o /dev/null -w '%{http_code}' -X POST http://localhost:8080/api/auth/login ...
```

## 实测输出（截取，raw：`_raw/03-k8s-deploy/realtime-*.txt`）

**工作负载与 Pod**（`realtime-get-all.txt`）：

```text
NAME                           READY   UP-TO-DATE   AVAILABLE   IMAGES
deployment.apps/g12-mysql      1/1     1            1           mysql:8.0
deployment.apps/g12-frontend   2/2     2            2           g12-web:v7
deployment.apps/g12-backend    2/2     2            2           g12-api:v4

pod/g12-mysql-5dbdfc88c-hvlmv      1/1   Running   10.42.0.129
pod/g12-backend-78bfd598cb-zct5v    1/1   Running   10.42.0.130
pod/g12-frontend-5b68bddbc6-fgczn  1/1   Running   10.42.0.132
pod/g12-frontend-5b68bddbc6-8fjl9  1/1   Running   10.42.0.133
pod/g12-backend-78bfd598cb-sn8wk   1/1   Running   10.42.0.134
```

**Service Endpoints**（均非空）：

```text
endpoints/g12-mysql      10.42.0.129:3306
endpoints/g12-frontend   10.42.0.132:80,10.42.0.133:80
endpoints/g12-backend     10.42.0.130:8080,10.42.0.134:8080
```

**持久化**（`realtime-pv-pvc.txt`）：

```text
persistentvolume/g12-mysql-pv   5Gi  RWO  Retain  Bound  enterprise-g12/g12-mysql-pvc  g12-local
persistentvolumeclaim/g12-mysql-pvc  Bound  g12-mysql-pv  5Gi  RWO  g12-local
```

**Ingress / HPA**：

```text
ingress.networking.k8s.io/g12-ingress  nginx  g12.course.local  80
horizontalpodautoscaler.autoscaling/g12-backend-hpa  Deployment/g12-backend  <unknown>/60%  2  4  2
```

**健康与登录**（`realtime-health-login.txt`，token 不落盘）：

```text
health: {"status":"UP","groups":["liveness","readiness"]}
login: HTTP=200
```

**库表与种子行数**（`../04-logs-events/realtime-mysql-tables.txt`）：

```text
apply_process_record / biz_status_change_log / sys_department / sys_user / visitor_apply / visitor_record
visitor_apply = 32 行，visitor_record = 23 行（均 ≥10 行）
```

## 观察结论

- 三类工作负载全部 Running 且 READY 满格：MySQL 1 副本、Backend 2 副本、Frontend 2 副本，与 `06-backend.yaml` / `07-frontend.yaml` 的 `replicas: 2` 及 HPA `minReplicas: 2` 口径一致。
- 三个 Service 的 Endpoints 均非空，selector 与 Pod 标签匹配；PVC Bound、5Gi RWO、StorageClass `g12-local`；Ingress 域名 `g12.course.local` 已生效。
- 后端健康接口 `UP`，管理员账号登录返回 HTTP 200，业务链路在集群内可正常访问。
- 库表 6 张、主表 32 行、记录 23 行，满足“每主要表 ≥10 条模拟数据”。

## 备注（口径与限制）

- **HPA 指标为 `<unknown>`**：本兜底环境按方案 4.5 节豁免口径未启用 metrics-server（`kube-system` 仅 `local-path-provisioner` + `coredns`，无 metrics-server Pod），resource metrics API 返回 404，故 `ScalingActive=False / FailedGetResourceMetric`，HPA 无法计算 CPU 利用率；当前副本数由 Deployment 期望副本数与 HPA 下限维持为 2。HPA 压测脚本与历史扩容证据见 `06-hpa/`。
- **冷启动探针告警属正常现象**：后端两个 Pod 启动期 `Startup probe failed: connection refused / context deadline exceeded`（见 `realtime-events.txt`），是慢启动窗口内探测未就绪，startupProbe 容忍期内启动成功后转 Ready，未被误杀；本轮后端冷启动实测 103–117 秒。
- 密码、JWT Secret、kubeconfig 内容一律未写入仓库与截图；登录验证只记录 HTTP 状态码，不落地 token。
