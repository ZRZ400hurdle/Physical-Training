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

## 当前上线实现（2026-11-26）

新增迁移 `202611260002_online_state_backup.sql` 已在线执行，私有表总数 19。共享训练数据存于 `training.app_state`；现有规范化业务表保留给后续版本。当前是带版本校验的共享文档方案，不是设计文档中完整的结构化第一版。

- 同一云端共享文档，两成员读写；新库不导入旧数据。
- 事务内版本比较、幂等回执、成员复核与审计；过期版本明确冲突，不自动覆盖。
- 浏览器持久待上传队列；响应丢失后重试原 request_id；每浏览器一写入标签页。
- 打开读取最新云端版本；后台每 30 秒检查新版本，并在“数据管理”提示载入。网络中断时保存本机待传修改，重连后重试；首次打开仍需能连接数据库。
- 每周四 12:00 UTC 服务端导出所有 training 表到坚果云，上传后读回校验；维护者有手动备份入口。
- `service_role` 只获限定 RPC 的执行权限，无私有表直接权限；公开客户端无 RPC 权限。

验证命令：`npm ci && npm test`、`python3 scripts/build.py --check`。34 项通过，包含训练引擎、权限、备份、同步和浏览器存储回归。旧 `.workbuddy/check_review.js` 仍有 5 项在 `64e78f4` 上已存在的失败，详见恢复回执。CAS、幂等性、越权拒绝与完整备份另经 PGlite 验证。

### Safari 本机缓存配额修复（2026-11-26）

线上待同步队列改存 IndexedDB（`physical-training-sync` 数据库的 `records` 存储），正常缓存只持久化一份文档。原 localStorage 的 draft、ack、pending 重复快照会放大文档占用，可能在云端连接正常时触发 `The quota has been exceeded.`。

- 首次启动将旧 `physical_training_cloud_v1` 队列及其原始恢复副本写入 IndexedDB；事务提交后才删除旧队列，保留原 request_id、冲突状态与待同步修改。不会自动上传离线版的其它缓存。
- 本机事务提交后才提示保存成功、发起云端写入；异步写入失败显示“本机保存失败”，支持重试。云端已接收但本机确认失败时，仍以原 request_id 安全重试。
- UI 与已确认的云端快照分离，避免修改表单时同时修改同步基线而漏传。
- 完整文档上传超时为 120 秒，读取为 30 秒；慢速上传不再在 30 秒时主动中止，超时仍保留原请求凭据重试。
- 存储测试覆盖 localStorage 完全拒写、6 MiB 文档、断网后重启、迁移失败、确认回执写入失败及 UI 回滚/重试。离线单文件版继续使用原 localStorage。
- 遇到本机保存错误应先在“数据管理 → 本机应急副本”下载当前页面数据，避免清除网站数据或直接关闭页面。IndexedDB 仍受设备空间与浏览器存储策略约束。

尚未实现：按业务实体分页/增量同步、计划分支与合并 UI、自动字段合并、Storage 附件备份。单个共享文档 API 上限 10 MB；未来数据增长应按设计拆分结构化实体。

恢复方式及备份运行记录见 `恢复与备份.md`。
