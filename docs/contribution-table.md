# 成员分工与贡献表（contribution-table.md）

> 负责人：B（组长）建表　填写：A / B / C 各自补自己那行　版本：v1.5
>
> **分工口径**：业务按三个垂直模块走——A 模块一认证与组织、B 模块二预约审核、C 模块三门岗到访与统计。**每人在自己模块内同时覆盖「页面 + 接口 + 部署联调」**；部署按服务侧拆到人头；公共前端基建由 A 牵头、公共后端层与数据库由 B 牵头，三人共学共用。
>
> **commit 数统计口径**：按提交标题前缀与改动文件的模块归属拆分，归属到个人 **A=6 / B=24 / C=6**，初始骨架 1 个不计个人；Git 作者原始提交计数与作者—成员映射见文末「Git 作者名映射」。

| 成员 | 姓名 / 学号 | commit 数 | 业务模块 | 本模块前端页面 | 本模块后端接口 | 部署归属 |
| --- | --- | --- | --- | --- | --- | --- |
| A | 李燚森（2400770130） | 6 | 模块一 认证与组织 | `Login.vue`、`AdminUsers.vue`、`AdminDepts.vue` | auth、users、departments（`AuthController`/`AuthService`、`UserController`/`UserService`、`DepartmentController`/`DepartmentService` 及对应实体/DTO/VO/Mapper） | 前端服务侧：`frontend/Dockerfile`、`Dockerfile.mock`、`nginx.conf.template`、`k8s/07-frontend.yaml`、`k8s/08-ingress.yaml`、镜像 `g12-web:v1` |
| B | 明思宇（2400770112，组长） | 24 | 模块二 预约审核（核心链路） | `ApplyNew.vue`、`MyApplies.vue`、`AuditList.vue`、`AuditDetail.vue` | applies、audit（`ApplyController`/`ApplyService`/`ApplyStateService`、`AuditController`/`AuditService`）；状态机 0→2→3→4、部门隔离、非法流转 400、超时定时收口 | 后端服务侧 + 编排：`backend/Dockerfile`、`k8s/06-backend.yaml`、`k8s/09-hpa.yaml`、`compose.yaml`、镜像 `g12-api:v1`/`v2` |
| C | 周宇航（2400770136） | 6 | 模块三 门岗到访与统计 | `GateCheck.vue`、`StatsDashboard.vue` | records、stats（`RecordController`/`RecordService`、`StatsController`/`StatsService`）；核验码校验、状态机 2→3→4、重复入场 409、未入场离场 400 | 底座 + MySQL：`k8s/01`~`05`、镜像导入 containerd、全栈部署顺序、发布回滚/扩缩容/故障复盘 |

## 一、A · 模块一认证与组织（兼公共前端基建牵头）

**本模块前端页面**
- `frontend/src/views/Login.vue` 登录页
- `frontend/src/views/AdminUsers.vue` 用户管理
- `frontend/src/views/AdminDepts.vue` 部门管理

**本模块后端接口**
- `backend/src/main/java/com/g12/visitor/controller/AuthController.java`、`service/AuthService.java`：登录、`me`、登出
- `controller/UserController.java`、`service/UserService.java`：用户后台接口
- `controller/DepartmentController.java`、`service/DepartmentService.java`：部门接口
- 对应 `entity/`、`dto/`、`vo/`、`mapper/` 结构

**公共前端基建（A 牵头，三人共学）**
- `App.vue`、`main.js`、`layouts/MainLayout.vue`
- `router/index.js` 路由守卫（无 token 跳登录、角色不符 403）
- `stores/user.js` Pinia 用户态
- `api/index.js`、`api/request.js` axios 封装（Bearer / 401 清态 / 统一错误）
- `constants/index.js` 角色、部门、状态字典
- `components/`：`ConfirmDialog`、`DataTable`、`PageHeader`、`PermissionButton`、`StatusTag`、`SimpleBarChart`、`SimpleLineChart`
- `mock/adapter.js`、`mock/db.js`；`utils/date.js`、`styles/index.css`
- 兜底页 `Forbidden.vue`、`NotFound.vue`
- 工程配置：`package.json`、`vite.config.js`、`.env.development`、`.env.production`、`index.html`、`frontend/README.md`

