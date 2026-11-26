# Cloudflare 私有前端部署

访问地址：https://physical-training.y6756428.workers.dev

前端使用 Cloudflare Workers Static Assets 托管，部署目录为 `site/`。
静态资源只上传五个前端文件；另部署 `worker/index.mjs` 处理 `/api/*`。不上传本机工作记录、凭据文件、备份、ZIP 或研究文档。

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

`/api/me` 校验 Access JWT 后调用 Supabase 的服务端专用成员上下文 RPC。已使用维护者现有登录会话验证 `database_connected: true`；此接口只验证身份与连接，不提供训练数据写入。后端单元测试：`node --test worker/index.test.mjs`。

部署后检查包含 `/api/me`，共七条路径的匿名和伪造身份请求（14 次）。不要在客户端代码或普通环境变量中放入服务端密钥。数据库验收记录见 `supabase/README.md`。

## 数据与功能边界

现有训练数据仍保存在当前浏览器的 localStorage，部署前端不会增加账号间或设备间的数据同步。
原网址或本地文件的数据需要先导出备份，再在此网址导入。
应用内的教练姓名界面与 Cloudflare Access 登录是独立功能。
AI 教练继续调用现有 WorkBuddy 云服务；新域名能否调用取决于该服务的域名授权，尚未完成真实 AI 对话验收。

验证码收信和登录后的实际页面操作需要由白名单邮箱持有人完成；自动化检查不代收验证码。

## 首次部署记录

- 日期：2026-11-25（America/Los_Angeles）。
- Cloudflare Worker：`physical-training`。
- 部署版本：`4af621e2-0f73-42d3-80ad-b485ac198ce9`。
- 首次上传时关闭公开入口，创建域名和 Worker 访问策略后再开放生产网址。
- 验收：两个远端 Access 应用均只有指定两邮箱；预览关闭；六个前端路径的匿名请求及伪造 Cookie/身份头请求全部返回 302 登录跳转（共 12 次）；登录页返回 200 并显示邮箱输入框。
- 本地静态构建一致性检查、JavaScript 语法检查、部署脚本编译和 Git 空白检查通过。
