# 代码组织

主部署单元是一个 Cloudflare Worker。登录、节点分享、VLESS 转发和私有订阅不需要持久化存储。KV 是可选的 Cloudflare 绑定。

| 路径 | 职责 |
| --- | --- |
| `_worker.js`、`src/index.js` | 模块入口、路由分发，协调各处理器 |
| `src/config/` | 解析身份、加载 KV 配置 |
| `src/core/` | 字节处理、编码、运营商识别、拨号参数和日志 |
| `src/protocols/` | VLESS、Trojan 请求解析和 Shadowsocks 加密辅助函数 |
| `src/transports/` | WebSocket、gRPC、XHTTP 数据帧处理，桥接协议和转发层 |
| `src/net/` | TCP 拨号、流处理、DNS 和 TLS |
| `src/outbound/` | 路由、SOCKS5、HTTP、TURN、SSTP 及 Trojan 上游连接 |
| `src/subscriptions/` | 私有订阅、旧版订阅、IP 采样、Mihomo 配置、地址来源和客户端格式转换 |
| `src/admin/` | 后台接口、操作日志和用量查询 |
| `src/http/` | 登录与后台页面外壳、本地静态资源、主页和回退响应 |
| `src/integrations/` | 独立的 Telegram 集成 |
| `web/` | 登录、导航、视图、表单提交、图标和响应式样式 |
| `scripts/` | 前后端构建、临时本地预览和电脑端入口测试 |
| `tests/` | 协议、Workers、TCP 回环和两种控制台模式的浏览器测试 |
| `dist/` | 可重新生成的单文件部署产物，不提交到 Git |

## 三条关键路径

- VLESS 通过 `index.js → transports/websocket.js → protocols/vless.js → net/tcp.js` 处理。解析器只读取数据，拨号层按当前请求的路由参数决定出口。TCP 连接使用 `cloudflare:sockets`。
- 私有订阅通过 `index.js → subscriptions/profiles.js` 处理，校验独立令牌后生成当前 Worker 的 VLESS 分享链接。无 KV 时，登录后的单节点分享也复用这个生成器。
- 旧订阅通过 `subscriptions/handler.js` 加载 KV，调用地址源及转换器。它与私有订阅分开维护。

## 入口选择和测量

- `web/edges.js` 管理候选和导出，`src/subscriptions/edges.js` 提供浏览器、命令行和 Worker 共用的 IPv4 网段校验、去重和抽样逻辑。选中的地址存入浏览器本地存储。旧版 KV 地址列表仍单独管理。
- `GET /ui/rtt?id=<随机值>` 是公开的只读接口，仅回显校验值与当前机房，禁止缓存，不接受要代测的目标。`web/latency.js` 在浏览器中省略凭证，使用单调时钟计时并校验回包。预热与失败样本不参与统计。
- 可选的 `scripts/measure.mjs` 直接从电脑连接选中的 IP，以原域名设置 TLS SNI 和 HTTP Host，逐次新建连接并验证证书。该脚本不打包进 Worker。
- 登录后 POST 到 `/admin/mihomo` 可直接生成配置。私有订阅的 `format=mihomo` 复用同一生成器。客户端实际经 VLESS 访问测试目标，转发层不再对特定测速域名返回本地 204。旧的 `LOCAL_PROBE` 变量不再生效。

## 如何扩展

新增客户端格式时，先在订阅模块转换现有节点数据，覆盖特殊字符、缺少配置和凭证隔离测试。新增 Worker 入站协议时，在协议模块实现首包解析，并在对应传输层接线。新增能力必须能由现有 Worker 入口处理。不要引入必须单独运行的监听服务。

当前仍保留上游的部分中文标识符、配置字段和较大的 TLS、Telegram 模块。XHTTP 也有独立首包读取流程，修改协议头时需要同步检查。后续重构可优先补齐 gRPC、XHTTP、Shadowsocks 的端到端测试，再拆分这些旧逻辑。

## 控制台

`web/app.js` 管理页面切换和交互，`login.js` 处理登录和初始配置提示，`pages.js` 渲染各个工作区，`api.js` 负责读写及复制，`ui.js` 和 `styles.css` 提供复用的界面元素。构建时先合并浏览器模块，再将脚本与样式作为文本打进 Worker。管理页从同源的 `/ui/` 加载资源，不需要额外的 Web 服务器。

`/admin/status.json` 只返回状态。复制私有订阅时，登录后的页面才会 POST 到 `/admin/profile-url`。公开静态资源不包含部署凭证。绑定 KV 后，控制台才会开放持久化设置。未绑定时写入接口返回 409。新的私有订阅始终读取 Worker 环境变量。

浏览器测试使用隔离的本机 HTTPS 运行时和示例数据。需要更新文档截图时，给 `npm run test:web` 设置环境变量 `CAPTURE=1`。
