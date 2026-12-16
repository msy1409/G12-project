# HPA 演示口径（G12-backend）

> 对应清单：`k8s/09-hpa.yaml`（06 号文件是 backend 的 Deployment/Service）；本说明归 `docs/`，证据截图在 `evidence/06-hpa/`。

| 参数 | 值 |
| --- | --- |
| apiVersion | `autoscaling/v2` |
| 名称 | `g12-backend-hpa` |
| target | `Deployment/g12-backend` |
| minReplicas | 2 |
| maxReplicas | 4 |
| CPU 目标 | `averageUtilization: 60` |

## 1. 先算清楚阈值（答辩必问）

HPA 的 CPU 百分比是**相对 Pod 的 `requests.cpu`**，不是节点、也不是 limits。

```
g12-backend 的 requests.cpu = 500m
扩容阈值 = 500m × 60% = 300m/副本
```

也就是说，**平均每副本 CPU 超过 300m 才会从 2 扩到 3**。

> 12-16 复测曾使用 `requests.cpu=250m`（阈值 150m），19:00:21 CPU 67%/169m 时 HPA 真实扩到 3，验证了扩容链路；但本机 JVM 空闲/短时 CPU 会到 150–166m，容易被反复触发。最终把 requests 调到 **500m**（limits 仍为 2，HPA 仍是 60%），阈值提高到 300m，空闲态稳定停在 2 副本；压测时仍可正常超过 300m 触发扩容。

单个 `busybox wget` 死循环打 `/api/actuator/health` 时，后端单 Pod 实测只有 **20–40m**，
离 300m 差得远，副本会**一直停在 2 不动**。这不是 HPA 坏了，是压不上去。

```bash
# 观察实时用量
kubectl top pods -n enterprise-g12 -l app=g12-backend
kubectl get hpa -n enterprise-g12 g12-backend-hpa -w
```

## 2. 两套可行的演示解法

### 方案 A：加并发（推荐，讲得最干净）

单个压测 Pod 不够，就开 4–6 个一起打：

```bash
for i in $(seq 1 6); do
  kubectl run g12-load-$i -n enterprise-g12 --image=busybox:1.36 --restart=Never \
    --labels=app=g12-load -- sh -c \
    'while true; do wget -q -O- http://g12-backend:8080/api/actuator/health >/dev/null; done'
done
```

再看：

```bash
kubectl get hpa -n enterprise-g12 g12-backend-hpa -w
```

正常情况下 1–3 分钟内 `REPLICAS` 由 2 → 3 → 4，`TARGETS` 会显示类似 `185%/60%`。

> **12-16 复测教训（务必注意）**：本机 6 核单节点能触发 2→3（实测 19:00:21，CPU 67%/169m），但 6 个 `wget` Pod 长时间死循环会连同 k3s 控制面一起打满，3 个 JVM 冷启动时还可能出现 apiserver/metrics/coredns 超时。演示时建议用 2–4 个压测 Pod，看到 HPA 扩到 3 或 `SuccessfulRescale` 后立即减少/停止压测；不要把 6 个死循环 Pod 留在集群里持续跑。完整复盘见 `evidence/06-hpa/06-retest-1216.md`。

演示完清理：

```bash
kubectl delete pod -n enterprise-g12 -l app=g12-load
```

### 方案 B：临时降低目标值（不够快时用）

压力已经打上了、但 60% 还是够不着，就临时把目标降到 30%：

```bash
kubectl patch hpa g12-backend-hpa -n enterprise-g12 --type=merge \
  -p '{"spec":{"metrics":[{"type":"Resource","resource":{"name":"cpu","target":{"type":"Utilization","averageUtilization":30}}}]}}'
```

> **演示完必须改回 60%**，否则和仓库里的 `09-hpa.yaml` 对不上，验收时会被抓：
>
> ```bash
> kubectl patch hpa g12-backend-hpa -n enterprise-g12 --type=merge \
>   -p '{"spec":{"metrics":[{"type":"Resource","resource":{"name":"cpu","target":{"type":"Utilization","averageUtilization":60}}}]}}'
> kubectl get hpa -n enterprise-g12 g12-backend-hpa
> ```

## 3. 未扩容时如何区分四种原因

| 现象 / 信号 | 原因类别 | 口径 / 动作 |
| --- | --- | --- |
| `TARGETS` 有数（如 185%/60%）但 `REPLICAS` 一直是 `2`，`top pods` 用量低于 300m/副本 | **负载不足**：没压到 `requests.cpu × 60%` 阈值 | 加并发 Pod（方案 A），或临时降到 30%（方案 B）；这不是 HPA 坏了 |
| `TARGETS` 显示 `<unknown>/60%`，`kubectl top pods` 无数 | **metrics-server 异常**：没装/没起，或 Pod 刚建还没采集到 | 先 `kubectl top pods -n enterprise-g12`；有数再看 HPA，没数先装/重启 metrics-server |
| `TARGETS` 有数、负载也够，但副本不动；HPA 事件报 `FailedGetResourceMetric` 或找不到目标 Deployment | **配置错误**：Deployment 缺 `requests.cpu`，HPA 的 `scaleTargetRef` 指错 Deployment，或 Service/Deployment selector 与 Pod 标签不匹配 | 核对 `06-backend.yaml` 的 `resources.requests.cpu`、`09-hpa.yaml` 的 `scaleTargetRef.name`、Deployment 与 Pod 标签；改完再看 HPA 事件 |
| HPA `Desired` 已调大，但新 Pod 一直 `Pending`，节点 `Allocatable` 已用满 | **集群资源不足**：节点可分配 CPU/内存耗尽，HPA 想扩也排不上 | `kubectl describe node` 看 `Allocated resources`，`kubectl get pods -A | grep Pending`，Events 报 `Insufficient cpu/memory`；清理占用负载、调小 requests 或加节点 |
| 涨到 3 之后 5 分钟又缩回 2 | **缩容冷却（正常行为）** | stabilization 60s + 默认 5 分钟窗口，说明扩容已经成功过；看 Events 里的 `SuccessfulRescale` |

查事件：

```bash
kubectl describe hpa g12-backend-hpa -n enterprise-g12 | tail -20
kubectl get events -n enterprise-g12 --sort-by=.lastTimestamp | tail -15
```

## 4. 前置条件（没有这个 HPA 永远 `<unknown>`）

- metrics-server 已安装且 `kubectl top pods` 有数；
- backend Deployment 必须写 `resources.requests.cpu`（本仓库 `06-backend.yaml` 终态是 `500m`，阈值 300m/副本）；
- Pod 处于 Ready，否则不会被统计。
