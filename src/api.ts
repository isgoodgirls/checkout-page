import type { Wallet } from './wallet'

export interface Order {
  id: string
  wallet: Wallet['id']
  amount: string
  currency: string
  mobile: string
  status: 'account' | 'pending' | 'success' | 'failed' | 'expired'
  createdAt: number
  expiresAt: number
  revision: number
  qrUrl: string | null
}

export class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

async function request(path: string, body?: object): Promise<Order> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 7000)
  try {
    const response = await fetch('/api/orders' + path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: controller.signal,
    })
    const data = await response.json()
    if (!response.ok) throw new ApiError(response.status, data.error)
    return data
  } finally { clearTimeout(timeout) }
}

export const api = {
  create: (wallet: Wallet['id']) => request('', {wallet}),
  load: (id: string) => request('/' + encodeURIComponent(id)),
  status: (id: string) => request('/' + encodeURIComponent(id) + '/status'),
  account: (id: string, mobile: string) => request('/' + encodeURIComponent(id) + '/account', {mobile}),
  payer: (id: string, mobile: string) => request('/' + encodeURIComponent(id) + '/payer', {mobile}),
}
