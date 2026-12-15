# China Atlas 自有服务器部署

发布包里的 `web/` 是可直接运行的 Web 构建产物。Node.js 服务负责行程反馈、定制申请、媒体上传与翻译转发。用户数据存入服务器上的 SQLite 和媒体目录，重启保留。包内包含内置相册，本地与 Sites 的运行数据、账户信息及密钥不随包分发。

在具有公网入口的 Linux 服务器上解压，准备 Docker Engine 和 Compose。将体验域名的 DNS 指向服务器，并开放入站 TCP 80 和 443。管理端口只绑定服务器回环地址。

```sh
cp .env.example .env
chmod 600 .env
```

在 `.env` 中设置 `ATLAS_DOMAIN`，并将 `openssl rand -hex 16` 的输出作为 `ATLAS_PREVIEW_INVITE`。运行：

```sh
docker compose up --build -d
docker compose logs --tail=50 caddy atlas
```

在手机网络测试 `https://体验域名/?invite=邀请令牌`，验证首页、生成行程、相册视频和反馈。该链接可转发给测试者。

使用 SSH 把云端管理后台映射到本机：

```sh
ssh -N -L 8791:127.0.0.1:8791 云主机
```

通过 `http://localhost:8791/` 登录服务器端后台页面，无需暴露公网管理端口。备份 `atlas-data` 数据卷里的 SQLite 与媒体文件。需要迁入已有相册或反馈时，先核对数据来源和授权，并使用单独的迁移流程。
