# checkout-page

基于 Preact、TypeScript 和 Vite 的双渠道模拟收银台。浏览器调用本机 HTTP mock 服务，订单金额固定为 PKR 300.00，二维码只包含演示订单标识。

## 本地运行

```sh
npm ci
npm run dev
```

打开终端输出的本地地址，在首页选择钱包，也可以直接访问 `/checkout/jazzcash` 或 `/checkout/easypaisa`。输入 11 位钱包手机号确认账户。扫码页支持保存二维码、更换号码和自动查询订单状态。本地测试可通过下方的 `simulate` 接口设置结果。切换英语和乌尔都语后会记住偏好。

## 页面与接口

每个渠道拥有独立的 Vite 入口和按需加载的付款页，位于 `src/wallets/`。确认账户后进入对应渠道的 `/pay`，最终进入 `/result`。带有 `orderNo` 的链接刷新后会按 mock 服务里的状态恢复页面。

| 请求 | 功能 |
| --- | --- |
| `POST /api/orders` | 传入 `wallet` 创建演示订单 |
| `GET /api/orders/{id}` | 读取金额、渠道、付款账户和当前步骤 |
| `POST /api/orders/{id}/account` | 传入 `mobile` 确认账户并生成二维码地址 |
| `GET /api/orders/{id}/qr?v={revision}` | 获取当前演示二维码 PNG |
| `POST /api/orders/{id}/payer` | 更换 `mobile` 并更新二维码 |
| `GET /api/orders/{id}/status` | 查询状态。扫码页每 5 秒查询，回到页面时补查 |
| `POST /api/orders/{id}/simulate` | 模拟钱包返回 `outcome`，支持 `success`、`failed` 和 `expire` |

订单保存在 mock 服务进程的内存中。默认付款窗口为 10 分钟，扫码超时后再确认 60 秒。重启服务后请从钱包入口创建新订单。

## 构建与预览

```sh
npm run build
npm run preview
```

构建产物在 `dist/`。开发和预览命令都会挂载 `mock/checkout.mjs`。独立部署静态文件时，需要提供对应的 API 服务，并将各钱包的 `/pay`、`/result` 路径重写到该钱包的 `index.html`。
