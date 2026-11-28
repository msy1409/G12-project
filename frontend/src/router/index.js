import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { homeForRole } from '@/constants'

/**
 * 模块一：认证与组织管理 · 路由与角色守卫（A · 李燚森）
 *
 * - /login 公开；其余页面必须带 token。
 * - meta.roles 声明允许角色，未声明表示任意登录角色可访问。
 * - 无 token → /login（带 redirect）；角色不符 → /403。
 * - 刷新后 store 为空时先 /auth/me 恢复用户态，失败再回登录页。
 */
const routes = [
  // 公开页：登录；已登录用户再访问会按角色跳回工作台
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue'),
    meta: { public: true, title: '登录' }
  },
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    children: [
      {
        path: 'apply/new',
        name: 'ApplyNew',
        component: () => import('@/views/ApplyNew.vue'),
        meta: { roles: ['EMPLOYEE', 'ADMIN'], title: '新建预约' }
      },
      {
        path: 'apply/mine',
        name: 'MyApplies',
        component: () => import('@/views/MyApplies.vue'),
        meta: { roles: ['EMPLOYEE'], title: '我的预约' }
      },
      {
        path: 'audit/list',
        name: 'AuditList',
        component: () => import('@/views/AuditList.vue'),
        meta: { roles: ['AUDITOR', 'ADMIN'], title: '审核管理' }
      },
      {
        path: 'audit/:id',
        name: 'AuditDetail',
        component: () => import('@/views/AuditDetail.vue'),
        meta: { roles: ['AUDITOR', 'ADMIN'], title: '预约详情' }
      },
      {
        path: 'gate',
        name: 'GateCheck',
        component: () => import('@/views/GateCheck.vue'),
        meta: { roles: ['AUDITOR', 'ADMIN'], title: '门岗核验' }
      },
      {
        // 模块一：用户管理，仅 ADMIN；后端 UserController 再做一次角色校验
        path: 'admin/users',
        name: 'AdminUsers',
        component: () => import('@/views/AdminUsers.vue'),
        meta: { roles: ['ADMIN'], title: '用户管理' }
      },
      {
        // 模块一：部门管理，仅 ADMIN；GET /departments 本身所有登录角色可读
        path: 'admin/depts',
        name: 'AdminDepts',
        component: () => import('@/views/AdminDepts.vue'),
        meta: { roles: ['ADMIN'], title: '部门管理' }
      },
      {
        path: 'stats',
        name: 'StatsDashboard',
        component: () => import('@/views/StatsDashboard.vue'),
        meta: { roles: ['AUDITOR', 'ADMIN'], title: '数据统计' }
      }
    ]
  },
  {
    path: '/403',
    name: 'Forbidden',
    component: () => import('@/views/Forbidden.vue'),
    meta: { title: '无权访问' }
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/NotFound.vue'),
    meta: { public: true, title: '页面不存在' }
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
})

// 全局前置守卫：认证 → 恢复用户态 → 角色校验
router.beforeEach(async (to) => {
  const store = useUserStore()
  const token = localStorage.getItem('g12.token')

  // 公开页：已登录访问 /login 时按角色回工作台
  if (to.meta.public) {
    if (to.path === '/login' && token && store.user) {
      return homeForRole(store.user.role)
    }
    return true
  }

  // 无 token：统一回登录，保留原地址方便登录后跳回
  if (!token) {
    return { path: '/login', query: to.fullPath === '/' ? {} : { redirect: to.fullPath } }
  }

  // 刷新页面后 Pinia 为空：用 /auth/me 恢复；token 失效则清理并回登录
  if (!store.user) {
    try {
      await store.fetchMe()
    } catch {
      store.clearSession()
      return { path: '/login', query: { redirect: to.fullPath } }
    }
  }

  // 根路径按角色分流
  if (to.path === '/') {
    return homeForRole(store.user.role)
  }

  // meta.roles 不匹配 → 403；前端拦截只是体验，后端仍会独立校验
  const roles = to.meta.roles
  if (roles && roles.length && !roles.includes(store.user.role)) {
    return '/403'
  }

  return true
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · G12 访客预约平台` : 'G12 访客预约平台'
})

export default router
