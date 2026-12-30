import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Check, PackageSearch, Search } from 'lucide-react'
import { trpc } from '@/providers/trpc'
import { money } from '../data'
import { orderStatusLabels, type OrderStatus } from '@contracts/shop'
import './admin.css'

type TrackResult = Awaited<ReturnType<ReturnType<typeof trpc.useUtils>['shop']['trackOrder']['fetch']>>

const steps: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'shipped', 'delivered']

export default function TrackOrder() {
  const [params] = useSearchParams()
  const [orderNumber, setOrderNumber] = useState(params.get('order') ?? '')
  const [phone, setPhone] = useState('')
  const [result, setResult] = useState<TrackResult | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const utils = trpc.useUtils()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setResult(null)
    if (!orderNumber.trim() || phone.replace(/\D/g, '').length < 9) {
      setError('أدخلي رقم الطلب ورقم الجوال المستخدم عند الشراء.')
      return
    }
    setLoading(true)
    try {
      const data = await utils.shop.trackOrder.fetch({ orderNumber: orderNumber.trim(), phone })
      setResult(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر البحث عن الطلب الآن.')
    } finally {
      setLoading(false)
    }
  }

  const currentStep = result ? steps.indexOf(result.status) : -1

  return (
    <div dir="rtl" className="track-page">
      <header className="track-header"><Link to="/" className="brand"><span className="brand-ar">ميار</span><span className="brand-latin">MAYAR</span></Link><Link to="/" className="admin-button secondary small">العودة للمتجر</Link></header>
      <main className="track-main">
        <p className="small-label">أين وصل طلبك؟</p>
        <h1>تتبّع الطلب</h1>
        <p className="track-lead">أدخلي رقم الطلب الذي وصلك بعد الشراء ورقم الجوال الذي سجّلتِه معه. هذا التحقق يحمي خصوصية بياناتك.</p>
        <form className="track-form" onSubmit={submit} noValidate>
          <label>رقم الطلب<input dir="ltr" placeholder="MY-260129-1234" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value.toUpperCase())} /></label>
          <label>رقم الجوال<input dir="ltr" inputMode="tel" placeholder="01xxxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <button type="submit" className="admin-button" disabled={loading}><Search size={18} /> {loading ? 'جارٍ البحث…' : 'اعرض حالة الطلب'}</button>
        </form>
        {error && <div className="form-error" role="alert">{error}</div>}

        {result && (
          <section className="tracking-result" aria-live="polite">
            <div className="tracking-result-head"><div><small>رقم الطلب</small><strong dir="ltr">{result.number}</strong></div><span className={`status-pill status-${result.status}`}>{orderStatusLabels[result.status]}</span></div>
            {result.status !== 'cancelled' ? (
              <div className="tracking-steps">
                {steps.map((step, index) => <div key={step} className={index <= currentStep ? 'done' : ''}><span>{index < currentStep ? <Check size={16} /> : index + 1}</span><p>{orderStatusLabels[step]}</p></div>)}
              </div>
            ) : <div className="admin-notice">أُلغي هذا الطلب. تواصلي مع ميار إذا كنتِ تودين معرفة السبب أو إعادة الطلب.</div>}
            <div className="tracking-meta"><div><span>تاريخ الطلب</span><strong>{new Date(result.createdAt).toLocaleDateString('ar-SA')}</strong></div><div><span>مدينة التوصيل</span><strong>{result.city}</strong></div><div><span>الإجمالي عند الاستلام</span><strong>{money(result.total)} ج.م</strong></div></div>
            <div className="tracking-items">{result.items.map((item, i) => <div key={`${item.productId}-${i}`}><img src={item.image} alt="" width="64" height="64" /><span><strong>{item.name} × {item.quantity}</strong><small>{item.size} · {item.color}</small></span></div>)}</div>
          </section>
        )}
        {!result && !error && <div className="track-empty"><PackageSearch size={40} /><p>ستظهر هنا مراحل الطلب وقطع المشتريات بعد التحقق.</p></div>}
      </main>
    </div>
  )
}
