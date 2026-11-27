# Cloudflare 私有前端部署

访问地址：https://physical-training.y6756428.workers.dev

前端使用 Cloudflare Workers Static Assets 托管，部署目录为 `site/`。
静态资源只上传六个前端文件；另部署 `worker/index.mjs` 处理 `/api/*`。不上传本机工作记录、凭据文件、备份、ZIP 或研究文档。

## 登录与权限

打开地址后，使用以下邮箱接收 Cloudflare Access 一次性验证码：

- `y6756428@gmail.com`
- `rz3137007@gmail.com`（用户提供的 GitHub `ZRZ400hurdle` 对应联系邮箱）

这是邮箱登录，并未配置 GitHub OAuth。访问会话为 24 小时。
网站域名和整个 Worker 分别设置 Access 应用，均只有以上两个精确邮箱的 allow 规则。
未配置 bypass 或全邮箱域名放行；预览网址关闭。
Access 保护首页、脚本、样式和其他路径。

公开部署标识保存在 `cloudflare-access.json`，不包含密钥。
在 Cloudflare Zero Trust → Access → Applications 中可管理两个 Physical Training 应用。
若修改白名单，应同时更新两个应用的策略和该配置文件。

## 更新页面

在项目根目录执行：

```sh
python3 scripts/deploy-cloudflare.py
```

脚本先检查远端 Access 应用、验证码登录和精确邮箱白名单，再构建并部署页面。
部署后检查预览网址关闭，并验证匿名访问及伪造登录 Cookie/身份请求头都跳转至登录页。
仅检查远端配置和登录跳转：

```sh
python3 scripts/deploy-cloudflare.py --check
```

需要 Python 3、Node.js 和 npm；Wrangler 固定为 4.168.0。
凭据读取自本机 `~/.config/cloudflare/credentials.json`，或使用环境变量
`CLOUDFLARE_ACCOUNT_ID` 与 `CLOUDFLARE_API_TOKEN`；也支持
`CLOUDFLARE_EMAIL`、`CLOUDFLARE_API_KEY`。不要将凭据放入前端或版本库。

若当前网络对 `workers.dev` 的 DNS 解析异常而导致 TLS 超时，可让命令行显式使用本机已经配置的代理：

```sh
HTTPS_PROXY=http://127.0.0.1:7890 NO_PROXY=api.cloudflare.com python3 scripts/deploy-cloudflare.py --check
```

此端口是部署时读取到的 macOS 系统代理配置；其他机器按实际代理配置调整。

## Supabase 后端配置（2026-11-26）

免费项目 `crshquvrlhcmcewhguli` 位于东京。`SUPABASE_URL` 在 Wrangler 配置中，服务端密钥 `SUPABASE_SECRET_KEY` 仅保存在 Cloudflare Secrets。

`/api/me` 校验 Access JWT 并检查成员身份。`/api/state` 提供共享文档读写，写入检查同源 Origin、版本号与幂等键。`/api/backups` 仅 owner 可查看结果或触发备份；定时备份不依赖用户登录。

生产版从全新空工作空间开始；不自动导入旧浏览器数据。线上网页共用云端数据，本地 HTML 继续独立存储。修改先保存本机队列，服务器确认后显示“已同步”。另一设备有新版本时，在“数据管理”提示载入最新数据；同时修改同一版本会明确阻止覆盖，可导出本机副本后重新载入云端。每个浏览器同时仅允许一个写入标签页。

当前采用共享整包文档的过渡方案，上限为 10 MB；保留现有前端 1,000 计划等校验限制。尚未交付结构化业务增量同步、自动字段合并或训练计划分支 UI。教练姓名等旧 state 字段当前也随整包共享，后续再拆分个人偏好。完整设计文档是后续目标，不能视为全部已发布功能。

每周四 12:00 UTC（北京时间周四 20:00；洛杉矶冬令时周四 04:00、夏令时 05:00），Cloudflare Cron 导出数据库的 19 张私有表、gzip 压缩并上传坚果云 `Physical-Training/`。备份包含建表脚本，无数据库或 WebDAV 密钥。上传后重新 GET 并校验 SHA-256，再写 manifest 和数据库成功记录。失败记录错误码并由 Cloudflare 标记执行失败；维护者可在“数据管理 → 坚果云备份”重试。备份无自动删除策略，避免误删恢复点。

`SUPABASE_SECRET_KEY`、`WEBDAV_USERNAME`、`WEBDAV_PASSWORD` 均为 Cloudflare Secrets，不进入静态资源。WebDAV 使用 HTTPS Basic Authentication，固定目的地址并拒绝跳转。

恢复步骤见 `supabase/恢复与备份.md`。该备份覆盖应用数据库，不包含 Supabase 账户设置、Auth 用户或未来 Storage 附件。免费 Supabase 仍可能因低活跃而暂停；暂停期间不能读写或备份，需管理者先恢复项目。

AI 教练已移除，不再加载 WorkBuddy SDK 或调用云端模型。在线版已移除全量 JSON 导入；同步状态、坚果云备份与本机应急副本统一在左侧“数据管理”。Excel 仅在计划详情提供当前选中计划下载。

## 首次部署记录

- 日期：2026-11-25（America/Los_Angeles）。
- Cloudflare Worker：`physical-training`。
- 部署版本：`4af621e2-0f73-42d3-80ad-b485ac198ce9`。
- 首次上传时关闭公开入口，创建域名和 Worker 访问策略后再开放生产网址。
- 验收：两个远端 Access 应用均只有指定两邮箱；预览关闭；六个前端路径的匿名请求及伪造 Cookie/身份头请求全部返回 302 登录跳转（共 12 次）；登录页返回 200 并显示邮箱输入框。
- 本地静态构建一致性检查、JavaScript 语法检查、部署脚本编译和 Git 空白检查通过。
