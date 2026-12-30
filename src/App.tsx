import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  Heart,
  Leaf,
  Menu,
  Minus,
  PackageCheck,
  Plus,
  Ruler,
  Search,
  ShoppingBag,
  Sparkles,
  Sprout,
  Trash2,
  Truck,
  Wind,
  X,
} from 'lucide-react'
import { Routes, Route, useNavigate } from 'react-router'
import { categories, money, type CartItem, type Category, type Product } from './data'
import { FREE_SHIPPING_MINIMUM, SHIPPING_FEE } from '@contracts/shop'
import { trpc } from '@/providers/trpc'
import Login from './pages/Login'
import NotFound from './pages/NotFound'
import Admin from './pages/Admin'
import TrackOrder from './pages/TrackOrder'
import './App.css'

type Filter = Category | 'sale' | 'favorites'
type PolicyKey = 'shipping' | 'returns' | 'privacy'
interface OrderResult { number: string; total: number; name: string }

const policyContent: Record<PolicyKey, { title: string; paragraphs: string[] }> = {
  shipping: {
    title: 'الشحن والتوصيل',
    paragraphs: [
      'نجهّز الطلب خلال 24 ساعة من تأكيده، ويستغرق التوصيل المعتاد من 2 إلى 4 أيام عمل داخل المدن الرئيسية.',
      'تكلفة الشحن 60 ج.م، وتصبح مجانية للطلبات التي تتجاوز 1500 ج.م. تظهر التكلفة النهائية دائمًا قبل تأكيد الطلب.',
    ],
  },
  returns: {
    title: 'الاستبدال والإرجاع',
    paragraphs: [
      'يمكن طلب الاستبدال أو الإرجاع خلال 14 يومًا من الاستلام، بشرط بقاء القطعة بحالتها الأصلية وملصقاتها ولم تُستخدم أو تُغسل.',
      'نستبدل المقاس بسهولة، ونراجع أي ملاحظة تتعلق بجودة القطعة بأولوية. يُسدد مبلغ الطلب عند الاستلام وفق المبلغ الموضح في الطلب.',
    ],
  },
  privacy: {
    title: 'الخصوصية وبياناتك',
    paragraphs: [
      'تُحفظ السلة والمفضلة في متصفحك فقط حتى تنتقل بين الزيارات على الجهاز نفسه. لا تتم مزامنتها مع أجهزة أخرى.',
      'تُحفظ بيانات الطلب والتواصل بأمان في قاعدة بيانات المتجر وتُستخدم فقط لتأكيد الطلب وتجهيزه وتوصيله وخدمة ما بعد البيع. لا نعرض عنوانك كاملًا عبر صفحة تتبّع الطلب العامة.',
    ],
  },
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return value ? (JSON.parse(value) as T) : fallback
  } catch {
    return fallback
  }
}

function scrollToId(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}

function BotanicalMark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 80 92" fill="none" aria-hidden="true">
      <path d="M39 88C40 61 37 40 43 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M40 62C26 61 18 52 19 42C31 42 39 50 40 62Z" stroke="currentColor" strokeWidth="1.4" />
      <path d="M39 46C52 43 60 33 58 24C47 26 40 35 39 46Z" stroke="currentColor" strokeWidth="1.4" />
      <path d="M41 29C32 26 29 18 31 11C38 13 42 20 41 29Z" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="44" cy="8" r="3" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  )
}

function DialogShell({ children, onClose, label, drawer = false }: { children: ReactNode; onClose: () => void; label: string; drawer?: boolean }) {
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => { onCloseRef.current = onClose }, [onClose])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const panel = panelRef.current
    panel?.querySelector<HTMLElement>('button, input, select, textarea, [tabindex="0"]')?.focus()

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
      if (event.key === 'Tab' && panel) {
        const focusable = Array.from(panel.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input, select, textarea, [tabindex="0"]'))
        if (!focusable.length) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    <div
      className={`overlay ${drawer ? 'drawer-overlay' : ''}`}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}
      role="presentation"
    >
      <div ref={panelRef} className={drawer ? 'drawer-panel' : 'modal-panel'} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  )
}

function ProductCard({ product, favorite, onFavorite, onOpen }: { product: Product; favorite: boolean; onFavorite: () => void; onOpen: () => void }) {
  return (
    <article className="product-card">
      <div className="product-visual">
        <button type="button" className="product-image-button" onClick={onOpen} aria-label={`عرض تفاصيل ${product.name}`}>
          <img src={product.image} alt={product.name} width="800" height="800" loading="lazy" />
        </button>
        {(product.stock <= 0 || product.badge) && <span className={`product-badge ${product.oldPrice || product.stock <= 0 ? 'sale-badge' : ''}`}>{product.stock <= 0 ? 'نفد المخزون' : product.badge}</span>}
        <button type="button" className={`favorite-button ${favorite ? 'is-favorite' : ''}`} onClick={onFavorite} aria-label={favorite ? `إزالة ${product.name} من المفضلة` : `إضافة ${product.name} إلى المفضلة`} aria-pressed={favorite}>
          <Heart size={19} fill={favorite ? 'currentColor' : 'none'} />
        </button>
        <button type="button" className="quick-view" onClick={onOpen}>{product.stock > 0 ? 'اختيار المقاس' : 'عرض التفاصيل'} <ArrowLeft size={15} /></button>
      </div>
      <div className="product-info">
        <div>
          <button type="button" className="product-title-link" onClick={onOpen}><h3>{product.name}</h3></button>
          <p>{product.subtitle}</p>
        </div>
        <div className="price-line">
          <strong>{money(product.price)} <small>ج.م</small></strong>
          {product.oldPrice && <del>{money(product.oldPrice)}</del>}
        </div>
      </div>
    </article>
  )
}

