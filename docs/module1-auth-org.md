# 模块一：认证与组织管理（A · 李燚森）

> 范围：登录、当前用户、退出、用户管理、部门管理，以及支撑它们的路由守卫、Pinia 用户态、axios 封装。
> 对应页面：`Login.vue`、`AdminUsers.vue`、`AdminDepts.vue`。
> 本文只说明前端调用与联调口径，后端 Java 业务逻辑不在本模块修改范围。

## 1. 接口清单

| 方法 | 路径 | 权限 | 前端使用方 | 说明 |
|---|---|---|---|---|
| POST | `/auth/login` | 公开 | Login.vue | 入参 `{username,password}`；出参 `{token,user}` |
| GET | `/auth/me` | 登录 | router 守卫 | 刷新页面后恢复用户态 |
| POST | `/auth/logout` | 登录 | MainLayout | JWT 无状态，前端清本地会话 |
| GET | `/users` | ADMIN | AdminUsers.vue | `keyword/deptId/role/status/page/size`，返回分页结构 |
| POST | `/users` | ADMIN | AdminUsers.vue | `username/password/realName/phone/deptId/role` |
| PUT | `/users/{id}` | ADMIN | AdminUsers.vue | 改姓名/手机/部门/角色，不改密码 |
| PUT | `/users/{id}/status` | ADMIN | AdminUsers.vue | `{status}`：1 启用 / 0 停用 |
| DELETE | `/users/{id}` | ADMIN | AdminUsers.vue | 物理删除；存在历史预约返回 409 `USER_IN_USE`，需改用停用 |
| GET | `/users/{id}` | ADMIN | 暂未使用 | 契约第 27 个接口，前端列表已有行数据，不额外请求 |
| GET | `/departments` | 登录 | AdminDepts.vue / ApplyNew.vue | 不分页，返回数组；`?status=1` 只取启用 |
| POST | `/departments` | ADMIN | AdminDepts.vue | `deptCode/deptName` 唯一，重复返回 409 |
| PUT | `/departments/{id}` | ADMIN | AdminDepts.vue | 只改名称/负责人/电话 |
| PUT | `/departments/{id}/status` | ADMIN | AdminDepts.vue | `{status}`：1 启用 / 0 停用，停用后可重新启用 |
| DELETE | `/departments/{id}` | ADMIN | AdminDepts.vue | 物理删除；仍有账号或预约记录返回 409 `DEPT_IN_USE` |

统一响应：`{ code, message, data }`，HTTP 状态与 `code` 同步。
分页响应：`{ list, total, page, size }`，`page` 从 1 开始。
用户响应永远不返回 `password` 字段。

## 2. 权限边界

| 角色 | 能做什么 | 不能做什么 |
|---|---|---|
| EMPLOYEE | 登录、看自己信息、本人预约 | 用户管理、部门增删改、看别人预约 |
| AUDITOR | 本部门审核（通过即出核验码）、本部门统计 | 门岗入离场核验、用户/部门管理、跨部门数据 |
| ADMIN | 用户管理、部门管理、门岗核验、全局统计 | 审核审批（仅 AUDITOR）、停用/删除自己（后端 400） |

前端只做体验层拦截：

- 路由 `meta.roles` 不匹配 → `/403`
- 无 token → `/login`，并带 `redirect`
- 菜单按角色隐藏
- 真正的权限以后端 `@RequireRole` + Service 层 `dept_id` 校验为准

## 3. 前端实现要点

- `src/api/index.js`：`authApi` / `userApi` / `deptApi` 三个分组，页面不直接拼 URL。
- `src/api/request.js`：`baseURL: '/api'`；自动加 `Bearer`；401 清 token 跳登录；403 提示无权限；业务码转中文。
- `src/router/index.js`：登录页公开，其余需 token；`meta.roles` 控制页面；刷新后先 `/auth/me`。
- `src/stores/user.js`：token/user 持久化到 localStorage；`login/fetchMe/logout`；`hasRole` 给按钮和守卫共用。
- `Login.vue`：表单校验后调 `store.login`，按 `redirect` 或角色默认页跳转。
- `AdminUsers.vue`：分页查询、关键字/部门/角色/状态筛选、新增/编辑、启用/停用、物理删除（有历史预约时后端拒绝）；不能操作自己。
- `AdminDepts.vue`：列表不分页，前端做关键字过滤；新增/编辑、启用/停用、物理删除；停用后可重新启用，`DEPT_IN_USE` 由拦截器提示。

## 4. 联调记录

环境：MySQL 8.0（`ctts_g12`）+ Spring Boot（8080，context `/api`）+ 前端 `g12-web:v1`（nginx 80）。

已验证：

- 三种账号登录成功：`emp01` / `auditor01` / `admin`，登录后分别进入员工/审核员/管理员工作台。
- 刷新页面后 `/auth/me` 能恢复用户态；退出后回登录页。
- 管理员打开用户管理：列表返回 12 个账号，角色/状态标签正常，响应无 `password`。
- 管理员打开部门管理：列表返回 10 个部门，启用/停用标签正常。
- 员工/审核员路由访问 `/admin/users`、`/admin/depts` 被守卫拦到 `/403`。

部署后建议按下面清单补点测（写操作）：

| 操作 | 期望 |
|---|---|
| ADMIN 新增用户 | 201/200，列表出现新账号，密码不返回 |
| 重复用户名 | 409 `USERNAME_EXISTS` |
| ADMIN 停用自己 | 400 `STATE_NOT_ALLOWED` |
| 停用账号后登录 | 401 `USER_DISABLED` |
| ADMIN 新增部门 | 成功；重复编码/名称 409 `DEPT_NAME_EXISTS` |
| 停用有启用用户的部门 | 400 `DEPT_IN_USE` |
| 员工直接调 `/users` | 403 `FORBIDDEN` |
| 审核员跨部门访问 | 403 `DEPT_SCOPE_DENIED` |

## 5. 部署说明（前端侧）

- nginx 模板：`proxy_pass http://${BACKEND_HOST}:${BACKEND_PORT};`，路径保留 `/api`。
- K8s：`k8s/07-frontend.yaml`（Deployment 2 副本 + Service 80）、`08-ingress.yaml`（`g12.course.local`）。
- 环境变量：Compose `BACKEND_HOST=backend`、`BACKEND_PORT=8080`；K8s `g12-backend:8080`。
- 镜像 `g12-web:v1`，`imagePullPolicy: IfNotPresent`，加载：`minikube image load g12-web:v1`。
- 探针：readiness/liveness 都打 `/`，不要打 `/api/actuator/health`。

## 6. 注意

- mock 适配器仍保留用于无后端演示，生产镜像 `VITE_USE_MOCK=false`。
- 后端 `GET /users/{id}` 是后加的接口，前端目前不使用；后端共 27 个业务接口，mock 覆盖 26 个。
- 文档和代码里不写真实密码、Token；演示账号见 README。
