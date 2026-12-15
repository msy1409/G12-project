# 前端生产构建（npm run build）成功留痕

| 项 | 内容 |
|---|---|
| 图片 | 无终端窗口截图（无头环境）；构建输出文本见「实际输出」段，完整日志 `_raw/01-image/frontend-build.txt`，依赖安装日志 `_raw/01-image/frontend-npm-ci.txt` |
| 所属目录 | `evidence/01-image/` |
| 采集人 | B（Linux 构建环境代采） |
| 采集时间 | 2026-12-15（Asia/Shanghai） |
| 环境 | Linux x86_64 / Node v22.23.4 / npm 10.9.9（与 k3s 兜底复刻同构的 Linux 环境） |
| 关联文档 | `docs/runbook.md §6`、`frontend/Dockerfile` |

## 对应命令

```bash
cd frontend
npm ci --no-audit --no-fund   # 按 package-lock.json 安装依赖
npm run build                 # 即 vite build，产出 dist/
```

## 图上应当看得出

- `✓ 1730 modules transformed.`：全部前端源码模块转换成功，无编译错误；
- `✓ built in xx.xxs`：构建收尾成功，`dist/` 下生成 `index.html` 与按路由/组件分包的 JS、CSS 静态资源；
- 产物可直接由 Nginx 静态托管（对应 `frontend/Dockerfile` 第二阶段 `nginx:1.27-alpine`）。

## 实际输出（截取，完整见 raw 日志）

```text
> g12-frontend@1.0.0 build
> vite build

vite v7.3.8 building client environment for production...
transforming...
✓ 1730 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                              0.50 kB │ gzip:   0.34 kB
dist/assets/index-BiF2v0Ao.css             366.68 kB │ gzip:  49.54 kB
dist/assets/index-DRf8Ds4g.js            1,115.66 kB │ gzip: 372.19 kB
…（共 38 个产物：index.html + 37 个 assets 分包）
✓ built in 10.09s
```

- `dist/` 产物计数：38 个文件（`index.html` 1 个 + `assets/` JS/CSS 分包 37 个）。
- 构建仅有 chunk 体积提示（主包 >500kB），属优化建议性警告，**不影响构建成功与运行**；课程范围不做代码拆分优化。

## 观察结论

前端 `npm run build` 在 Linux 环境构建成功：1730 个模块全部转换通过，`dist/` 静态产物齐全，可进入 Nginx 镜像阶段。`frontend/Dockerfile` 为多阶段构建：第一阶段 `node:22-alpine` 执行 `npm ci` + `npm run build` 产出 `dist/`，第二阶段 `nginx:1.27-alpine` 拷贝 `dist/` 托管；线上镜像 `g12-web:v7` 即由该多阶段流程构建并在集群运行。

## 备注

- 构建在 Linux 环境完成：Windows 本机终端下 esbuild 解压副本删除时被瞬时占用/安全软件锁定（`Access is denied`），本机未能完成构建；与前端代码无关，容器与 Linux 环境构建不受影响。
- 密码、token、kubeconfig 内容一律打码后再截图；本日志不含任何敏感信息。
