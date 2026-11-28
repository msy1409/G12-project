# 成员分工与贡献表（contribution-table.md）

> 负责人：B（后端）建表　填写：A / B / C 各自补自己那行　版本：v1.4
> commit 数统计口径：`git log --oneline` 按提交标题前缀与改动文件归属拆分；全量 35 个提交（A=6、B=22、C=6、初始骨架 1 不计个人）。
> 分工口径：业务按三个垂直模块走——A 模块一认证与组织、B 模块二预约审核、C 模块三门岗统计；每人在自己模块内覆盖页面 + 接口联调，部署按服务侧到人。后端 Java 源码实际由 B 一人实现，模块一/三的后端接口在表中按讲解与联调归属标注，代码提交归属见备注。

| 成员 | 姓名 / 学号 | commit 数 | 负责文件 | 负责模块 |
| --- | --- | --- | --- | --- |
| B | 明思宇（2400770112） | 22 | `backend/`（7 个 controller / service / mapper / entity / dto / vo / common / config 全部 Java 源码、`Dockerfile`、`pom.xml`、`settings.xml`、`application.yml`）、`database/seed.sql`、`k8s/06-backend.yaml`、`k8s/09-hpa.yaml`、`docs/hpa-notes.md`、`compose.yaml`、`docs/api.md`、`evidence/02-compose/`（compose 运行与接口自查记录）、`.gitignore` | 模块二预约审核主责；后端全部 Java 实现（含模块一 auth/users/departments、模块三 records/stats 的服务端代码）、鉴权与三角色权限隔离、预约全生命周期状态流转、数据库种子数据、后端镜像构建、后端 K8s Deployment/Service 与 HPA、本地 compose 编排、接口自查证据；05/06/07 演练证据在 k3s 兜底环境代采 |
| C | 周宇航（2400770136） | 6（`8c59155`、`7021841`、`cc967bb`、`8090363`、`71b5345`、`cd19e46`） | `k8s/01-namespace.yaml`、`k8s/02-configmap.yaml`、`k8s/03-secret.example.yaml`、`k8s/04-pv-pvc.yaml`、`k8s/05-mysql.yaml`、`docs/runbook.md`、`docs/operation-record.md`、`docs/incident-record.md`、`docs/handoff-C.md`、`docs/module3-gate-stats.md`、`frontend/src/views/GateCheck.vue`、`frontend/src/views/StatsDashboard.vue`（注释与联调口径）、`evidence/01-image/`、`evidence/collect.sh` | 模块三门岗核验与统计主责；K8s 底座（命名空间/配置/密钥结构/PV-PVC/MySQL）、MySQL 持久化与初始化验证、全栈部署与 Ingress 访问、发布回滚/扩缩容/HPA/F2 故障复盘的运维文档与操作记录；05/06/07 演练截图由 B 在 k3s 兜底环境代采，C 负责口径复核与文档回填 |
| A | 李燚森（2400770130） | 6（`102f8d9`、`6a0d515`、`b7d48f6`、`bdb726f`、`bfb6473`、`cecb9b2`） | `frontend/` 前端工程（页面、5 个复用组件、2 个图表组件、`src/api`、`src/router`、`src/stores`、`src/mock`、`Dockerfile`、`Dockerfile.mock`、`nginx.conf.template`、`.env.*`、`README.md`）、`k8s/07-frontend.yaml`、`k8s/08-ingress.yaml`、`docs/module1-auth-org.md`、`docs/business-flow-record.md`、`evidence/business-flow/`、`docs/G12-A-答辩PPT.pptx`、`docs/G12-A-答辩PPT.pdf`、视频（可选） | 模块一认证与组织主责（登录、用户管理、部门管理页面与联调）；前端工程基建、路由守卫与角色菜单、axios 请求/响应拦截、mock 联调与真接口切换、前端多阶段镜像与 nginx 反向代理、K8s 前端 Deployment/Service/Ingress、业务流程走查证据与答辩材料 |

## 备注

- `database/schema.sql`、`docs/requirements.md`、`docs/database-design.md`、`docs/env-contract.md` 为初始契约骨架（init 提交 `044f6d2`，作者 G12），三方在评审中对齐，不计入上表某一方的独立产出。
- 身份分布（`git log --author`）：`mingsiyu <mingsiyu@local>` 27 条（A、B 早期同机提交，含 A5 + B22）、`YisNe262 <358941351+YisNe262@users.noreply.github.com>` 1 条（`cecb9b2`，A）、`MIKU-husband <3401505937@qq.com>` 6 条（C）、`G12 <g12@local>` 1 条（初始骨架）。同机提交无法按作者直接区分，上表按提交标题前缀（`feat(A)` / `feat(backend)` / `fix(B)` 等）与改动文件归属拆分；贡献表、AI 声明等公共文档在多个提交中被同步更新，存在少量交叉。
- A 侧同机提交：`102f8d9`、`6a0d515`、`b7d48f6`、`bdb726f`、`bfb6473`；独立身份提交：`cecb9b2`。C 侧提交：`8c59155`、`7021841`、`cc967bb`、`8090363`、`71b5345`、`cd19e46`。
- 成员学号：A · 李燚森 `2400770130`；B · 明思宇 `2400770112`；C · 周宇航 `2400770136`。
- 镜像 tar（`g12-api-v1.tar`、`g12-api-v2.tar`）由 B 在虚拟机构建并回传，已被 `.gitignore` 排除，不进 Git 历史。
