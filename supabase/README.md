# Supabase 配置状态

截至 2026-11-26：免费项目 `Physical-Training` 已创建，区域为 Auto 实际分配的东京 `ap-northeast-1`，状态 Healthy。初始化 SQL 已成功执行，线上权限验收通过；Cloudflare 后端通过真实 Access 登录会话成功连接 Supabase。

项目编号：`crshquvrlhcmcewhguli`。不含凭据的配置回执见 `project.json`。

## 文件

- `migrations/202611260001_shared_training.sql`：事务化初始化，仅创建结构、共享工作空间和两名成员，不导入训练数据。只应在空项目执行一次。
- `checks/verify_configuration.sql`：线上执行后的只读验收查询。
- `../scripts/configure-supabase.py`：可供维护时通过隐藏输入验证并更新服务端密钥的备用脚本。本次通过 Safari 控制台复制现有 `sb_secret_` 密钥并直接保存到 Cloudflare；未运行该脚本，不在项目文件、聊天或 shell 历史保存密钥。
- `../worker/index.mjs`：同源 `/api/me` 接口，验证 Access JWT 签名、签发方、两种应用 audience、时间和邮箱后，调用服务端专用 RPC。Cookie 回退同样验证签名，不信任单独邮箱请求头。所有 API 响应禁止缓存，其他路径由静态资源绑定处理。

## 已通过的本地检查

- 迁移完整执行，17 张表全部启用 RLS。
- `anon`、`authenticated` 无私有 schema 权限，也无法执行成员上下文 RPC。
- `service_role` 仅获上下文 RPC 执行权限，无私有表直接读取权限。
- 两个指定邮箱分别返回 `owner` 与 `editor`；其他邮箱返回权限错误。
- 更新运动员记录会递增版本，修改记录身份被拒绝。
- 审计历史的更新和删除被拒绝。
- Python 配置脚本编译通过，Git diff 空白检查通过。

本地检查使用临时内存数据库，没有接触真实运动员数据。

## 已通过的线上验收

- Supabase SQL Editor 返回初始化成功；17 张表全部 RLS 开启、schema 版本 1、运动员数量为 0。
- 两名成员分别为 `y6756428@gmail.com`（owner）和 `rz3137007@gmail.com`（editor），均 active。后者未被添加为 Supabase 项目管理员。
- 线上 `anon`、`authenticated` 无私有 schema 或上下文 RPC 权限；`service_role` 可执行上下文 RPC，无私有 schema 使用权限。
- `SUPABASE_SECRET_KEY` 在 Cloudflare 控制台显示为加密密钥；`SUPABASE_URL` 是普通运行时变量。
- Safari 现有 Access 登录会话访问 `/api/me`，返回维护者邮箱、owner 角色、正确 workspace/schema 和 `database_connected: true`。
- 部署检查确认 Access 仍只允许两邮箱、无 bypass、预览 URL 禁用。匿名及伪造 Cookie/邮箱/JWT 对前端资源及 `/api/me` 的请求均跳转 Access 登录。

初始化文件 SHA-256：`041aa3a81e91227b5095a12d8f4ca5f08bde0cffe486250e0a8f3d8a403efed4`。SQL Editor 的“Run and enable RLS”还可自动补充启用语句，验收以线上实际权限为准。

本地验证命令：`node --test worker/index.test.mjs`、`python3 -m py_compile scripts/configure-supabase.py scripts/deploy-cloudflare.py`。部署前后运行 `scripts/deploy-cloudflare.py` 会检查白名单；代理环境中可为 Cloudflare 管理 API 设置 `NO_PROXY=api.cloudflare.com`。

## 功能边界

此处是数据库基础配置。跨设备读写、离线队列、数据迁移、计划分支合并及自动备份尚未实现，当前网页不会因此自动同步。