function ProductDetails({ product, favorite, onFavorite, onAdd, onSizeGuide }: { product: Product; favorite: boolean; onFavorite: () => void; onAdd: (size: string, color: string, quantity: number) => void; onSizeGuide: () => void }) {
  const [size, setSize] = useState(product.sizes[0])
  const [color, setColor] = useState(product.colors[0].name)
  const [quantity, setQuantity] = useState(1)

  return (
    <div className="product-detail-layout">
      <div className="detail-image-wrap">
        <img src={product.image} alt={product.name} width="1000" height="1000" />
        {product.badge && <span className="product-badge">{product.badge}</span>}
      </div>
      <div className="detail-copy">
        <p className="small-label">مجموعة ميار الموسمية</p>
        <h2>{product.name}</h2>
        <p className="detail-subtitle">{product.subtitle}</p>
        <div className="detail-price"><strong>{money(product.price)} ج.م</strong>{product.oldPrice && <del>{money(product.oldPrice)} ج.م</del>}<span>شامل ضريبة القيمة المضافة</span></div>
        <p className="detail-description">{product.description}</p>
        <p className={`stock-note ${product.stock < 10 ? 'low' : ''}`}>{product.stock > 0 ? `المتوفر الآن: ${product.stock} قطعة` : 'نفدت الكمية الحالية — أزيلي القطعة من السلة أو اختاري بديلًا'}</p>

        <div className="option-block">
          <div className="option-heading"><strong>اللون: {color}</strong></div>
          <div className="swatches">
            {product.colors.map((item) => (
              <button type="button" key={item.name} className={`swatch ${color === item.name ? 'selected' : ''}`} style={{ backgroundColor: item.value }} onClick={() => setColor(item.name)} aria-label={item.name} aria-pressed={color === item.name} />
            ))}
          </div>
        </div>

        <div className="option-block">
          <div className="option-heading">
            <strong>المقاس</strong>
            <button type="button" className="text-link compact" onClick={onSizeGuide}><Ruler size={16} /> دليل المقاسات</button>
          </div>
          <div className="size-options">
            {product.sizes.map((item) => <button type="button" key={item} className={size === item ? 'selected' : ''} onClick={() => setSize(item)} aria-pressed={size === item}>{item}</button>)}
          </div>
        </div>

        <div className="detail-actions">
          <div className="quantity-control" aria-label="الكمية">
            <button type="button" onClick={() => setQuantity((q) => Math.min(10, q + 1))} aria-label="زيادة الكمية"><Plus size={16} /></button>
            <span aria-live="polite">{quantity}</span>
            <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} aria-label="إنقاص الكمية"><Minus size={16} /></button>
          </div>
          <button type="button" className="button primary grow" disabled={product.stock <= 0} onClick={() => onAdd(size, color, Math.min(quantity, product.stock))}><ShoppingBag size={18} /> {product.stock > 0 ? `أضف إلى السلة · ${money(product.price * quantity)} ج.م` : 'نفد المخزون حاليًا'}</button>
          <button type="button" className={`icon-square ${favorite ? 'is-favorite' : ''}`} onClick={onFavorite} aria-label={favorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'} aria-pressed={favorite}><Heart size={20} fill={favorite ? 'currentColor' : 'none'} /></button>
        </div>

        <div className="detail-accordions">
          <details open><summary>الخامة والعناية <ChevronDown size={17} /></summary><p>{product.fabric}</p><p>{product.care}</p></details>
          <details><summary>الشحن والاستبدال <ChevronDown size={17} /></summary><p>توصيل خلال 2–4 أيام عمل، والشحن مجاني للطلبات فوق 1500 ج.م. يمكن استبدال المقاس خلال 14 يومًا.</p></details>
        </div>
      </div>
    </div>
  )
}

function SizeGuideContent() {
  return (
    <div className="prose-content">
      <p className="small-label">قيسي طول الطفل والصدر قبل الاختيار</p>
      <h2>دليل المقاسات</h2>
      <p>القياسات التالية إرشادية؛ إذا كان القياس بين مقاسين ننصح بالمقاس الأكبر ليستمتع بها الطفل لفترة أطول.</p>
      <div className="table-scroll">
        <table className="size-table">
          <thead><tr><th>المقاس التقريبي</th><th>العمر</th><th>الطول (سم)</th><th>الوزن (كجم)</th></tr></thead>
          <tbody>
            <tr><td>62</td><td>0–3 أشهر</td><td>56–62</td><td>4–6</td></tr>
            <tr><td>68</td><td>3–6 أشهر</td><td>62–68</td><td>6–8</td></tr>
            <tr><td>74</td><td>6–9 أشهر</td><td>68–74</td><td>8–9</td></tr>
            <tr><td>80</td><td>9–12 شهرًا</td><td>74–80</td><td>9–11</td></tr>
            <tr><td>92</td><td>2–3 سنوات</td><td>86–92</td><td>12–14</td></tr>
            <tr><td>98</td><td>3–4 سنوات</td><td>92–98</td><td>14–16</td></tr>
            <tr><td>104</td><td>4–5 سنوات</td><td>98–104</td><td>16–18</td></tr>
            <tr><td>110</td><td>5–6 سنوات</td><td>104–110</td><td>18–20</td></tr>
          </tbody>
        </table>
      </div>
      <div className="tip-box"><Sparkles size={20} /><p><strong>فكرة ميار:</strong> اقيسي قطعة يحبها طفلك بالفعل وقارنيها بهذه الأرقام؛ هذا أدق من العمر وحده.</p></div>
    </div>
  )
}

function ContactForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const sendMessage = trpc.shop.sendMessage.useMutation()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (name.trim().length < 2 || contact.trim().length < 6 || message.trim().length < 8) {
      setError('اكتبي الاسم ووسيلة تواصل صحيحة ورسالة لا تقل عن 8 أحرف.')
      return
    }
    try {
      await sendMessage.mutateAsync({ name: name.trim(), contact: contact.trim(), message: message.trim() })
      setSent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر إرسال الرسالة الآن. حاولي مجددًا.')
    }
  }

  if (sent) return (
    <div className="success-state compact-success"><span className="success-icon"><Check size={28} /></span><h2>وصلت رسالتك إلى فريق ميار</h2><p>سُجّلت رسالتك في نظام المتجر، وسنتواصل معك عبر وسيلة الاتصال التي أضفتها.</p><button type="button" className="button primary" onClick={onDone}>العودة للمتجر</button></div>
  )

  return (
    <form className="contact-form" onSubmit={submit} noValidate>
      <p className="small-label">نسعد بحكايتك وسؤالك</p><h2>تواصلي مع ميار</h2>
      <p>سؤال عن المقاس، تغليف هدية، أو ملاحظة تودين مشاركتها؟ اكتبي لنا هنا.</p>
      {error && <div className="form-error" role="alert">{error}</div>}
      <label>الاسم<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
      <label>رقم الجوال أو البريد الإلكتروني<input value={contact} onChange={(e) => setContact(e.target.value)} dir="ltr" /></label>
      <label>الرسالة<textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} /></label>
      <button type="submit" className="button primary full" disabled={sendMessage.isPending}>{sendMessage.isPending ? 'جارٍ الإرسال…' : 'إرسال الرسالة'} <ArrowLeft size={18} /></button>
      <small className="local-note">تصل الرسالة مباشرة إلى لوحة إدارة ميار.</small>
    </form>
  )
}

