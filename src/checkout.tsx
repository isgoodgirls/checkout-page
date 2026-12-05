import type { ComponentType } from 'preact'
import { useCallback, useEffect, useState } from 'preact/hooks'
import { api, ApiError, type Order } from './api'
import { Frame, PhoneForm, useLanguage, type T } from './ui'
import type { Wallet } from './wallet'
import type { PaymentProps } from './qr-payment'

function route(order: Order) {
  const step = order.status === 'account' ? '' : order.status === 'pending' ? '/pay' : '/result'
  return '/checkout/' + order.wallet + step + '?orderNo=' + encodeURIComponent(order.id)
}

function Summary({order,wallet,t,now}: {order: Order; wallet: Wallet; t: T; now: number}) {
  const seconds = Math.max(0, Math.ceil((order.expiresAt - Math.max(now, order.createdAt)) / 1000))
  const active = ['account','pending'].includes(order.status)
  const time = String(Math.floor(seconds / 60)).padStart(2,'0') + ':' + String(seconds % 60).padStart(2,'0')
  return <section class="hero">
    <div class="totals">
      <div><p class="eyebrow">{t('Payment method','ادائیگی کا طریقہ')}</p>
        <strong class="wallet-name" dir="ltr">{wallet.name}</strong></div>
      <div><p class="eyebrow">{t('Amount','رقم')}</p>
        <div class="amount" dir="ltr"><small>{order.currency}</small> {order.amount}</div></div>
    </div>
    <dl class="receipt-meta">
      <div><dt>{t('Order reference','آرڈر نمبر')}</dt><dd class="ref" dir="ltr">#{order.id.slice(0,8).toUpperCase()}</dd></div>
      {active && <div><dt>{t('Time remaining','باقی وقت')}</dt><dd class={'timer' + (seconds <= 60 ? ' low' : '')}>
        <span class="progress" aria-hidden="true"><i style={{width: Math.max(0, Math.min(100, (order.expiresAt-now)/(order.expiresAt-order.createdAt)*100)) + '%'}}/></span>
        <bdi>{time}</bdi></dd></div>}
    </dl>
  </section>
}

function Result({order,t}: {order: Order; t: T}) {
  const success = order.status === 'success'
  const expired = order.status === 'expired'
  return <section class="panel result">
    <span class={'result-icon ' + (success ? 'ok' : 'bad')} aria-hidden="true">{success ? '✓' : expired ? '◷' : '×'}</span>
    <h1>{success ? t('Payment received','ادائیگی موصول ہو گئی') : expired ? t('Order expired','آرڈر ختم ہو گیا') : t('Payment declined','ادائیگی مسترد ہو گئی')}</h1>
    <p>{success ? t('Your payment is complete.','آپ کی ادائیگی مکمل ہو گئی ہے۔') :
      expired ? t('The payment window has closed. Start a new order to try again.','ادائیگی کا وقت ختم ہو گیا ہے۔ دوبارہ کوشش کے لیے نیا آرڈر بنائیں۔') :
      t('Your wallet declined this payment.','آپ کے والیٹ نے یہ ادائیگی مسترد کر دی۔')}</p>
    <a class="primary" href={'/checkout/' + order.wallet}>{t('Start another order','نیا آرڈر شروع کریں')}</a>
    <a class="text-link" href="/">{t('Choose another wallet','دوسرا والیٹ منتخب کریں')}</a>
  </section>
}

type PaymentScreen = ComponentType<PaymentProps>

