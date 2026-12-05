import { render } from 'preact'
import { Checkout } from '../../checkout'
import { easypaisa } from '../../wallet'

const loadPayment = () => import('./payment')
render(<Checkout wallet={easypaisa} loadPayment={loadPayment} />, document.getElementById('app')!)
