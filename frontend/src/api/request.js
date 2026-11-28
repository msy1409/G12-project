/**
 * 模块一：认证与组织管理 · axios 统一封装（A · 李燚森）
 *
 * 契约约定：
 * - baseURL '/api'：页面里只写 /auth/login、/users、/departments 这类相对路径；
 *   开发时 Vite 代理到 8080，生产时由 nginx 把 /api 转发到 g12-backend。
 * - 登录成功后 token 存 localStorage('g12.token')，每个请求自动带
 *   Authorization: Bearer <token>。
 * - 后端 HTTP 状态与 Result.code 同步；401 清 token 跳登录，403 提示无权限，
 *   400/409 等业务错误按 message 字典转中文。
 * - VITE_USE_MOCK=true 时由 mockAdapter 接管，不发真实网络请求；生产构建关闭。
 */
import axios from 'axios'
import { ElMessage } from 'element-plus'
import router from '@/router'
import { useUserStore } from '@/stores/user'
import { bizMessage } from '@/constants'
import mockAdapter from '@/mock/adapter'

const service = axios.create({
  baseURL: '/api',
  timeout: 15000
})

// 开发环境用 mock 适配器接住全部请求，生产构建里这段分支不会启用
if (import.meta.env.VITE_USE_MOCK === 'true') {
  service.defaults.adapter = mockAdapter
}

// 请求拦截：从 localStorage 取 token，统一加 Bearer 头
service.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('g12.token')
    if (token) {
      config.headers = config.headers || {}
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// 同一时间多个请求失败时避免连续弹一屏提示
let lastMessage = ''
let lastMessageAt = 0
function notify(text, type = 'error') {
  const now = Date.now()
  if (text === lastMessage && now - lastMessageAt < 1200) return
  lastMessage = text
  lastMessageAt = now
  ElMessage({ message: text, type, duration: 2600, showClose: true })
}

service.interceptors.response.use(
  // 成功分支：把 Result.data 直接返回给页面，页面不用每次解一层 data
  (response) => {
    const payload = response.data
    // 契约规定 HTTP 状态与业务 code 同步；这里再兜一层，防止 200 包着错误码
    if (payload && typeof payload.code === 'number' && payload.code !== 200) {
      notify(bizMessage(payload.message, '请求失败'))
      return Promise.reject(Object.assign(new Error(payload.message || '请求失败'), { payload }))
    }
    return payload?.data
  },
  // 失败分支：401 清会话回登录，403 提示权限，其余按业务码转中文
  (error) => {
    const status = error.response?.status
    const raw = error.response?.data?.message
    const text = bizMessage(raw, error.message || '网络异常，请稍后重试')

    if (status === 401) {
      const store = useUserStore()
      store.clearSession()
      // 登录接口本身的 401 是“用户名或密码错”，不跳转；其余 401 视为 token 失效
      const isLogin = (error.config?.url || '').includes('/auth/login')
      if (!isLogin) {
        notify(text || '登录已过期，请重新登录')
        const current = router.currentRoute.value
        if (current.path !== '/login') {
          // 带 redirect，重新登录后回到原页面
          router.replace({ path: '/login', query: { redirect: current.fullPath } })
        }
      } else {
        notify(text)
      }
    } else if (status === 403) {
      notify(text || '没有权限执行该操作')
    } else {
      notify(text)
    }

    return Promise.reject(error)
  }
)

export default service
