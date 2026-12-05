import { render } from 'preact'
import { Frame, Mark, useLanguage } from './ui'
import { jazzcash, easypaisa } from './wallet'

function Home() {
  const language = useLanguage()
  const {t} = language
  return <Frame language={language}>
    <section class="intro">
      <h1>{t('Choose your wallet','اپنا والیٹ منتخب کریں')}</h1>
      <p>{t('You’ll confirm your mobile number in the next step.','اگلے مرحلے میں اپنے موبائل نمبر کی تصدیق کریں۔')}</p>
    </section>
    <nav class="wallet-list" aria-label={t('Payment wallets','ادائیگی کے والیٹ')}>
      {[jazzcash, easypaisa].map(w => <a key={w.id} href={'/checkout/' + w.id} class="wallet-option">
        <Mark wallet={w}/><strong>{w.name}</strong><span aria-hidden="true" class="chevron">›</span></a>)}
    </nav>
  </Frame>
}
render(<Home/>, document.getElementById('app')!)