**部署（前端服务侧）**
- `frontend/Dockerfile`（node:22-alpine → nginx:1.27-alpine）、`frontend/Dockerfile.mock`、`frontend/.dockerignore`、`frontend/nginx.conf.template`
- `k8s/07-frontend.yaml`（Deployment 2 副本 + Service）、`k8s/08-ingress.yaml`
- 镜像产物 `g12-web:v1`

**文档与证据**
- `docs/business-flow-record.md`、`docs/module1-auth-org.md`、`docs/G12-A-答辩PPT.pptx` / `.pdf`
- 证据配合：`evidence/01-image/02-docker-load-web`、浏览器登录/主界面截图、`evidence/business-flow/` 前端走查

**提交范围**：模块一认证与组织的页面、接口与前端部署。

## 二、B · 模块二预约审核（兼公共后端层与数据库牵头）

**本模块前端页面**
- `frontend/src/views/ApplyNew.vue` 新建预约
- `frontend/src/views/MyApplies.vue` 我的预约
- `frontend/src/views/AuditList.vue` 审核列表
- `frontend/src/views/AuditDetail.vue` 预约详情 / 审核操作

**本模块后端接口**
- `controller/ApplyController.java`、`service/ApplyService.java`、`service/ApplyStateService.java`：创建、我的、取消；状态机流转
- `controller/AuditController.java`、`service/AuditService.java`：通过（即出核验码）、驳回
- 部门范围校验、非法流转 400 `STATE_NOT_ALLOWED`

**公共后端层（B 牵头）**
- `common/`：全局异常处理、参数校验、`Result`、`JwtUtil`、`RequireRole` 等工具类
- `config/`：`AuthInterceptor`、`WebConfig`、`JacksonConfig`
- `entity/`、`dto/`、`vo/`、`mapper/` 公共结构
- `resources/application.yml`、`pom.xml`、`settings.xml`、`backend/.dockerignore`

**数据库（B 牵头，三人共用）**
- `database/schema.sql`（6 表 DDL + 外键）、`database/seed.sql`（部门 10、用户 12、预约 14、到访 10、处理记录与审计基线）

**部署（后端服务侧 + 编排）**
- `backend/Dockerfile`、`k8s/06-backend.yaml`、`k8s/09-hpa.yaml`（min2/max4、CPU 60%）、`compose.yaml`、`k8s/addons/`
- 镜像产物 `g12-api:v1`、`g12-api:v2`

**文档与证据**
- `README.md`、`G12-课程设计实验报告.md`、`docs/requirements.md`、`docs/api.md`、`docs/database-design.md`、`docs/env-contract.md`、`docs/hpa-notes.md`、`docs/contribution-table.md`、`docs/ai-usage-statement.md`、`docs/demo-script.md`
- 证据：`evidence/02-compose/`、`evidence/05-release-rollback/` 后端镜像 v1→v2 部分、接口自查与异常链路补验

**提交范围**：模块二接口与状态机、公共后端层、数据库、后端部署编排与文档汇总。

## 三、C · 模块三门岗到访与统计（兼 K8s 底座与运维）

**本模块前端页面**
- `frontend/src/views/GateCheck.vue` 门岗入场 / 离场核验
- `frontend/src/views/StatsDashboard.vue` 数据统计看板

**本模块后端接口**
- `controller/RecordController.java`、`service/RecordService.java`：入场、离场、到访记录
- `controller/StatsController.java`、`service/StatsService.java`：总览 / 趋势 / 部门明细三个统计接口与口径补零
- 核验码校验、重复入场 409、未入场离场 400

**部署（底座 + MySQL）**
- `k8s/01-namespace.yaml`、`02-configmap.yaml`、`03-secret.example.yaml`（真值不入库）、`04-pv-pvc.yaml`（5Gi RWO）、`05-mysql.yaml`（1 副本 + Service，Recreate）
- 镜像导入节点 containerd（`ctr -n k8s.io images import`）
- 全栈部署顺序：底座 → 后端/HPA → 前端/Ingress，Endpoints 非空检查

**文档与证据**
- `docs/runbook.md`、`docs/operation-record.md`、`docs/incident-record.md`、`docs/handoff-C.md`、`docs/module3-gate-stats.md`
- 证据主责：`evidence/01-image/`、`03-k8s-deploy/`、`04-logs-events/`、`05-release-rollback/`、`06-hpa/`、`07-incident/`、`evidence/collect.sh`

**提交范围**：模块三接口、K8s 底座、MySQL 持久化、全栈部署与运维证据。

## 四、自己负责的部分去哪找（按模块定位）

