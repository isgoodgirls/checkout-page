import { QrPayment, type PaymentProps } from '../../qr-payment'

export default function EasypaisaPayment(props: PaymentProps) {
  return <QrPayment {...props} />
}
