import { QrPayment, type PaymentProps } from '../../qr-payment'

export default function JazzCashPayment(props: PaymentProps) {
  return <QrPayment {...props} />
}
