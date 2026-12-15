# 01-image —— 镜像产物与入集群

**证明**：A1（两个镜像能构建、多阶段、非 `latest`、无敏感信息）+ 镜像确实进到了 minikube 节点。

**前置**：拿到 A 的 `g12-web-v1.tar`、B 的 `g12-api-v1.tar`。

| 顺序 | 文件 | 采集命令 |
|---|---|---|
| 1 | `01-docker-load-api.png` | `docker load -i g12-api-v1.tar` |
| 2 | `02-docker-load-web.png` | `docker load -i g12-web-v1.tar` |
| 3 | `03-minikube-image-ls.png` | `minikube image load` ×2 + `minikube image ls \| grep g12` |
| 4 | `04-frontend-build.md` | `npm ci` + `npm run build`（前端构建成功日志见 `_raw/01-image/`） |
| 5 | `05-backend-mvn-package.md` | `mvn -s settings.xml clean package -DskipTests`（后端打包成功日志见 `_raw/01-image/backend-mvn-package.txt`） |

> **实拍图留痕说明**：兜底环境（无头/轻量桌面）本地终端模拟器（gnome-terminal/xterm）无法在 SSH 会话中拉起，本目录三份证据均未留存终端窗口过程截图；各项均以 `docker load` / `docker images` 命令实测输出文本（见各 md「实际输出」段）留痕，未以文本渲染图冒充实拍。各 md「图片」行与备注已逐条注明。

**判据**：`minikube image ls` 里 `g12-api:v1` 和 `g12-web:v1` 都在；tag 不是 `latest`。

**常见坑**：只 `docker load` 没 `minikube image load` → Pod `ErrImageNeverPull`。镜像是 A/B 打的，C 只负责“装进节点”，构建日志由 A/B 各自提供。
