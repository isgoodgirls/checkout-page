import { randomUUID } from 'node:crypto'
import QRCode from 'qrcode'

const wallets = new Set(['jazzcash', 'easypaisa'])
const paymentWindow = 10 * 60_000
const confirmationWindow = 60_000

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status }
}

async function readBody(req) {
  let text = ''
  for await (const chunk of req) {
    text += chunk
    if (Buffer.byteLength(text) > 2048) throw new HttpError(413, 'body_too_large')
  }
  try { return JSON.parse(text) ?? {} }
  catch { throw new HttpError(400, 'invalid_json') }
}

function json(res, status, data) {
  res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'})
  res.end(JSON.stringify(data))
}

function snapshot(order) {
  if (['account', 'pending'].includes(order.status)) {
    const grace = order.status === 'pending' ? confirmationWindow : 0
    if (Date.now() >= order.expiresAt + grace) order.status = 'expired'
  }
  return {...order, qrUrl: order.mobile ? '/api/orders/' + order.id + '/qr?v=' + order.revision : null}
}

export function checkoutMock() {
  const orders = new Map()
  async function api(req, res, url) {
    const {pathname} = url
    if (pathname === '/api/orders' && req.method === 'POST') {
      const {wallet} = await readBody(req)
      if (!wallets.has(wallet)) throw new HttpError(400, 'unknown_wallet')
      const now = Date.now()
      for (const [id, old] of orders) if (old.expiresAt < now - 86_400_000) orders.delete(id)
      const id = randomUUID()
      const order = {id, wallet, currency: 'PKR', amount: '300.00', mobile: '', revision: 0,
        status: 'account', createdAt: now, expiresAt: now + paymentWindow}
      orders.set(id, order)
      return json(res, 201, snapshot(order))
    }
    const match = /^\/api\/orders\/([a-f0-9-]{36})(?:\/(account|payer|status|qr|simulate))?$/.exec(pathname)
    const order = match && orders.get(match[1])
    if (!order) throw new HttpError(404, 'order_missing')
    const action = match[2]
    snapshot(order)
    if (req.method === 'GET') {
      if (!action || action === 'status') return json(res, 200, snapshot(order))
      if (action === 'qr' && order.status === 'pending' && Date.now() < order.expiresAt) {
        if (url.searchParams.get('v') !== String(order.revision)) throw new HttpError(409, 'qr_replaced')
        const png = await QRCode.toBuffer('checkout-demo:' + order.wallet + ':' + order.id + ':' + order.revision,
          {width: 384, margin: 4, errorCorrectionLevel: 'M'})
        res.writeHead(200, {'Content-Type': 'image/png', 'Cache-Control': 'no-store'})
        return res.end(png)
      }
      throw new HttpError(409, 'order_changed')
    }
    if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed')
    const body = await readBody(req)
    snapshot(order)
    if (action === 'simulate') {
      if (!['success', 'failed', 'expire'].includes(body.outcome)) throw new HttpError(400, 'invalid_outcome')
      if (order.status === 'pending') {
        if (body.outcome === 'expire') order.expiresAt = Math.min(order.expiresAt, Date.now())
        else order.status = body.outcome
      }
    } else if (action === 'account' || action === 'payer') {
      if (order.status === 'pending' && order.mobile === body.mobile) return json(res, 200, snapshot(order))
      if (Date.now() >= order.expiresAt || order.status !== (action === 'account' ? 'account' : 'pending'))
        throw new HttpError(409, 'order_changed')
      if (typeof body.mobile !== 'string' || !/^03\d{9}$/.test(body.mobile)) throw new HttpError(422, 'invalid_mobile')
      order.mobile = body.mobile
      order.revision++
      order.status = 'pending'
    } else throw new HttpError(404, 'unknown_action')
    json(res, 200, snapshot(order))
  }
  function install(server) {
    server.middlewares.use((req, res, next) => {
      const url = new URL(req.url ?? '/', 'http://localhost')
      if (url.pathname.startsWith('/api/')) {
        api(req, res, url).catch(e => json(res, e.status ?? 500, {error: e.status ? e.message : 'server_error'}))
        return
      }
      const route = /^\/checkout\/(jazzcash|easypaisa)(?:\/(?:pay|result))?\/?$/.exec(url.pathname)
      if (route) req.url = '/checkout/' + route[1] + '/index.html' + url.search
      next()
    })
  }
  return {name: 'local-checkout-mock', configureServer: install, configurePreviewServer: install}
}