仓库：`https://github.com/msy1409/G12-project`（分支 `main`）。文件按模块分区存放，直接用路径定位：

- 文件：`https://github.com/msy1409/G12-project/blob/main/<路径>`
- 目录：`https://github.com/msy1409/G12-project/tree/main/<目录>`
- 某文件的改动历史：打开文件后点 `History`，或本地 `git log --oneline -- <路径>`
- 按模块前缀找提交：标题带 `(A)` / `(B)` / `(C)`，本地 `git log --oneline --grep='(A)'`

| 成员 | 页面 | 接口 | 部署 | 讲解材料 |
| --- | --- | --- | --- | --- |
| A | `frontend/src/views/Login.vue`、`AdminUsers.vue`、`AdminDepts.vue`；公共基建 `frontend/src/{api,router,stores,components,layouts,constants}/` | `controller/{Auth,User,Department}Controller.java` 及同名 `service/` | `frontend/Dockerfile`、`Dockerfile.mock`、`nginx.conf.template`、`k8s/07-frontend.yaml`、`k8s/08-ingress.yaml` | `docs/module1-auth-org.md`、`docs/G12-A-答辩PPT.pdf` |
| B | `frontend/src/views/ApplyNew.vue`、`MyApplies.vue`、`AuditList.vue`、`AuditDetail.vue` | `controller/{Apply,Audit}Controller.java`、`service/{ApplyService,ApplyStateService,AuditService}.java`、`common/`、`config/` | `backend/Dockerfile`、`k8s/06-backend.yaml`、`k8s/09-hpa.yaml`、`k8s/addons/`、`compose.yaml` | `docs/api.md`、`docs/database-design.md`、`docs/hpa-notes.md` |
| C | `frontend/src/views/GateCheck.vue`、`StatsDashboard.vue` | `controller/{Record,Stats}Controller.java` 及同名 `service/` | `k8s/01`–`05`；`evidence/01-image/`、`03-k8s-deploy/`、`05-release-rollback/`、`06-hpa/`、`07-incident/` | `docs/runbook.md`、`docs/operation-record.md`、`docs/incident-record.md`、`docs/module3-gate-stats.md` |

共享层：`database/`（B 牵头，三人共用）、`k8s/02-configmap.yaml` 等底座由 C 讲、`README.md` 与课程报告组内共同维护。

## 备注（统计口径）

1. **计数口径**：Git 作者原始记录共 67 个提交，按第 6 条映射到三人；再按提交标题前缀与改动文件的模块归属拆分到 A/B/C（A=6 / B=24 / C=6），初始骨架 `044f6d2` 不计入个人产出。两种口径并列，不改动已提交的历史记录。
2. **接口口径**：后端 28 个业务端点（Auth3 + User6 + Dept5 + Apply4 + Audit4 + Record3 + Stats3）+ 1 个健康检查；前端 mock 覆盖 26 个。
3. **成员学号**：A · 李燚森 `2400770130`；B · 明思宇 `2400770112`；C · 周宇航 `2400770136`。
4. **初始契约骨架**：`schema.sql`、`requirements.md`、`database-design.md`、`env-contract.md` 来自 `044f6d2`，三方评审对齐后各自按模块推进。
5. **不入库内容**：镜像 tar（`g12-api-v1.tar`、`g12-api-v2.tar`、`g12-web-v1.tar`）由 B 在虚拟机构建回传，已被 `.gitignore` 排除，单独交付、不打进源码包。
6. **Git 作者名映射**（`git shortlog -sn` 原始结果）：

   | Git 作者名 | 邮箱 | 对应成员 | 原始提交数 | 说明 |
   | --- | --- | --- | --- | --- |
   | `mingsiyu` | `mingsiyu@local` | B · 明思宇 | 59 | B 本机主账号；组内文档、证据在本机协助整理时，部分 A/C 模块改动也落在该账号下，按文件归属拆分到对应成员 |
   | `MIKU-husband` | `3401505937@qq.com` | C · 周宇航 | 6 | C 本人账号提交 |
   | `YisNe262` | `358941351+YisNe262@users.noreply.github.com` | A · 李燚森 | 1 | A 本人 GitHub 账号提交 |
   | `G12` | `g12@local` | 初始骨架 | 1 | 设计文档 + schema/seed 契约骨架，不计个人产出 |

   三人在 Git 中均有本人账号提交记录（A=1、C=6、B 主体为 mingsiyu）；模块归属拆分见上表与第一节～第三节。