function CheckoutPage({ cart, discount, products, couponCode, onBack, onOrderDone }: { cart: CartItem[]; discount: number; products: Product[]; couponCode?: string; onBack: () => void; onOrderDone: () => void }) {
  const [form, setForm] = useState({ name: '', phone: '', city: '', address: '', notes: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [order, setOrder] = useState<OrderResult | null>(null)
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())
  const createOrder = trpc.shop.createOrder.useMutation()
  const utils = trpc.useUtils()
  const subtotal = cart.reduce((sum, item) => sum + (products.find((p) => p.id === item.productId)?.price ?? 0) * item.quantity, 0)
  const shipping = subtotal >= FREE_SHIPPING_MINIMUM ? 0 : SHIPPING_FEE
  const total = Math.max(0, subtotal - discount + shipping)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setServerError('')
    const next: Record<string, string> = {}
    if (form.name.trim().length < 2) next.name = 'اكتبي الاسم الكامل.'
    if (!/^[0-9٠-٩\s+]{9,25}$/.test(form.phone)) next.phone = 'اكتبي رقم جوال صحيحًا من 9 إلى 15 رقمًا.'
    if (!form.city) next.city = 'اختاري محافظة التوصيل.'
    if (form.address.trim().length < 5) next.address = 'أضيفي الحي واسم الشارع بشكل واضح.'
    setErrors(next)
    if (Object.keys(next).length) return
    try {
      const result = await createOrder.mutateAsync({
        items: cart.map((item) => ({ productId: item.productId, size: item.size, color: item.color, quantity: item.quantity })),
        customer: form,
        couponCode,
        idempotencyKey,
      })
      setOrder({ number: result.number, total: result.total, name: form.name.trim() })
      setIdempotencyKey(crypto.randomUUID())
      onOrderDone()
      await utils.shop.catalog.invalidate()
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'تعذّر تسجيل الطلب. تأكدي من اتصالك وحاولي مجددًا.')
      await utils.shop.catalog.invalidate()
    }
  }

  if (order) return (
    <section className="checkout-success page-shell">
      <span className="success-icon large"><PackageCheck size={42} /></span>
      <p className="small-label">رقم الطلب {order.number}</p>
      <h1>شكرًا {order.name}، تم استلام طلبك</h1>
      <p className="success-lead">تم حفظ طلبك في نظام ميار، وسيتم التواصل معك لتأكيده قبل الشحن. القيمة المستحقة عند الاستلام: <strong>{money(order.total)} ج.م</strong>.</p>
      <div className="order-note"><strong>احتفظي برقم الطلب</strong><p>يمكنك متابعة حالة الطلب في صفحة «تتبّع الطلب» باستخدام هذا الرقم ورقم جوالك.</p></div>
      <div className="success-actions"><a className="button secondary" href={`/track?order=${encodeURIComponent(order.number)}`}>تتبّع الطلب</a><button type="button" className="button primary" onClick={onBack}>العودة للتسوّق <ArrowLeft size={18} /></button></div>
    </section>
  )

  return (
    <section className="checkout-page page-shell">
      <button type="button" className="text-link back-link" onClick={onBack}><ArrowLeft size={18} className="rtl-flip" /> العودة للمتجر</button>
      <div className="checkout-heading"><p className="small-label">خطوة أخيرة قبل أن تصلهم هديتك</p><h1>إتمام الطلب</h1><p>الدفع عند الاستلام · توصيل خلال 2–4 أيام عمل</p></div>
      {!cart.length ? (
        <div className="empty-state"><ShoppingBag size={40} /><h2>سلتك تنتظر أول قطعة</h2><p>اكتشفي مجموعة الحديقة واختاري ما يشبه أيام طفلك.</p><button type="button" className="button primary" onClick={onBack}>تصفّح المنتجات</button></div>
      ) : (
        <form className="checkout-layout" onSubmit={submit} noValidate>
          <div className="checkout-form-area">
            <div className="checkout-section-head"><h2>بيانات التوصيل</h2><span>الدفع عند الاستلام</span></div>
            {serverError && <div className="form-error" role="alert">{serverError}</div>}
            <div className="form-grid">
              <label className="full-span">الاسم الكامل<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" aria-invalid={!!errors.name} />{errors.name && <small className="field-error">{errors.name}</small>}</label>
              <label>رقم الجوال<input dir="ltr" inputMode="tel" placeholder="01xxxxxxxxx" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} autoComplete="tel" aria-invalid={!!errors.phone} />{errors.phone && <small className="field-error">{errors.phone}</small>}</label>
              <label>المدينة<select value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} aria-invalid={!!errors.city}><option value="">اختاري المحافظة</option><option>القاهرة</option><option>الجيزة</option><option>الإسكندرية</option><option>الدقهلية</option><option>الشرقية</option><option>البحيرة</option><option>المنوفية</option><option>الغربية</option><option>كفر الشيخ</option><option>أسيوط</option><option>سوهاج</option><option>المنيا</option><option>أسوان</option><option>الأقصر</option><option>بورسعيد</option><option>دمياط</option><option>الإسماعيلية</option><option>السويس</option><option>محافظة أخرى</option></select>{errors.city && <small className="field-error">{errors.city}</small>}</label>
              <label className="full-span">العنوان — الحي، الشارع، رقم المبنى<input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} autoComplete="street-address" aria-invalid={!!errors.address} />{errors.address && <small className="field-error">{errors.address}</small>}</label>
              <label className="full-span">ملاحظات أو تعليمات تغليف هدية <span className="optional">(اختياري)</span><textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
            </div>
            <div className="payment-option selected"><span className="radio-dot" /><div><strong>الدفع عند الاستلام</strong><small>تُحسب الأسعار والخصم والمخزون من الخادم عند التأكيد</small></div></div>
            <button type="submit" className="button primary checkout-submit" disabled={createOrder.isPending}>{createOrder.isPending ? 'جارٍ تسجيل طلبك…' : `تأكيد الطلب · ${money(total)} ج.م`} <ArrowLeft size={19} /></button>
            <p className="local-note">بتأكيدك الطلب أنت توافقين على تواصل ميار معك بشأن التوصيل باستخدام البيانات أعلاه.</p>
          </div>
          <aside className="order-summary">
            <h2>ملخص طلبك <span>({cart.reduce((n, i) => n + i.quantity, 0)})</span></h2>
            <div className="summary-items">
              {cart.map((item) => {
                const product = products.find((p) => p.id === item.productId)!
                return <div className="summary-item" key={item.key}><img src={product.image} alt="" width="72" height="72" /><div><strong>{product.name}</strong><small>{item.size} · {item.color}</small><span>الكمية: {item.quantity}</span></div><b>{money(product.price * item.quantity)} ج.م</b></div>
              })}
            </div>
            <div className="totals"><div><span>المجموع الفرعي</span><strong>{money(subtotal)} ج.م</strong></div>{discount > 0 && <div className="discount-line"><span>خصم ميار 10%</span><strong>− {money(discount)} ج.م</strong></div>}<div><span>الشحن</span><strong>{shipping === 0 ? 'مجاني' : `${money(shipping)} ج.م`}</strong></div><div className="grand-total"><span>الإجمالي</span><strong>{money(total)} ج.م</strong></div></div>
          </aside>
        </form>
      )}
    </section>
  )
}

