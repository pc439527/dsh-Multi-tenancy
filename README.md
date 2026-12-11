# dsh-multi-tenancy

DeepSeek Harness (DSH) 企业多租户权限管控插件：让单套集中部署的 DSH Web 实例支持多员工账号密码登录、会话与工作区严格隔离、插件/工具权限管控，以及管理员统一分配 LLM API 模型与配额。

## 核心特性

- **独立登录页与首次初始化向导（`/login`）**：未登录自动重定向至 `/login`，支持明暗主题与离线内网环境；支持插件设置预初始化管理员或首次访问浏览器引导初始化。
- **安全的密码与登录态管理**：基于 Node 原生 `scrypt` 加盐哈希与 HMAC-SHA256 `HttpOnly; SameSite=Strict` Cookie；支持修改密码、禁用账号与管理员一键强制下线（通过 `tokenVersion` 立即吊销旧 Cookie 与活跃 WebSocket 连接）。
- **会话与工作区严格隔离**：接入 DSH 原生 `remoteAccess` RBAC 策略与会话/工作区控制器，普通子用户仅可见、可操作自己的会话与专属隔离工作区目录，无法越权访问他人会话或全局系统设置/API 凭证。
- **插件与工具权限裁剪**：普通子用户默认禁用高危本地 Shell 工具（`bash`/`pwsh`/`terminal`），支持按用户配置禁用工具黑名单、通配符规则与允许插件列表。
- **统一 API 分配与配额管控**：管理员统一配置公司级 LLM API Key（子用户完全不可见），按用户分配可用模型白名单与每日请求/每日 Token/每月 Token 配额。

## 本机 DSH Desktop 调试

插件已兼容 **DSH Desktop（Electron）** 与 **DSH Web** 双端：
- **Web 模式**：使用 `webServer` 挂载 `/login`、`/plugins/dsh-multi-tenancy/auth/*`、`/plugins/dsh-multi-tenancy/api/*` 与 HttpOnly Cookie。
- **Desktop 模式**：无 `webServer` 时自动通过 `ctx.connection.fetch.register` 挂载 `/api/dsh-multi-tenancy/auth` 与 `/api/dsh-multi-tenancy/admin`，前端自动切换传输通道并在本机支持管理员初始化、账号切换、工作区隔离、模型白名单、工具拦截与配额统计调试。

本机调试步骤：
1. 在本仓库执行 `pnpm run build` 生成 `lib/` 产物。
2. 在 DSH Desktop 中通过本地插件目录安装/链接本仓库并重启应用。
3. 打开 **设置 → 多租户与权限** 完成首次管理员初始化，即可创建测试子用户并通过左下角「退出 / 登录」在本机直接切换角色验证权限与配额。

## 开发与校验

```bash
pnpm install
pnpm run typecheck
pnpm run build
pnpm test
```

详细内网部署指南见 [docs/deployment.md](./docs/deployment.md)。
