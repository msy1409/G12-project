import request from './request'

/**
 * 模块一：认证与组织管理（A · 李燚森）
 * 统一接口出口，路径与 docs/api.md 一一对应；页面里只调这里的方法。
 *
 * authApi   —— 登录 / 当前用户 / 退出，Login.vue、路由守卫、Pinia 使用
 * userApi   —— 用户后台，仅 ADMIN 可调用，AdminUsers.vue 使用
 * deptApi   —— 部门列表所有登录角色可读，增删改仅 ADMIN，AdminDepts.vue / ApplyNew.vue 使用
 * 其余分组（预约/审核/门岗/统计）由其他模块页面使用。
 */

export const authApi = {
  // 入参 { username, password }；出参 { token, user }，401 表示账号或密码错误
  login: (data) => request.post('/auth/login', data),
  // 刷新页面后恢复用户态；401 时拦截器会清 token 并跳登录
  me: () => request.get('/auth/me'),
  // JWT 无状态，服务端只返回成功，前端负责清本地 token
  logout: () => request.post('/auth/logout')
}

export const userApi = {
  // 查询参数：keyword / deptId / role / status / page / size；返回 { list, total, page, size }
  list: (params) => request.get('/users', { params }),
  // 新增用户：username/password/realName/phone/deptId/role；密码明文传入，后端 BCrypt
  create: (data) => request.post('/users', data),
  // 修改基本信息，不在此接口改密码
  update: (id, data) => request.put(`/users/${id}`, data),
  // 启用/停用：1 启用，0 停用；停用后该账号立即不能登录
  setStatus: (id, status) => request.put(`/users/${id}/status`, { status }),
  // 物理删除账号；存在历史预约记录时返回 409 USER_IN_USE，需改用停用
  remove: (id) => request.delete(`/users/${id}`)
}

export const deptApi = {
  // 不分页，直接返回数组（含停用部门）；可传 status=1 只取启用部门
  list: (params) => request.get('/departments', { params }),
  // 新增部门：deptCode 唯一，deptName 也唯一；重复返回 409 DEPT_NAME_EXISTS
  create: (data) => request.post('/departments', data),
  // 只改名称、负责人、电话；deptCode 不允许改
  update: (id, data) => request.put(`/departments/${id}`, data),
  // 启用(1)/停用(0)；停用时若部门下有启用用户或未完结预约，返回 409 DEPT_IN_USE
  setStatus: (id, status) => request.put(`/departments/${id}/status`, { status }),
  // 物理删除部门；部门下仍有账号或预约记录时返回 409 DEPT_IN_USE
  remove: (id) => request.delete(`/departments/${id}`)
}

export const applyApi = {
  create: (data) => request.post('/applies', data),
  mine: (params) => request.get('/applies/mine', { params }),
  detail: (id) => request.get(`/applies/${id}`),
  cancel: (id, data) => request.put(`/applies/${id}/cancel`, data)
}

export const auditApi = {
  pending: (params) => request.get('/applies/pending', { params }),
  approve: (id, data) => request.put(`/applies/${id}/approve`, data || {}),
  reject: (id, data) => request.put(`/applies/${id}/reject`, data),
  list: (params) => request.get('/applies', { params })
}

export const recordApi = {
  checkin: (data) => request.post('/records/checkin', data),
  checkout: (data) => request.post('/records/checkout', data),
  list: (params) => request.get('/records', { params })
}

export const statsApi = {
  overview: () => request.get('/stats/overview'),
  trend: (days = 7) => request.get('/stats/trend', { params: { days } }),
  department: () => request.get('/stats/department')
}
