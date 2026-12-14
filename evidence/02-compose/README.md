# 02-compose —— Compose 编排（B 的交付，C 只归档）

**证明**：A2（compose 编排、健康检查、库表自检）。

**这个目录已经由 B 做完了，C 不再往这里写文件。** 仓库现有：

| 文件 | 内容 |
|---|---|
| `01-compose-ps.md` + `.png` | `docker compose ps`：mysql / backend / frontend 三服务 Up（backend、mysql healthy），网络 `g12-net`，卷 `g12-mysql-data`，前端 `8080->80` |
| `02-health-db.md` + `.png` | 健康检查与库表自检 |
| `03-api-check.md` | 接口自查记录（暂无 png） |
| `04-mysql-persist.md` + `.png` | MySQL 持久化复核：删除重建 Pod 后六张表行数一致，PVC / 具名卷数据保留 |

> C 原先准备的两份同名模板（`01-compose-ps.md`、`02-compose-mysql-recreate.md`）**已删除**，否则会把 B 填好的成品覆盖成空模板。

**持久化复核**：MySQL 卷持久化已补 `04-mysql-persist.md` + `.png`，重建 Pod 后六表行数一致。

**三服务编排已补齐**：`docker compose up -d` 一次性拉起 `mysql` + `backend` + `frontend`，三服务齐全的 `docker compose ps` 截图见 `01-compose-ps.png`；后端、mysql 均 healthy，前端首页 200、`/api` 反代到后端。

**为什么 C 不自己跑一份**：C 的机器要跑 minikube，VM 的 `8080` 已被 Ingress 的 port-forward 占用，重跑 compose 会抢端口；更何况 A2 考的是"compose 编排"，由 B 的机器出图更真实。