function StoreApp() {
  const navigate = useNavigate()
  const utils = trpc.useUtils()
  const catalogQuery = trpc.shop.catalog.useQuery(undefined, { staleTime: 5000, refetchInterval: 30000, refetchOnWindowFocus: true })
  const products = useMemo(() => catalogQuery.data ?? [], [catalogQuery.data])
  const subscribe = trpc.shop.subscribe.useMutation()
  const [cart, setCart] = useState<CartItem[]>(() => readStorage('mayar-cart', []))
  const [favorites, setFavorites] = useState<string[]>(() => readStorage('mayar-favorites', []))
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('featured')
  const [selected, setSelected] = useState<Product | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [sizeOpen, setSizeOpen] = useState(false)
  const [contactOpen, setContactOpen] = useState(false)
  const [policy, setPolicy] = useState<PolicyKey | null>(null)
  const [toast, setToast] = useState('')
  const [couponInput, setCouponInput] = useState('')
  const [couponApplied, setCouponApplied] = useState(false)
  const [couponError, setCouponError] = useState('')
  const [checkout, setCheckout] = useState(false)
  const [newsletter, setNewsletter] = useState('')
  const [newsletterDone, setNewsletterDone] = useState(false)

  useEffect(() => {
    const afterLogin = sessionStorage.getItem('mayar-after-login')
    if (afterLogin) {
      sessionStorage.removeItem('mayar-after-login')
      navigate(afterLogin)
    }
  }, [navigate])

  const visibleCart = useMemo(() => !catalogQuery.data ? cart : cart.filter((item) => catalogQuery.data.some((product) => product.id === item.productId)), [cart, catalogQuery.data])
  useEffect(() => { if (catalogQuery.data) localStorage.setItem('mayar-cart', JSON.stringify(visibleCart)) }, [catalogQuery.data, visibleCart])
  useEffect(() => {
    const source = new EventSource('/api/catalog-events')
    source.addEventListener('catalog', () => { void utils.shop.catalog.invalidate() })
    return () => source.close()
  }, [utils])
  useEffect(() => { localStorage.setItem('mayar-favorites', JSON.stringify(favorites)) }, [favorites])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  const subtotal = useMemo(() => visibleCart.reduce((sum, item) => sum + (products.find((p) => p.id === item.productId)?.price ?? 0) * item.quantity, 0), [visibleCart, products])
  const discount = couponApplied ? Math.round(subtotal * 0.1) : 0
  const cartCount = visibleCart.reduce((sum, item) => sum + item.quantity, 0)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const list = products.filter((product) => {
      const matchesFilter = filter === 'all' || (filter === 'sale' ? !!product.oldPrice : filter === 'favorites' ? favorites.includes(product.id) : product.category === filter)
      const matchesQuery = !needle || `${product.name} ${product.subtitle} ${product.description}`.toLowerCase().includes(needle)
      return matchesFilter && matchesQuery
    })
    return [...list].sort((a, b) => {
      if (sort === 'price-asc') return a.price - b.price
      if (sort === 'price-desc') return b.price - a.price
      return Number(b.featured) - Number(a.featured)
    })
  }, [filter, query, sort, favorites, products])

  const heroItems = products.slice(0, 3)
  const girlsCover = products.find((p) => p.category === 'girls' && p.featured) ?? products.find((p) => p.category === 'girls') ?? products[0]
  const newbornCover = products.find((p) => p.category === 'newborn' && p.featured) ?? products.find((p) => p.category === 'newborn') ?? products[1] ?? products[0]
  const boysCover = products.find((p) => p.category === 'boys' && p.featured) ?? products.find((p) => p.category === 'boys') ?? products[2] ?? products[0]
  const editorialCover = girlsCover ?? products[0]

  const submitNewsletter = async (event: FormEvent) => {
    event.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(newsletter)) { setToast('أدخلي بريدًا إلكترونيًا صحيحًا'); return }
    try {
      await subscribe.mutateAsync({ email: newsletter.trim() })
      setNewsletterDone(true)
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'تعذّر الاشتراك الآن')
    }
  }

  const chooseCategory = (next: Filter) => {
    setFilter(next)
    setQuery('')
    setCheckout(false)
    setMenuOpen(false)
    setTimeout(() => scrollToId('collection'), 20)
  }

  const goHomeSection = (id: string) => {
    setCheckout(false)
    setMenuOpen(false)
    setTimeout(() => scrollToId(id), 20)
  }

  const toggleFavorite = (id: string) => {
    const exists = favorites.includes(id)
    setFavorites((items) => exists ? items.filter((item) => item !== id) : [...items, id])
    setToast(exists ? 'أُزيلت القطعة من المفضلة' : 'حُفظت القطعة في المفضلة')
  }

  const addToCart = (product: Product, size: string, color: string, quantity: number) => {
    const key = `${product.id}-${size}-${color}`
    setCart((items) => {
      const found = items.find((item) => item.key === key)
      if (found) return items.map((item) => item.key === key ? { ...item, quantity: Math.min(20, item.quantity + quantity) } : item)
      return [...items, { key, productId: product.id, size, color, quantity }]
    })
    setSelected(null)
    setCartOpen(true)
  }

  const updateQuantity = (key: string, delta: number) => {
    setCart((items) => items.flatMap((item) => item.key === key ? (item.quantity + delta < 1 ? [] : [{ ...item, quantity: Math.min(20, item.quantity + delta) }]) : [item]))
  }

  const applyCoupon = () => {
    if (couponInput.trim().toUpperCase() === 'MIYAR10') {
      setCouponApplied(true)
      setCouponError('')
      setToast('تم تفعيل خصم ميار 10%')
    } else {
      setCouponApplied(false)
      setCouponError('الرمز غير صحيح. جرّبي MIYAR10.')
    }
  }

  const startCheckout = () => {
    setCartOpen(false)
    setCheckout(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const navItems = (
    <>
      <button type="button" onClick={() => chooseCategory('all')}>المتجر</button>
      <button type="button" onClick={() => chooseCategory('newborn')}>حديثو الولادة</button>
      <button type="button" onClick={() => chooseCategory('girls')}>لبنات</button>
      <button type="button" onClick={() => chooseCategory('boys')}>لأولاد</button>
      <button type="button" onClick={() => chooseCategory('sale')}>التخفيضات</button>
      <button type="button" onClick={() => goHomeSection('story')}>حكايتنا</button>
    </>
  )

  return (
    <div dir="rtl" id="top" className="site-root">
      <a className="skip-link" href="#main-content">تخطَّ إلى المحتوى</a>
      <div className="announcement-bar">
        <p>الشحن مجاني للطلبات فوق 1500 ج.م · استبدال المقاس بسهولة خلال 14 يومًا</p>
        <button type="button" onClick={() => chooseCategory('all')}>تسوّقي المجموعة <ArrowLeft size={14} /></button>
      </div>

      <header className="site-header">
        <div className="header-inner">
          <a href="#top" className="brand" onClick={() => { setCheckout(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }} aria-label="ميار — الرئيسية">
            <span className="brand-ar">ميار</span><span className="brand-latin">MAYAR</span>
          </a>
          <nav className="desktop-nav" aria-label="التنقل الرئيسي">{navItems}</nav>
          <div className="header-tools">
            <button type="button" className="header-icon" onClick={() => setSearchOpen(true)} aria-label="البحث في المنتجات"><Search size={21} /></button>
            <button type="button" className="header-icon favorite-header" onClick={() => chooseCategory('favorites')} aria-label={`المفضلة، ${favorites.length} قطع`}>
              <Heart size={20} />{favorites.length > 0 && <span className="tool-count">{favorites.length}</span>}
            </button>
            <button type="button" className="bag-button" onClick={() => setCartOpen(true)} aria-label={`سلة التسوق، ${cartCount} منتجات`}>
              <ShoppingBag size={20} /><span className="bag-text">السلة</span><span className="cart-count">({cartCount})</span>
            </button>
            <button type="button" className="header-icon menu-button" onClick={() => setMenuOpen(true)} aria-label="فتح القائمة"><Menu size={23} /></button>
          </div>
        </div>
      </header>

      {checkout ? (
        <main id="main-content"><CheckoutPage cart={visibleCart} discount={discount} products={products} couponCode={couponApplied ? 'MIYAR10' : undefined} onBack={() => { setCheckout(false); setTimeout(() => scrollToId('collection'), 20) }} onOrderDone={() => setCart([])} /></main>
      ) : (
        <main id="main-content">
          <section className="hero-section">
            <div className="hero-copy">
              <div className="hero-label"><BotanicalMark /> <span>ملابس تُحبّ الحياة اليومية</span></div>
              <h1>أيّام صغيرة،<br /><em>وذكريات واسعة.</em></h1>
              <p className="hero-lead">قطن يلامس بشرتهم بلطف، وألوان مستوحاة من الحديقة، وقصّات تترك مساحة للركض والضحك — وتُحفظ بعدها في الذاكرة.</p>
              <div className="hero-actions">
                <button type="button" className="button primary" onClick={() => chooseCategory('all')}>اكتشفي مجموعة ميار <ArrowLeft size={19} /></button>
                <button type="button" className="text-link" onClick={() => goHomeSection('story')}>لماذا ميار؟</button>
              </div>
              <div className="hero-notes">
                <span><Leaf size={16} /> أقطان مختارة بعناية</span>
                <span><Truck size={16} /> توصيل سريع</span>
                <span><PackageCheck size={16} /> تغليف هدايا جميل</span>
              </div>
            </div>

            <div className="hero-collage" aria-label="مختارات من مجموعة ميار">
              <div className="collage-illustration"><BotanicalMark /></div>
              {heroItems.length >= 3 ? (
                <>
                  <button type="button" className="hero-photo hero-photo-main" onClick={() => setSelected(heroItems[0])} aria-label={`عرض ${heroItems[0].name}`}>
                    <img src={heroItems[0].image} alt={heroItems[0].name} width="1000" height="1000" />
                  </button>
                  <button type="button" className="hero-photo hero-photo-side" onClick={() => setSelected(heroItems[1])} aria-label={`عرض ${heroItems[1].name}`}>
                    <img src={heroItems[1].image} alt={heroItems[1].name} width="1000" height="1000" />
                  </button>
                  <button type="button" className="hero-photo hero-photo-small" onClick={() => setSelected(heroItems[2])} aria-label={`عرض ${heroItems[2].name}`}>
                    <img src={heroItems[2].image} alt={heroItems[2].name} width="1000" height="1000" />
                  </button>
                  <div className="season-stamp"><Sparkles size={19} /><span>مجموعة<br /><strong>ميار</strong></span></div>
                  <button type="button" className="hero-product-tag" onClick={() => setSelected(heroItems[0])}><span>{heroItems[0].name}</span><b>{money(heroItems[0].price)} ج.م</b></button>
                </>
              ) : <div className="hero-catalog-state"><ShoppingBag size={32} /><p>جارٍ تحميل المنتجات من المتجر…</p></div>}
            </div>
          </section>

          <div className="fabric-marquee" aria-label="قيم ميار">
            <div className="marquee-track">
              {[0, 1].map((group) => <div className="marquee-group" key={group} aria-hidden={group === 1}><span>قطن يتنفس معهم</span><i>✦</i><span>تفاصيل صغيرة بعناية كبيرة</span><i>✦</i><span>لعوبة دون التخلي عن الأناقة</span><i>✦</i><span>من 0 إلى 8 سنوات</span><i>✦</i></div>)}
            </div>
          </div>

          <section className="category-section section-shell" aria-labelledby="categories-title">
            <div className="section-heading split-heading">
              <div><p className="small-label">لكل يومٍ طريقته</p><h2 id="categories-title">اختاري حسب <em>لحظتهم</em></h2></div>
              <p>من أول رمضانية بعيد ميلاده إلى مغامرة أول مدرسة — قطع تعيش معهم لا داخل خزانة الملابس.</p>
            </div>
            <div className="category-mosaic">
              <button type="button" className="category-tile category-tile-large" onClick={() => chooseCategory('girls')}>
                {girlsCover && <img src={girlsCover.image} alt={girlsCover.name} width="1000" height="1000" loading="lazy" />}
                <span className="tile-caption"><span><small>ألوان تفتح الفضول</small><strong>لبنات</strong></span><span className="circle-arrow"><ArrowLeft size={21} /></span></span>
              </button>
              <button type="button" className="category-tile category-tile-blue" onClick={() => chooseCategory('newborn')}>
                {newbornCover && <img src={newbornCover.image} alt={newbornCover.name} width="1000" height="1000" loading="lazy" />}
                <span className="tile-caption"><span><small>لبدايتهم الأولى</small><strong>حديثو الولادة</strong></span><span className="circle-arrow"><ArrowLeft size={20} /></span></span>
              </button>
              <button type="button" className="category-tile category-tile-olive" onClick={() => chooseCategory('boys')}>
                {boysCover && <img src={boysCover.image} alt={boysCover.name} width="1000" height="1000" loading="lazy" />}
                <span className="tile-caption"><span><small>مستعدة للمغامرة</small><strong>لأولاد</strong></span><span className="circle-arrow"><ArrowLeft size={20} /></span></span>
              </button>
            </div>
          </section>

          <section className="collection-section section-shell" id="collection" aria-labelledby="collection-title">
            <div className="collection-header">
              <div><p className="small-label">مجموعة الحديقة · مختارات الموسم</p><h2 id="collection-title">{filter === 'favorites' ? 'قائمة محبوبتك' : filter === 'sale' ? 'قطع بسعر ألطف' : 'قطع صُنعت لتُعاش'}</h2></div>
              <span className="result-count">{filtered.length} من أصل {products.length} قطع</span>
            </div>
            <div className="filter-bar">
              <div className="filter-tabs" role="group" aria-label="تصفية المنتجات">
                {categories.map((item) => <button type="button" key={item.id} className={filter === item.id ? 'active' : ''} onClick={() => setFilter(item.id)} aria-pressed={filter === item.id}>{item.label}</button>)}
                <button type="button" className={filter === 'sale' ? 'active' : ''} onClick={() => setFilter('sale')} aria-pressed={filter === 'sale'}>تخفيضات</button>
                {!!favorites.length && <button type="button" className={filter === 'favorites' ? 'active' : ''} onClick={() => setFilter('favorites')} aria-pressed={filter === 'favorites'}>المفضلة ({favorites.length})</button>}
              </div>
              <div className="filter-tools">
                <label className="inline-search"><Search size={17} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحثي في المجموعة" aria-label="ابحثي في المجموعة" />{query && <button type="button" onClick={() => setQuery('')} aria-label="مسح البحث"><X size={15} /></button>}</label>
                <label className="sort-select"><span className="sr-only">ترتيب المنتجات</span><select value={sort} onChange={(e) => setSort(e.target.value)}><option value="featured">المختارة أولًا</option><option value="price-asc">السعر: الأقل أولًا</option><option value="price-desc">السعر: الأعلى أولًا</option></select></label>
              </div>
            </div>

            {catalogQuery.isLoading ? (
              <div className="empty-state"><ShoppingBag size={36} /><h3>جارٍ تحميل المنتجات…</h3><p>نقرأ القطع والأسعار والمخزون من قاعدة البيانات.</p></div>
            ) : catalogQuery.isError ? (
              <div className="empty-state"><ShoppingBag size={36} /><h3>تعذّر تحميل المنتجات</h3><p>تحققي من الاتصال ثم أعيدي المحاولة.</p><button type="button" className="button secondary" onClick={() => catalogQuery.refetch()}>إعادة المحاولة</button></div>
            ) : filtered.length ? (
              <div className="product-grid">
                {filtered.map((product) => <ProductCard key={product.id} product={product} favorite={favorites.includes(product.id)} onFavorite={() => toggleFavorite(product.id)} onOpen={() => setSelected(product)} />)}
              </div>
            ) : (
              <div className="empty-state"><Search size={36} /><h3>لم نجد قطعة بهذا الوصف</h3><p>جرّبي كلمة أخرى أو عودي لعرض المجموعة كاملة.</p><button type="button" className="button secondary" onClick={() => { setQuery(''); setFilter('all') }}>عرض كل القطع</button></div>
            )}
          </section>

          <section className="editorial-banner section-shell" aria-label="قصة المجموعة">
            <div className="editorial-photo">{editorialCover && <img src={editorialCover.image} alt={editorialCover.name} width="1000" height="1000" loading="lazy" />}<span className="vertical-caption">MAYAR · GARDEN DAYS</span></div>
            <div className="editorial-copy">
              <BotanicalMark className="editorial-flower" />
              <p className="small-label">فكرة خبأناها بين الغرز</p>
              <h2>نصمّمها لأول لبسة…<br /><em>ونختارها لتبقى ذكرى.</em></h2>
              <p>بدأت «ميار» من سؤال أمّهات: لماذا نضطر أن نختار بين الملابس العملية والملابس الجميلة؟ لذلك نصنع قطعًا لينة بما يكفي للنوم، وأنيقة بما يكفي لصورة العيد — وبعناية تكفي ليستقبلها طفل آخر.</p>
              <button type="button" className="button light" onClick={() => goHomeSection('story')}>اعرفي مبادئ ميار <ArrowLeft size={18} /></button>
            </div>
          </section>

          <section className="values-section section-shell" id="story" aria-labelledby="story-title">
            <div className="values-intro"><p className="small-label">حكايتنا</p><h2 id="story-title">ميار، كما لو أنّها كلمة تقال لشيء جميل</h2><p>نؤمن أن ملابس الطفل أقرب إلى الذكريات منها إلى الموضة. لذلك نختار ألوانًا هادئة تصاحبها لمسة مرح، وخامات تُلامسها يدك فتعرف الفرق.</p></div>
            <div className="values-list">
              <div className="value-row"><Sprout size={28} strokeWidth={1.4} /><div><h3>قطن قريب من البشرة</h3><p>نختار القطن والكتان والموسلين لنعومتهم وقدرتهم على التنفس خلال يومهم الطويل.</p></div></div>
              <div className="value-row"><Wind size={28} strokeWidth={1.4} /><div><h3>حركة قبل الشكل</h3><p>أكتاف سهلة، خصر مريح، وفتحات مدروسة لحياتهم الحقيقية لا لصورة ثابتة.</p></div></div>
              <div className="value-row"><Leaf size={28} strokeWidth={1.4} /><div><h3>أقل، لكن أجمل</h3><p>مجموعات صغيرة متناسقة يمكن تنسيقها معًا، وتغليف يقلّل الفائض دون التخلي عن لحظة فتح الهدية.</p></div></div>
            </div>
          </section>

          <section className="faq-section section-shell" aria-labelledby="faq-title">
            <div><p className="small-label">أسئلة تتكرر على بال الأمهات</p><h2 id="faq-title">قبل أن تختاري</h2><button type="button" className="button secondary" onClick={() => setSizeOpen(true)}><Ruler size={18} /> افتحي دليل المقاسات</button></div>
            <div className="faq-list">
              <details><summary>كيف أعرف المقاس المناسب لطفلي؟ <ChevronDown size={20} /></summary><p>استخدمي الطول والوزن في دليل المقاسات إلى جانب عمره. وإذا كان بين مقاسين، اختاري الأكبر لراحة أكبر وعمر استخدام أطول.</p></details>
              <details><summary>هل الألوان والنقوش تتأثر بعد الغسيل؟ <ChevronDown size={20} /></summary><p>اخترنا ألوانًا تُغسل ببرودة وتحافظ على هدوئها. اتبعي ملصق العناية، واغسلي القطع المطبوعة مقلوبة لإطالة عمر النسيج.</p></details>
              <details><summary>هل يمكن تغليف الطلب كهدية؟ <ChevronDown size={20} /></summary><p>نعم. تتوفر خدمة التغليف ويمكنك كتابة تعليمات بطاقة الإهداء في خانة الملاحظات أثناء إتمام الطلب.</p></details>
              <details><summary>ماذا لو احتجت تغيير المقاس؟ <ChevronDown size={20} /></summary><p>يمكنك طلب الاستبدال خلال 14 يومًا من الاستلام ما دامت القطعة بحالتها الأصلية وملصقاتها.</p></details>
            </div>
          </section>
        </main>
      )}

      {!checkout && (
        <footer className="site-footer">
          <div className="footer-newsletter">
            <div><p className="small-label">رسائل خفيفة، مثل الأصدقاء</p><h2>خطاب صغير من ميار</h2><p>مختارات جديدة، أفكار لإهداء جميل، وأحيانًا خصم خاص قبل الجميع.</p></div>
            {newsletterDone ? <div className="newsletter-success" role="status"><Check size={20} /><span>تم اشتراكك في قائمة ميار البريدية!</span></div> : (
              <form className="newsletter-form" onSubmit={submitNewsletter}>
                <label className="sr-only" htmlFor="newsletter-email">البريد الإلكتروني</label><input id="newsletter-email" type="email" dir="ltr" placeholder="name@email.com" value={newsletter} onChange={(e) => setNewsletter(e.target.value)} />
                <button type="submit" disabled={subscribe.isPending} aria-label="الاشتراك في رسائل ميار"><ArrowLeft size={22} /></button>
              </form>
            )}
          </div>
          <div className="footer-main">
            <div className="footer-brand"><span className="brand-ar">ميار</span><p>ملابس أطفال بروح الحديقة، وتفاصيل تحبّها الأمهات.</p></div>
            <div className="footer-links"><h3>المتجر</h3><button type="button" onClick={() => chooseCategory('newborn')}>حديثو الولادة</button><button type="button" onClick={() => chooseCategory('girls')}>لبنات</button><button type="button" onClick={() => chooseCategory('boys')}>لأولاد</button><button type="button" onClick={() => chooseCategory('sale')}>التخفيضات</button></div>
            <div className="footer-links"><h3>نحن هنا</h3><a href="/track">تتبّع طلبك</a><button type="button" onClick={() => setSizeOpen(true)}>دليل المقاسات</button><button type="button" onClick={() => setPolicy('shipping')}>الشحن والتوصيل</button><button type="button" onClick={() => setPolicy('returns')}>الاستبدال والإرجاع</button><button type="button" onClick={() => setContactOpen(true)}>تواصلي معنا</button><a href="/admin">إدارة المتجر</a></div>
            <div className="footer-links"><h3>ميار</h3><button type="button" onClick={() => goHomeSection('story')}>حكايتنا</button><button type="button" onClick={() => setPolicy('privacy')}>الخصوصية</button><button type="button" onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); setToast('الأسعار معروضة بالجنيه المصري') }}>العملة: ج.م</button></div>
          </div>
          <div className="footer-bottom"><p>© {new Date().getFullYear()} ميار · جميع الحقوق محفوظة</p><button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>إلى الأعلى <ArrowUp size={16} /></button></div>
        </footer>
      )}

      {selected && (
        <DialogShell label={selected.name} onClose={() => setSelected(null)}>
          <div className="modal-topbar"><span>تفاصيل القطعة</span><button type="button" className="close-button" onClick={() => setSelected(null)} aria-label="إغلاق التفاصيل"><X size={21} /></button></div>
          <ProductDetails key={selected.id} product={selected} favorite={favorites.includes(selected.id)} onFavorite={() => toggleFavorite(selected.id)} onAdd={(size, color, qty) => addToCart(selected, size, color, qty)} onSizeGuide={() => { setSelected(null); setSizeOpen(true) }} />
        </DialogShell>
      )}

      {cartOpen && (
        <DialogShell label="سلة التسوق" drawer onClose={() => setCartOpen(false)}>
          <div className="drawer-header"><div><h2>سلة ميار <span>({cartCount})</span></h2><p>قطع صغيرة اخترتها بحب</p></div><button type="button" className="close-button" onClick={() => setCartOpen(false)} aria-label="إغلاق السلة"><X size={22} /></button></div>
          {!cart.length ? (
            <div className="empty-state drawer-empty"><ShoppingBag size={40} /><h3>سلتك خفيفة الآن</h3><p>أضيفي ما يعجبك وسنحفظه لك هنا.</p><button type="button" className="button primary" onClick={() => { setCartOpen(false); chooseCategory('all') }}>تصفّح المجموعة</button></div>
          ) : (
            <>
              <div className="free-shipping-note"><Truck size={18} />{subtotal >= FREE_SHIPPING_MINIMUM ? <span>حصلتِ على <strong>الشحن المجاني!</strong></span> : <span>أضيفي <strong>{money(FREE_SHIPPING_MINIMUM - subtotal)} ج.م</strong> لتحصلي على شحن مجاني</span>}</div>
              <div className="cart-items">
                {visibleCart.map((item) => {
                  const product = products.find((p) => p.id === item.productId)!
                  return (
                    <div className="cart-item" key={item.key}>
                      <button type="button" className="cart-item-image" onClick={() => { setCartOpen(false); setSelected(product) }} aria-label={`عرض ${product.name}`}><img src={product.image} alt="" width="120" height="120" /></button>
                      <div className="cart-item-body"><div className="cart-item-head"><button type="button" onClick={() => { setCartOpen(false); setSelected(product) }}>{product.name}</button><button type="button" className="remove-item" onClick={() => setCart((items) => items.filter((i) => i.key !== item.key))} aria-label={`حذف ${product.name}`}><Trash2 size={16} /></button></div><p>{item.size} · {item.color}</p><div className="cart-item-bottom"><div className="quantity-control small"><button type="button" onClick={() => updateQuantity(item.key, 1)} aria-label="زيادة الكمية"><Plus size={14} /></button><span>{item.quantity}</span><button type="button" onClick={() => updateQuantity(item.key, -1)} aria-label="إنقاص الكمية"><Minus size={14} /></button></div><strong>{money(product.price * item.quantity)} ج.م</strong></div></div>
                    </div>
                  )
                })}
              </div>
              <div className="cart-footer">
                <div className="coupon-form"><label className="sr-only" htmlFor="coupon">رمز الخصم</label><input id="coupon" dir="ltr" placeholder="رمز الخصم" value={couponInput} onChange={(e) => setCouponInput(e.target.value)} /><button type="button" onClick={applyCoupon}>{couponApplied ? 'تم التفعيل' : 'تطبيق'}</button></div>
                <p className="coupon-hint">كود الترحيب: <button type="button" onClick={() => { setCouponInput('MIYAR10'); setCouponError('') }}>MIYAR10</button></p>
                {couponError && <p className="field-error" role="alert">{couponError}</p>}
                <div className="totals compact-totals"><div><span>المجموع الفرعي</span><strong>{money(subtotal)} ج.م</strong></div>{discount > 0 && <div className="discount-line"><span>الخصم</span><strong>− {money(discount)} ج.م</strong></div>}<div><span>الشحن</span><strong>{subtotal >= FREE_SHIPPING_MINIMUM ? 'مجاني' : `${money(SHIPPING_FEE)} ج.م`}</strong></div></div>
                <button type="button" className="button primary full" onClick={startCheckout}>إتمام الطلب · {money(subtotal - discount + (subtotal >= FREE_SHIPPING_MINIMUM ? 0 : SHIPPING_FEE))} ج.م <ArrowLeft size={18} /></button>
                <p className="local-note">الدفع عند الاستلام · لا يتم خصم أي مبلغ الآن</p>
              </div>
            </>
          )}
        </DialogShell>
      )}

      {searchOpen && (
        <DialogShell label="البحث في متجر ميار" onClose={() => setSearchOpen(false)}>
          <div className="search-modal-content">
            <div className="search-modal-input"><Search size={23} /><input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحثي عن فستان، قطن، طقم…" aria-label="كلمة البحث" /><button type="button" className="close-button" onClick={() => setSearchOpen(false)} aria-label="إغلاق البحث"><X size={21} /></button></div>
            <p className="small-label">{query ? `نتائج البحث عن «${query}»` : 'الأكثر بحثًا الآن'}</p>
            {!query ? <div className="popular-searches">{['فستان', 'طقم', 'قطن', 'حديثو الولادة', 'هدية'].map((word) => <button type="button" key={word} onClick={() => setQuery(word)}>{word}</button>)}</div> : null}
            <div className="search-results">
              {(query ? products.filter((p) => `${p.name} ${p.subtitle} ${p.description}`.includes(query)) : products.slice(0, 4)).slice(0, 5).map((product) => (
                <button type="button" key={product.id} className="search-result" onClick={() => { setSearchOpen(false); setSelected(product) }}><img src={product.image} alt="" width="72" height="72" /><span><strong>{product.name}</strong><small>{product.subtitle}</small></span><b>{money(product.price)} ج.م</b></button>
              ))}
              {query && !products.some((p) => `${p.name} ${p.subtitle} ${p.description}`.includes(query)) && <p className="no-results">لا توجد نتائج مطابقة. جرّبي كلمة أقصر أو أقل.</p>}
            </div>
          </div>
        </DialogShell>
      )}

      {menuOpen && (
        <DialogShell label="قائمة المتجر" drawer onClose={() => setMenuOpen(false)}>
          <div className="mobile-menu-head"><span className="brand-ar">ميار</span><button type="button" className="close-button" onClick={() => setMenuOpen(false)} aria-label="إغلاق القائمة"><X size={23} /></button></div>
          <nav className="mobile-nav" aria-label="قائمة الجوال">{navItems}</nav>
          <div className="mobile-menu-extras"><button type="button" onClick={() => { setMenuOpen(false); setSizeOpen(true) }}><Ruler size={18} /> دليل المقاسات</button><button type="button" onClick={() => { setMenuOpen(false); setContactOpen(true) }}>تواصلي معنا <ArrowLeft size={17} /></button></div>
          {products[0] && <img className="menu-photo" src={products[0].image} alt={products[0].name} width="500" height="500" />}
        </DialogShell>
      )}

      {sizeOpen && (
        <DialogShell label="دليل المقاسات" onClose={() => setSizeOpen(false)}>
          <div className="modal-topbar"><span>مساعدة في الاختيار</span><button type="button" className="close-button" onClick={() => setSizeOpen(false)} aria-label="إغلاق دليل المقاسات"><X size={21} /></button></div>
          <div className="modal-padded"><SizeGuideContent /></div>
        </DialogShell>
      )}

      {contactOpen && (
        <DialogShell label="تواصلي مع ميار" onClose={() => setContactOpen(false)}>
          <div className="modal-topbar"><span>خدمة ميار</span><button type="button" className="close-button" onClick={() => setContactOpen(false)} aria-label="إغلاق نافذة التواصل"><X size={21} /></button></div>
          <div className="modal-padded"><ContactForm onDone={() => setContactOpen(false)} /></div>
        </DialogShell>
      )}

      {policy && (
        <DialogShell label={policyContent[policy].title} onClose={() => setPolicy(null)}>
          <div className="modal-topbar"><span>معلومات ميار</span><button type="button" className="close-button" onClick={() => setPolicy(null)} aria-label="إغلاق"><X size={21} /></button></div>
          <div className="modal-padded prose-content"><p className="small-label">ميار في خدمتك</p><h2>{policyContent[policy].title}</h2>{policyContent[policy].paragraphs.map((text) => <p key={text}>{text}</p>)}</div>
        </DialogShell>
      )}

      {toast && <div className="toast" role="status" aria-live="polite"><Check size={17} /> {toast}</div>}
    </div>
  )
}


export default function App() {
  return (
    <Routes>
      <Route path="/" element={<StoreApp />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="/track" element={<TrackOrder />} />
      <Route path="/login" element={<Login />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
