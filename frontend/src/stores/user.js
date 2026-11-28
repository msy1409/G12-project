import { defineStore } from 'pinia'
import { authApi } from '@/api'
import { ROLES, ROLE_LABEL } from '@/constants'

/**
 * 模块一：认证与组织管理 · Pinia 用户态（A · 李燚森）
 *
 * 职责：
 * - 保存 token 与当前用户（localStorage 持久化，刷新页面不丢）
 * - login / fetchMe / logout 三个动作对接 AuthController
 * - hasRole 供 PermissionButton 和路由守卫判断角色
 *
 * 注意：user.role 只用于前端展示与拦截，真正的权限边界在后端拦截器与 Service。
 */
const TOKEN_KEY = 'g12.token'
const USER_KEY = 'g12.user'

// 读取 localStorage 中的 JSON；损坏时降级为 null，不让页面白屏
function readJSON(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}

export const useUserStore = defineStore('user', {
  state: () => ({
    token: localStorage.getItem(TOKEN_KEY) || '',
    user: readJSON(USER_KEY)
  }),

  getters: {
    isLoggedIn: (state) => Boolean(state.token),
    role: (state) => state.user?.role || '',
    roleLabel: (state) => ROLE_LABEL[state.user?.role] || '访客',
    realName: (state) => state.user?.realName || state.user?.username || '',
    department: (state) => state.user?.deptName || '—'
  },

  actions: {
    // 登录成功/退出时统一写 token 与 user，避免只更新一半
    setSession(token, user) {
      this.token = token || ''
      this.user = user || null
      if (token) localStorage.setItem(TOKEN_KEY, token)
      else localStorage.removeItem(TOKEN_KEY)
      if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
      else localStorage.removeItem(USER_KEY)
    },

    // POST /auth/login：成功后立即落 session；401 由 axios 拦截器统一提示
    async login(payload) {
      const data = await authApi.login(payload)
      // 登录响应里的 user 补充一个展示用字段
      this.setSession(data.token, { ...data.user, status: 1 })
      return data.user
    },

    // GET /auth/me：刷新页面后恢复用户态；token 失效时由守卫清理
    async fetchMe() {
      const me = await authApi.me()
      this.user = me
      localStorage.setItem(USER_KEY, JSON.stringify(me))
      return me
    },

    // POST /auth/logout：JWT 无状态，服务端不维护黑名单；无论接口成败都清本地
    async logout() {
      try {
        if (this.token) await authApi.logout()
      } catch {
        // JWT 无状态，退出失败也直接清本地
      }
      this.clearSession()
    },

    clearSession() {
      this.setSession('', null)
    },

    // 路由守卫 / PermissionButton 共用的角色判断
    hasRole(roles) {
      if (!roles || !roles.length) return true
      return roles.includes(this.role)
    },

    isAdmin() {
      return this.role === ROLES.ADMIN
    }
  }
})
