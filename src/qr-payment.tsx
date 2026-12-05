import { useEffect, useRef, useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { api, ApiError, type Order } from './api'
import { formatPhone, PhoneForm, type T } from './ui'
import type { Wallet } from './wallet'

export interface PaymentProps { order: Order; wallet: Wallet; t: T; now: number; accept: (order: Order) => void }

function Dialog({children, close, title}: {children: ComponentChildren; close: () => void; title: string}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  },[])
  return <dialog ref={ref} aria-labelledby="sheet-title" onCancel={e => {e.preventDefault(); close()}}>
    <div class="sheet-head"><h2 id="sheet-title">{title}</h2><button type="button" aria-label="Close" class="close" onClick={close}>×</button></div>
    {children}
  </dialog>
}

function usePaymentStatus({order,accept}: PaymentProps) {
  const [unstable,setUnstable] = useState(false)
  const [received,setReceived] = useState(false)
  const trigger = useRef<() => void>(()=>{})
  useEffect(() => {
    let active = true, busy = false, settled = false, last = 0, failures = 0
    let redirect: number | undefined
    const check = async () => {
      if (busy || settled || !active) return
      busy = true
      last = Date.now()
      try {
        const next = await api.status(order.id)
        if (!active) return
        failures = 0
        setUnstable(false)
        if (next.status === 'success') {
          settled = true
          setReceived(true)
          redirect = window.setTimeout(() => accept(next),2000)
        } else if (next.status !== 'pending') {
          settled = true
          accept(next)
        } else if (next.revision > order.revision || next.expiresAt < order.expiresAt) accept(next)
      } catch (e) {
        if (!active) return
        if (e instanceof ApiError && e.status === 404) { location.reload(); return }
        if (++failures >= 3) setUnstable(true)
      } finally { busy = false }
    }
    const resume = () => { if (!document.hidden && Date.now()-last >= 2000) void check() }
    trigger.current = check
    void check()
    const interval = window.setInterval(check,5000)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('focus', resume)
    window.addEventListener('pageshow', resume)
    return () => {
      active=false
      clearInterval(interval); clearTimeout(redirect)
      document.removeEventListener('visibilitychange',resume)
      window.removeEventListener('focus',resume)
      window.removeEventListener('pageshow',resume)
    }
  },[order.id,order.revision,order.expiresAt,accept])
  return {unstable,received,check: () => trigger.current()}
}

export function QrPayment(props: PaymentProps) {
  const {order,wallet,t,accept,now} = props
  const {unstable,received,check} = usePaymentStatus(props)
  const [modal,setModal] = useState<'payer'|'image'|null>(null)
  const [saved,setSaved] = useState(false)
  const [busy,setBusy] = useState(false)
  const [same,setSame] = useState(false)
  const expired = now >= order.expiresAt
  useEffect(() => {
    if (expired || received) setModal(null)
  },[expired,received])

  async function save() {
    if (busy || !order.qrUrl) return
    setBusy(true)
    try {
      if (/Android.*; wv\)/i.test(navigator.userAgent)) { setModal('image'); return }
      const r = await fetch(order.qrUrl)
      if (!r.ok) throw new Error()
      const blob = await r.blob()
      const filename = wallet.id + '-' + order.id.slice(0,8) + '.png'
      const file = new File([blob],filename,{type:'image/png'})
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      if (ios && navigator.canShare?.({files:[file]})) await navigator.share({files:[file]})
      else {
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url; link.download = filename; link.click()
        window.setTimeout(() => URL.revokeObjectURL(url),30_000)
      }
      setSaved(true)
    } catch(e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setModal('image')
    } finally { setBusy(false) }
  }

  if (received || expired) return <section class="panel result" role="status">
    <span class="result-icon ok">{received ? '✓' : '◷'}</span>
    <h1>{received ? t('Payment received','ادائیگی موصول ہو گئی') : t('Confirming final status','حتمی صورتحال کی تصدیق')}</h1>
    <p>{received ? t('Opening your receipt…','آپ کی رسید کھل رہی ہے…') : t('The payment window has ended. We’ll check for a final result for up to 60 seconds.','وقت ختم ہو گیا ہے۔ حتمی نتیجے کے لیے 60 سیکنڈ تک انتظار کریں۔')}</p>
    {unstable && <p>{t('Connection interrupted. Retrying…','کنکشن منقطع ہے۔ دوبارہ کوشش جاری ہے…')}</p>}
  </section>

  return <section class="panel pay">
    <div class="section-head"><h1>{t('Scan and pay','اسکین اور ادائیگی')}</h1><span class="live"><i/>{t('Awaiting payment','ادائیگی کا انتظار')}</span></div>
    <div class="payer"><div><small>{t('Pay from','ادائیگی کا نمبر')}</small><strong dir="ltr">{formatPhone(order.mobile)}</strong></div>
      <button class="link-button" onClick={() => {setModal('payer'); setSame(false)}}>{t('Change','تبدیل کریں')}</button></div>
    <button type="button" class="qr-frame" aria-label={t('Save QR code','QR کوڈ محفوظ کریں')} onClick={save} disabled={busy}>
      <img src={order.qrUrl!} width="208" height="208" alt={t('Payment QR code','ادائیگی کا QR کوڈ')}/></button>
    <p class="qr-note">{t('Amount included · For this order only','رقم شامل ہے · صرف اس آرڈر کے لیے')}</p>
    <button class="primary" disabled={busy} onClick={save}>{saved ? t('Save QR again','QR دوبارہ محفوظ کریں') : t('Save QR code','QR کوڈ محفوظ کریں')}</button>
    {same && <p role="status">{t('This QR already uses that number. Checking your payment…','یہ QR اسی نمبر کے لیے ہے۔ ادائیگی کی جانچ جاری ہے…')}</p>}
    {unstable && <p role="status" class="error">{t('Connection interrupted. Retrying…','کنکشن منقطع ہے۔ دوبارہ کوشش جاری ہے…')}</p>}
    <details><summary>{t('How to pay','ادائیگی کیسے کریں')}</summary><p>{t('Scan this code with your ' + wallet.name + ' app and confirm the amount. This page updates when payment is received.','اپنی ' + wallet.name + ' ایپ سے یہ کوڈ اسکین کریں اور رقم کی تصدیق کریں۔ ادائیگی موصول ہونے پر یہ صفحہ اپ ڈیٹ ہو جائے گا۔')}</p></details>
    {modal === 'payer' && <Dialog close={() => setModal(null)} title={t('Change wallet number','والیٹ نمبر تبدیل کریں')}>
      <PhoneForm t={t} label={t('New wallet number','نیا والیٹ نمبر')} button={t('Update number','نمبر اپ ڈیٹ کریں')} initial={order.mobile}
        submit={async mobile => {
          if (mobile === order.mobile) {setSame(true); setModal(null); check(); return}
          try { accept(await api.payer(order.id,mobile)) }
          catch(e) { if (e instanceof ApiError && e.status===409) {check(); setModal(null); return} throw e }
          setSaved(false); setModal(null)
        }}/></Dialog>}
    {modal === 'image' && <Dialog close={() => setModal(null)} title={t('Save this QR image','یہ QR تصویر محفوظ کریں')}>
      <img class="large-qr" src={order.qrUrl!} alt={t('Payment QR code','ادائیگی کا QR کوڈ')}/><p>{t('Long-press the image or take a screenshot.','تصویر کو دبا کر رکھیں یا اسکرین شاٹ لیں۔')}</p></Dialog>}
  </section>
}
