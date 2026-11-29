# 成员分工与贡献表（contribution-table.md）

> 负责人：B（组长）建表　填写：A / B / C 各自补自己那行　版本：v1.5
>
> **分工口径**：业务按三个垂直模块走——A 模块一认证与组织、B 模块二预约审核、C 模块三门岗到访与统计。**每人在自己模块内同时覆盖「页面 + 接口 + 部署联调」**；部署按服务侧拆到人头；公共前端基建由 A 牵头、公共后端层与数据库由 B 牵头，三人共学共用。
>
> **commit 数统计口径**：`git log --oneline` 按提交标题前缀与改动文件归属拆分；全量 **37** 个提交（**A=6 / B=24 / C=6 / 初始骨架 1 不计个人**）。**代码实现归属与模块讲解归属分别记录**，见文末备注。

| 成员 | 姓名 / 学号 | commit 数 | 业务模块 | 本模块前端页面 | 本模块后端接口 | 部署归属 |
| --- | --- | --- | --- | --- | --- | --- |
| A | 李燚森（2400770130） | 6 | 模块一 认证与组织 | `Login.vue`、`AdminUsers.vue`、`AdminDepts.vue` | auth、users、departments（`AuthController`/`AuthService`、`UserController`/`UserService`、`DepartmentController`/`DepartmentService` 及对应实体/DTO/VO/Mapper） | 前端服务侧：`frontend/Dockerfile`、`Dockerfile.mock`、`nginx.conf.template`、`k8s/07-frontend.yaml`、`k8s/08-ingress.yaml`、镜像 `g12-web:v1` |
| B | 明思宇（2400770112，组长） | 24 | 模块二 预约审核（核心链路） | `ApplyNew.vue`、`MyApplies.vue`、`AuditList.vue`、`AuditDetail.vue` | applies、audit（`ApplyController`/`ApplyService`/`ApplyStateService`、`AuditController`/`AuditService`）；状态机 0→1→2、部门隔离、非法流转 400 | 后端服务侧 + 编排：`backend/Dockerfile`、`k8s/06-backend.yaml`、`k8s/09-hpa.yaml`、`compose.yaml`、镜像 `g12-api:v1`/`v2` |
| C | 周宇航（2400770136） | 6 | 模块三 门岗到访与统计 | `GateCheck.vue`、`StatsDashboard.vue` | records、stats（`RecordController`/`RecordService`、`StatsController`/`StatsService`）；核验码校验、状态机 2→3→4、重复入场 409、未入场离场 400 | 底座 + MySQL：`k8s/01`~`05`、镜像导入 containerd、全栈部署顺序、发布回滚/扩缩容/故障复盘 |

## 一、A · 模块一认证与组织（兼公共前端基建牵头）

**本模块前端页面**
- `frontend/src/views/Login.vue` 登录页
- `frontend/src/views/AdminUsers.vue` 用户管理
- `frontend/src/views/AdminDepts.vue` 部门管理

**本模块后端接口（讲解与联调归属）**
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

**提交记录**：本人 GitHub 身份 `cecb9b2` 1 条；同机提交 5 条（`102f8d9`、`6a0d515`、`b7d48f6`、`bdb726f`、`bfb6473`），GitHub 作者显示 `mingsiyu`。

## 二、B · 模块二预约审核（兼公共后端层与数据库牵头）

**本模块前端页面**
- `frontend/src/views/ApplyNew.vue` 新建预约
- `frontend/src/views/MyApplies.vue` 我的预约
- `frontend/src/views/AuditList.vue` 审核列表
- `frontend/src/views/AuditDetail.vue` 预约详情 / 审核操作

**本模块后端接口**
- `controller/ApplyController.java`、`service/ApplyService.java`、`service/ApplyStateService.java`：创建、我的、取消；状态机流转
- `controller/AuditController.java`、`service/AuditService.java`：通过、驳回、生成核验码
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
- `README.md`、`docs/requirements.md`、`docs/api.md`、`docs/database-design.md`、`docs/env-contract.md`、`docs/hpa-notes.md`、`docs/contribution-table.md`、`docs/ai-usage-statement.md`、`docs/G12-课程设计实验报告.md`、`docs/demo-script.md`
- 证据：`evidence/02-compose/`、`evidence/05-release-rollback/` 后端镜像 v1→v2 部分、接口自查与异常链路补验

**提交记录**：`mingsiyu <mingsiyu@local>` 名下 B 侧 24 条（含后端全部实现、部署编排、文档汇总与证据归档）。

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

**提交记录**：`MIKU-husband <3401505937@qq.com>` 6 条（`8c59155`、`7021841`、`cc967bb`、`8090363`、`71b5345`、`cd19e46`）。

## 备注（代码实现归属与统计口径）

1. **两套口径分开记**：上表为**模块讲解与联调归属**；**代码实现归属**以 Git 历史为准。
2. **后端实现事实**：后端 Java 源码（含模块一 auth/users/departments、模块三 records/stats 的服务端代码）全部由 B 实现，提交作者为 `mingsiyu`；表中模块一/三的接口按讲解与联调归属标注。
3. **前端实现事实**：前端工程与全部页面初版由 A 统一搭建并同机提交（`102f8d9` 等），B、C 负责本模块页面的对接联调、验收与讲解。
4. **身份分布**（`git shortlog -sn`）：`mingsiyu` 29 条（B24 + A 同机 5）、`MIKU-husband` 6 条（C）、`YisNe262` 1 条（A）、`G12` 1 条（初始骨架）。
5. **A 侧提交**：同机 `102f8d9`、`6a0d515`、`b7d48f6`、`bdb726f`、`bfb6473`；独立身份 `cecb9b2`。
6. **初始契约骨架**：`schema.sql`、`requirements.md`、`database-design.md`、`env-contract.md` 来自 `044f6d2`（作者 `G12`），三方评审对齐，不计个人独立产出。
7. **接口口径**：后端 28 个业务端点（Auth3 + User6 + Dept4 + Apply4 + Audit5 + Record3 + Stats3）+ 1 个健康检查；前端 mock 覆盖 27 个。
8. **成员学号**：A · 李燚森 `2400770130`；B · 明思宇 `2400770112`；C · 周宇航 `2400770136`。
9. **不入库内容**：镜像 tar（`g12-api-v1.tar`、`g12-api-v2.tar`）由 B 在虚拟机构建回传，已被 `.gitignore` 排除。
