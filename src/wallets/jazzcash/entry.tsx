import { render } from 'preact'
import { Checkout } from '../../checkout'
import { jazzcash } from '../../wallet'

const loadPayment = () => import('./payment')
render(<Checkout wallet={jazzcash} loadPayment={loadPayment} />, document.getElementById('app')!)
