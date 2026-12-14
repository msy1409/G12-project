# 01 · compose 编排状态（docker compose ps）

- **采集时间**：2026-12-14
- **采集环境**：Ubuntu `docker` 虚拟机（Docker 29.8.1 / Compose v5.5.0），工作目录 `/home/s/g12`
- **来源命令**：
  ```bash
  cd /home/s/g12 && docker compose ps
  ```
- **观察结论**：
  - `g12-backend`（镜像 `g12-api:v1`）：Up，healthy，容器内监听 8080；`/api/actuator/health` 返回 `{"status":"UP"}`。
  - `g12-frontend`（镜像 `g12-web:v1`）：Up，宿主机 `8080 -> 80`，Nginx 将 `/api` 反代到 `backend:8080`，首页 HTTP 200。
  - `g12-mysql`（镜像 `mysql:8.0`）：Up，healthy，内部 3306；库表由挂载的 `database/schema.sql`、`database/seed.sql` 初始化。
  - 三服务接入自定义网络 `g12-net`，MySQL 数据落在具名卷 `g12-mysql-data`。
- **说明**：本图为 `docker compose up -d` 一次性拉起 `mysql` + `backend` + `frontend` 三服务后的编排状态；后端 `depends_on: mysql(service_healthy)`、前端 `depends_on: backend(service_healthy)`，按健康检查结果顺序启动。
