import { useEffect, useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import type { Wallet } from './wallet'
import './style.css'

export type T = (english: string, urdu: string) => string

export function useLanguage() {
  const [lang, set] = useState(() => {
    try { return localStorage.getItem('checkout-lang') || (navigator.language.startsWith('ur') ? 'ur' : 'en') }
    catch { return 'en' }
  })
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr'
    try { localStorage.setItem('checkout-lang', lang) } catch {}
  }, [lang])
  return {lang, set, t: ((en, ur) => lang === 'ur' ? ur : en) as T}
}

export function Frame({language, wallet, steps, summary, children}: {
  language: ReturnType<typeof useLanguage>
  wallet?: Wallet
  steps?: ComponentChildren
  summary?: ComponentChildren
  children: ComponentChildren
}) {
  const {lang,set,t} = language
  return <main class="shell" data-wallet={wallet?.id}>
    <header class="mast">
      <a href="/" class="brand" aria-label={t('Checkout home','چیک آؤٹ ہوم')}>Checkout</a>
      <div class="languages" aria-label={t('Language','زبان')} dir="ltr">
        <button aria-pressed={lang === 'en'} onClick={() => set('en')}>EN</button>
        <button aria-pressed={lang === 'ur'} lang="ur" onClick={() => set('ur')}>اردو</button>
      </div>
    </header>
    {steps}
    {summary}
    <div class="action-side">{children}</div>
  </main>
}

export function Mark({wallet}: {wallet: Wallet}) {
  return <span aria-hidden="true" class={'wallet-mark ' + wallet.id}>{wallet.mark}</span>
}

export function formatPhone(phone: string) { return phone.slice(0, 4) + ' ' + phone.slice(4) }

export function normalizePhone(input: string) {
  const digits = input.replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 0x6f0))
    .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/[\s()-]/g, '')
  return digits.replace(/^(?:\+92|0092|92)(3\d*)$/, '0$1')
}

export function PhoneForm({t,label,button,initial = '',submit}: {
  t: T; label: string; button: string; initial?: string; submit: (mobile: string) => Promise<void>
}) {
  const [value, setValue] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'number'|'network'|null>(null)
  return <form noValidate onSubmit={async e => {
    e.preventDefault()
    if (busy) return
    const mobile = normalizePhone(value)
    if (!/^03\d{9}$/.test(mobile)) { setError('number'); return }
    setError(null); setBusy(true)
    try { await submit(mobile) } catch { setError('network') } finally { setBusy(false) }
  }}>
    <label for="mobile">{label}</label>
    <div class={'field' + (error === 'number' ? ' invalid' : '')} dir="ltr">
      <span class="prefix">PK</span><input id="mobile" type="tel" inputMode="tel" autoComplete="off" placeholder="03XX XXXXXXX"
        aria-invalid={error === 'number'} aria-describedby="phone-help" value={value}
        onInput={e => { setValue(e.currentTarget.value); setError(null) }} />
    </div>
    <p id="phone-help" class={error ? 'error' : 'hint'} aria-live="polite">{error === 'number'
      ? t('Enter 11 digits starting with 03.', '03 سے شروع ہونے والے 11 ہندسے درج کریں۔')
      : error === 'network' ? t('Could not save. Check your connection and try again.', 'محفوظ نہیں ہوا۔ کنکشن چیک کریں اور دوبارہ کوشش کریں۔')
      : t('Enter your 11-digit wallet number.', 'اپنے والیٹ کا 11 ہندسوں والا نمبر درج کریں۔')}</p>
    <button class="primary" disabled={busy}>{busy ? t('Saving…','محفوظ ہو رہا ہے…') : button}</button>
  </form>
}
