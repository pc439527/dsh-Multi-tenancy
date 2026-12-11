# DSH 多租户集中部署指南

本文档说明如何在公司内网部署一套集中式 DeepSeek Harness (DSH) 并启用 `dsh-multi-tenancy` 插件，让多位员工通过各自账号密码登录使用。

## 1. 安装插件

```bash
# 在本插件目录构建
pnpm install
pnpm run build

# 将本地插件安装到 DSH Web profile
dsh plugin --profile web add /abs/path/to/dsh-Multi-tenancy
```

## 2. 网络与反向代理配置

DSH 的 `dsh-host-webserver` 禁止直接绑定 `0.0.0.0`，建议采用 **Nginx HTTPS 反向代理 + `127.0.0.1`**（或直接绑定服务器具体内网 IP）：

### DSH 配置示例（`cordis.yml` / 设置）

- `webServer.host`: `127.0.0.1`（或具体内网 IP，如 `192.168.10.20`）
- `webServer.port`: `3080`
- `client-connection.trustedHosts`: `["dsh.company.internal"]`（填入员工浏览器实际访问的域名或 `IP:端口`）

### Nginx 反向代理参考

```nginx
server {
    listen 443 ssl http2;
    server_name dsh.company.internal;

    ssl_certificate     /etc/nginx/certs/dsh.crt;
    ssl_certificate_key /etc/nginx/certs/dsh.key;

    location / {
        proxy_pass http://127.0.0.1:3080;
        proxy_http_version 1.1;
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 3600s;
    }
}
```

## 3. 初始化管理员账号

支持两种方式（二选一）：

1. **浏览器引导初始化（推荐）**：启动 `dsh web` 后直接打开 `https://dsh.company.internal/`，系统自动跳转 `/login` 并显示“首次初始化向导”，创建首位管理员账号并自动登录。
2. **插件设置预初始化**：在 `cordis.patch.yml` 或 DSH 插件设置中填写 `initialAdminUsername` 与 `initialAdminPassword`，启动时自动创建管理员并将密码以 `scrypt` 加盐哈希存入 `<dshHome>/storages/multi-tenancy.json`。

## 4. 统一分配 API 与子用户权限

1. 管理员在 DSH 原生“设置 → 模型”中统一配置公司 API Key（普通子用户无权访问 `settings/*` 与 `credentials/*`，绝对不可见真实 API Key）。
2. 进入“设置 → 多租户与权限”：
   - 新增子用户（系统自动为每人创建 `<dshHome>/tenants/<username>` 隔离工作区目录）；
   - 为子用户勾选允许使用的**模型白名单**、**每日/每月 Token 配额**、**禁用工具黑名单**及**是否开放本地 Shell 工具**（默认禁用）。

## 5. 数据备份

多租户用户、密码哈希、会话归属及用量数据统一保存在：

```text
<dshHome>/storages/multi-tenancy.json
```

建议将该文件纳入日常定时备份，并确保仅 DSH 服务进程账号拥有读写权限（`chmod 600`）。