export function Checkout({wallet,loadPayment}: {wallet: Wallet; loadPayment: () => Promise<{default: PaymentScreen}>}) {
  const lang = useLanguage()
  const {t} = lang
  const [order,setOrder] = useState<Order|null>(null)
  const [Payment,setPayment] = useState<PaymentScreen|null>(null)
  const [now,setNow] = useState(Date.now())
  const [error,setError] = useState<'missing'|'network'|null>(null)
  const [retry,setRetry] = useState(0)
  const accept = useCallback((next: Order) => {
    if (next.wallet !== wallet.id) { setError('missing'); return }
    setOrder(next)
    const target = route(next)
    if (location.pathname + location.search !== target) history.replaceState(null,'',target)
  }, [wallet.id])

  useEffect(() => {
    let active = true
    const id = new URL(location.href).searchParams.get('orderNo')
    setError(null)
    const load = id ? api.load(id) : api.create(wallet.id)
    load.then(o => { if (active) accept(o) }).catch(e => {
      if (active) setError(e instanceof ApiError && e.status === 404 ? 'missing' : 'network')
    })
    return () => { active = false }
  }, [wallet.id,retry,accept])

  useEffect(() => {
    if (!order || !['account','pending'].includes(order.status)) return
    const tick = window.setInterval(() => setNow(Date.now()),1000)
    return () => clearInterval(tick)
  }, [order?.status])

  const accountExpired = order?.status === 'account' && now >= order.expiresAt
  useEffect(() => {
    if (order?.status !== 'pending' || Payment) return
    let active = true
    loadPayment().then(module => { if (active) setPayment(() => module.default) })
      .catch(() => { if (active) setError('network') })
    return () => { active = false }
  }, [order?.status, Payment, loadPayment, retry])
  useEffect(() => {
    if (!accountExpired || !order) return
    let active = true
    const sync = () => api.load(order.id).then(o => { if (active) accept(o) }).catch(() => {})
    void sync()
    const timer = window.setInterval(sync,5000)
    return () => { active=false; clearInterval(timer) }
  }, [accountExpired,order?.id,accept])

  const hasSteps = !error && (order?.status === 'account' || order?.status === 'pending')
  return <Frame language={lang} wallet={wallet}
    steps={hasSteps && <ol class="steps">
      <li class={order.status === 'account' ? 'active' : 'done'} aria-current={order.status === 'account' ? 'step' : undefined}>
        <b>{order.status === 'account' ? '1' : '✓'}</b>{t('Your account','آپ کا اکاؤنٹ')}</li>
      <li class={order.status === 'pending' ? 'active' : ''} aria-current={order.status === 'pending' ? 'step' : undefined}>
        <b>2</b>{t('Scan and pay','اسکین اور ادائیگی')}</li></ol>}
    summary={order && !error && <Summary order={order} wallet={wallet} t={t} now={now}/>}>
    {error ? <section class="panel"><h1>{error === 'missing' ? t('Order unavailable','آرڈر دستیاب نہیں') : t('Connection interrupted','کنکشن منقطع ہو گیا')}</h1>
      <p>{error === 'missing' ? t('Open a new order for this wallet.','اس والیٹ کے لیے نیا آرڈر کھولیں۔') : t('Try loading this order again.','آرڈر دوبارہ لوڈ کریں۔')}</p>
      {error === 'missing' ? <a class="primary" href={'/checkout/'+wallet.id}>{t('New order','نیا آرڈر')}</a> : <button class="primary" onClick={() => setRetry(v=>v+1)}>{t('Retry','دوبارہ کوشش کریں')}</button>}</section>
    : !order ? <p role="status">{t('Loading checkout…','چیک آؤٹ لوڈ ہو رہا ہے…')}</p>
    : <>
      {order.status === 'account' ? <section class="panel"><h1>{t('Confirm your account','اپنے اکاؤنٹ کی تصدیق کریں')}</h1>
        <p>{t('Use the same ' + wallet.name + ' number when you pay.','ادائیگی کے لیے یہی ' + wallet.name + ' نمبر استعمال کریں۔')}</p>
        <PhoneForm t={t} label={t('Wallet mobile number','والیٹ موبائل نمبر')} button={t('Confirm account','اکاؤنٹ کی تصدیق کریں')}
          submit={async mobile => {
            try { accept(await api.account(order.id,mobile)) }
            catch(e) { if (e instanceof ApiError && e.status === 409) accept(await api.load(order.id)); else throw e }
          }}/></section>
      : order.status === 'pending' ? (Payment
        ? <Payment order={order} wallet={wallet} t={t} accept={accept} now={now}/>
        : <p role="status">{t('Loading QR code…','QR کوڈ لوڈ ہو رہا ہے…')}</p>) : <Result order={order} t={t}/>}
    </>}
  </Frame>
}
