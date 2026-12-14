# dsh-multi-tenancy

DeepSeek Harness (DSH) 企业多租户权限管控插件：让单套集中部署的 DSH Web 实例支持多员工账号密码登录、会话与工作区严格隔离、插件/工具权限管控，以及管理员统一分配 LLM API 模型与配额。

## 核心特性

- **独立登录页与首次初始化向导（`/login`）**：未登录自动重定向至 `/login`，支持明暗主题与离线内网环境；支持插件设置预初始化管理员或首次访问浏览器引导初始化。
- **安全的密码与登录态管理**：基于 Node 原生 `scrypt` 加盐哈希与 HMAC-SHA256 `HttpOnly; SameSite=Strict` Cookie；支持修改密码、禁用账号与管理员一键强制下线（通过 `tokenVersion` 立即吊销旧 Cookie 与活跃 WebSocket 连接）。
- **会话与工作区严格隔离**：接入 DSH 原生 `remoteAccess` RBAC 策略与会话/工作区控制器，普通子用户仅可见、可操作自己的会话与专属隔离工作区目录，无法越权访问他人会话或全局系统设置/API 凭证。
- **插件与工具权限裁剪**：普通子用户默认禁用高危本地 Shell 工具（`bash`/`pwsh`/`terminal`），支持按用户配置禁用工具黑名单、通配符规则与允许插件列表。
- **统一 API 分配与配额管控**：管理员统一配置公司级 LLM API Key（子用户完全不可见），按用户分配可用模型白名单与每日请求/每日 Token/每月 Token 配额。

## 适用环境说明（仅限 DSH Web 服务端）

本插件面向**多人集中部署的 DSH Web 模式（`dsh web`）**设计，**不适用于 DSH Desktop 单机客户端**：
- **Web 模式（推荐）**：通过 `dsh plugin --profile web add ...` 安装后，使用 `webServer` 挂载 `/login`、`/plugins/dsh-multi-tenancy/auth/*`、`/plugins/dsh-multi-tenancy/api/*` 与 HttpOnly Cookie，完整启用多租户登录、会话/工作区隔离、工具权限与 API 配额管控。
- **Desktop 模式（自动休眠保护）**：若误将本插件安装到 DSH Desktop（`desktop` profile），插件会在启动时自动识别 Desktop 宿主环境并进入**安全休眠模式**——跳过所有鉴权拦截与权限守卫，绝不会导致 Desktop 启动报错或白屏，并在界面提示仅适用于 `dsh web` 模式。建议直接在 Desktop 插件管理中卸载或禁用即可。

## 开发与校验

```bash
pnpm install
pnpm run typecheck
pnpm run build
pnpm test
```

详细内网部署指南见 [docs/deployment.md](./docs/deployment.md)。
