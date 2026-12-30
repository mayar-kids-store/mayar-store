import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Camera, Check, Download, ImagePlus, LogOut, Package, Pencil, Plus, RefreshCw, Search, Trash2, Users, X } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { trpc } from '@/providers/trpc'
import { money, type Product } from '../data'
import { orderStatusLabels, orderStatuses, type AdminOrder, type OrderStatus, type ProductPayload } from '@contracts/shop'
import './admin.css'

function safeCell(value: string | number) {
  const text = String(value)
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safe.replace(/"/g, '""')}"`
}

function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = '\uFEFF' + rows.map((row) => row.map(safeCell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('الملف المختار ليس صورة.')
  if (file.size > 30 * 1024 * 1024) throw new Error('حجم الصورة كبير جدًا. الحد الأقصى للصورة قبل الضغط 30 ميجابايت.')
  const sourceUrl = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('تعذّر قراءة الصورة على هذا الهاتف. جرّبي صورة JPG أو PNG.'))
      img.src = sourceUrl
    })
    const maxSide = 1600
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight))
    const width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = Math.max(1, Math.round(image.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('تعذّر تجهيز الصورة.')
    ctx.fillStyle = '#f4f2ed'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(image, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
    if (!blob) throw new Error('تعذّر ضغط الصورة. حاولي بصورة أخرى.')
    return blob
  } finally {
    URL.revokeObjectURL(sourceUrl)
  }
}

async function uploadProductImage(blob: Blob) {
  const formData = new FormData()
  formData.append('file', blob, `product-${Date.now()}.jpg`)
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 90_000)
  try {
    const response = await fetch('/api/admin/upload-image', { method: 'POST', body: formData, credentials: 'include', signal: controller.signal })
    const data = await response.json().catch(() => ({})) as { key?: string; error?: string }
    if (!response.ok || !data.key) throw new Error(data.error || 'تعذّر رفع الصورة. حاولي مجددًا.')
    return data.key
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw new Error('استغرق رفع الصورة وقتًا أطول من المتوقع. تأكدي من اتصال الإنترنت وحاولي مجددًا.')
    throw error
  } finally {
    window.clearTimeout(timer)
  }
}

interface ColorDraft { name: string; value: string }
interface FormDraft {
  name: string; subtitle: string; category: 'newborn' | 'girls' | 'boys'
  price: string; oldPrice: string; badge: string; stock: string
  active: boolean; featured: boolean; sizesText: string
  colors: ColorDraft[]; fabric: string; care: string; description: string
}

function makeDraft(product: Product | null): FormDraft {
  return {
    name: product?.name ?? '',
    subtitle: product?.subtitle ?? '',
    category: product?.category ?? 'girls',
    price: product ? String(product.price) : '',
    oldPrice: product?.oldPrice ? String(product.oldPrice) : '',
    badge: product?.badge ?? '',
    stock: product ? String(product.stock) : '10',
    active: product?.active ?? true,
    featured: product?.featured ?? false,
    sizesText: product?.sizes.join('\n') ?? '2-3 سنوات\n3-4 سنوات\n4-5 سنوات',
    colors: product ? product.colors.map((c) => ({ ...c })) : [{ name: 'أخضر زيتوني', value: '#9BA98F' }],
    fabric: product?.fabric ?? 'قطن طبيعي ناعم وآمن على بشرة الأطفال',
    care: product?.care ?? 'يُغسل بماء بارد ويجفف طبيعيًا بعيدًا عن الشمس المباشرة.',
    description: product?.description ?? '',
  }
}

function ProductEditor({ product, onSave, onClose }: { product: Product | null; onSave: (payload: ProductPayload) => Promise<void>; onClose: () => void }) {
  const [draft, setDraft] = useState(() => makeDraft(product))
  const [imageBlob, setImageBlob] = useState<Blob | null>(null)
  const [previewUrl, setPreviewUrl] = useState(product?.image ?? '')
  const [preparing, setPreparing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const objectUrlRef = useRef<string | null>(null)

  useEffect(() => () => { if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current) }, [])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !saving) onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  const pickImage = async (file?: File) => {
    if (!file) return
    setError('')
    setPreparing(true)
    try {
      const blob = await compressImage(file)
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
      const url = URL.createObjectURL(blob)
      objectUrlRef.current = url
      setImageBlob(blob)
      setPreviewUrl(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تجهيز الصورة.')
    } finally {
      setPreparing(false)
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    const price = Number(draft.price)
    const oldPrice = draft.oldPrice.trim() ? Number(draft.oldPrice) : null
    const stock = Number(draft.stock)
    const sizes = draft.sizesText.split(/[\n,،]+/).map((s) => s.trim()).filter(Boolean)
    if (draft.name.trim().length < 2 || draft.subtitle.trim().length < 2) { setError('اكتبي اسم المنتج ووصفًا قصيرًا واضحًا.'); return }
    if (!Number.isInteger(price) || price < 1 || !Number.isInteger(stock) || stock < 0) { setError('أدخلي سعرًا صحيحًا بالجنيه المصري، ومخزونًا صحيحًا لا يقل عن صفر.'); return }
    if (oldPrice !== null && (!Number.isInteger(oldPrice) || oldPrice <= price)) { setError('السعر قبل الخصم يجب أن يكون أكبر من سعر البيع، أو اتركي خانته فارغة.'); return }
    if (!sizes.length) { setError('أضيفي مقاسًا واحدًا على الأقل، كل مقاس في سطر.'); return }
    if (!draft.colors.length || draft.colors.some((c) => !c.name.trim())) { setError('أضيفي اسمًا لكل لون واحذفي الصفوف الفارغة.'); return }
    if (!draft.description.trim() || draft.description.trim().length < 2) { setError('اكتبي وصف المنتج.'); return }
    if (!product?.imageKey && !imageBlob) { setError('أضيفي صورة للمنتج بالكاميرا أو من المعرض.'); return }

    setSaving(true)
    try {
      const imageKey = imageBlob ? await uploadProductImage(imageBlob) : product!.imageKey
      await onSave({
        name: draft.name, subtitle: draft.subtitle, category: draft.category,
        price, oldPrice, badge: draft.badge.trim() || null, stock,
        active: draft.active, featured: draft.featured, sizes,
        colors: draft.colors.map((c) => ({ name: c.name.trim(), value: c.value })),
        fabric: draft.fabric, care: draft.care, description: draft.description, imageKey,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حفظ المنتج. حاولي مجددًا.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="editor-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) onClose() }}>
      <div className="product-editor" role="dialog" aria-modal="true" aria-label={product ? 'تعديل منتج' : 'إضافة منتج جديد'}>
        <div className="editor-header"><div><p className="small-label">المنتجات · قاعدة البيانات</p><h2>{product ? 'تعديل المنتج' : 'إضافة منتج جديد'}</h2></div><button type="button" className="close-button" disabled={saving} onClick={onClose} aria-label="إغلاق نموذج المنتج"><X size={21} /></button></div>
        <form className="product-form" onSubmit={submit} noValidate>
          {error && <div className="form-error" role="alert">{error}</div>}

          <div className="image-uploader">
            <div className="upload-preview">{previewUrl ? <img src={previewUrl} alt="معاينة صورة المنتج" /> : <div><ImagePlus size={34} /><span>صورة المنتج</span></div>}</div>
            <div className="upload-actions">
              <strong>صورة المنتج</strong>
              <p>تُرفع إلى التخزين السحابي عند حفظ المنتج.</p>
              <div className="upload-buttons">
                <button type="button" className="admin-button secondary" disabled={preparing || saving} onClick={() => cameraRef.current?.click()}><Camera size={19} /> الكاميرا</button>
                <button type="button" className="admin-button secondary" disabled={preparing || saving} onClick={() => galleryRef.current?.click()}><ImagePlus size={19} /> المعرض</button>
              </div>
              <small>{preparing ? 'جارٍ تجهيز الصورة…' : imageBlob ? 'تم تجهيز صورة جديدة للرفع' : product ? 'لن تتغير الصورة ما لم تختاري أخرى' : 'JPG / PNG / WebP — تُحوّل تلقائيًا إلى JPG'}</small>
              <input ref={cameraRef} className="hidden-file-input" type="file" accept="image/*" capture="environment" onChange={(e) => { void pickImage(e.target.files?.[0]); e.currentTarget.value = '' }} />
              <input ref={galleryRef} className="hidden-file-input" type="file" accept="image/*" onChange={(e) => { void pickImage(e.target.files?.[0]); e.currentTarget.value = '' }} />
            </div>
          </div>

          <div className="product-form-grid">
            <label className="full-field">اسم المنتج<input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="مثال: فستان زهور الحديقة" /></label>
            <label className="full-field">وصف قصير يظهر تحت الاسم<input value={draft.subtitle} onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })} placeholder="مثال: قطن مطرز بأكمام قصيرة" /></label>
            <label>القسم<select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as FormDraft['category'] })}><option value="newborn">حديثو الولادة</option><option value="girls">لبنات</option><option value="boys">لأولاد</option></select></label>
            <label>شارة صغيرة (اختياري)<input value={draft.badge} onChange={(e) => setDraft({ ...draft, badge: e.target.value })} placeholder="جديد / الأكثر مبيعًا" /></label>
            <label>سعر البيع (جنيه مصري)<input type="number" min="1" step="1" inputMode="numeric" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} /></label>
            <label>السعر قبل الخصم (اختياري)<input type="number" min="1" step="1" inputMode="numeric" value={draft.oldPrice} onChange={(e) => setDraft({ ...draft, oldPrice: e.target.value })} placeholder="فارغ = بدون خصم" /></label>
            <label>المخزون المتاح<input type="number" min="0" step="1" inputMode="numeric" value={draft.stock} onChange={(e) => setDraft({ ...draft, stock: e.target.value })} /><small className="field-hint">المخزون = صفر يعني «نفد المخزون» للزوار.</small></label>
            <div className="availability-fields">
              <label className="checkbox-field"><input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} /><span>يظهر في المتجر</span></label>
              <label className="checkbox-field"><input type="checkbox" checked={draft.featured} onChange={(e) => setDraft({ ...draft, featured: e.target.checked })} /><span>منتج مميز في الواجهة</span></label>
            </div>
            <label className="full-field">المقاسات — مقاس واحد في كل سطر<textarea rows={4} value={draft.sizesText} onChange={(e) => setDraft({ ...draft, sizesText: e.target.value })} placeholder={'0-3 أشهر\n3-6 أشهر\n6-12 شهرًا'} /></label>
          </div>

          <div className="colors-editor">
            <div className="editor-section-title"><strong>الألوان</strong><button type="button" className="admin-button secondary small" onClick={() => setDraft({ ...draft, colors: [...draft.colors, { name: '', value: '#9BA98F' }] })}><Plus size={16} /> لون</button></div>
            {draft.colors.map((color, index) => (
              <div className="color-edit-row" key={index}>
                <input type="color" value={color.value} onChange={(e) => setDraft({ ...draft, colors: draft.colors.map((c, i) => i === index ? { ...c, value: e.target.value } : c) })} aria-label={`لون الخيار ${index + 1}`} />
                <input value={color.name} placeholder="اسم اللون" onChange={(e) => setDraft({ ...draft, colors: draft.colors.map((c, i) => i === index ? { ...c, name: e.target.value } : c) })} />
                <button type="button" className="remove-color" onClick={() => setDraft({ ...draft, colors: draft.colors.filter((_, i) => i !== index) })} aria-label={`حذف اللون ${index + 1}`}><Trash2 size={18} /></button>
              </div>
            ))}
          </div>

          <div className="product-form-grid">
            <label className="full-field">وصف المنتج<textarea rows={4} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
            <label>الخامة<textarea rows={3} value={draft.fabric} onChange={(e) => setDraft({ ...draft, fabric: e.target.value })} /></label>
            <label>تعليمات العناية<textarea rows={3} value={draft.care} onChange={(e) => setDraft({ ...draft, care: e.target.value })} /></label>
          </div>

          <div className="editor-actions"><button type="submit" className="admin-button" disabled={saving || preparing}>{saving ? (imageBlob ? 'جارٍ رفع الصورة وحفظ المنتج…' : 'جارٍ حفظ التغييرات…') : (product ? 'حفظ التعديلات' : 'حفظ ونشر المنتج')}</button><button type="button" className="admin-button secondary" disabled={saving} onClick={onClose}>إلغاء</button></div>
        </form>
      </div>
    </div>
  )
}

export default function Admin() {
  const { user, isLoading, logout } = useAuth()
  const isAdmin = !!user && user.role === 'admin'
  const utils = trpc.useUtils()
  const [tab, setTab] = useState<'products' | 'orders' | 'messages' | 'subscribers'>('products')
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all')
  const [productFilter, setProductFilter] = useState<'all' | 'available' | 'unavailable' | 'hidden'>('all')
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null)

  const ordersQuery = trpc.shop.adminOrders.useQuery(undefined, { enabled: isAdmin })
  const catalogQuery = trpc.shop.adminCatalog.useQuery(undefined, { enabled: isAdmin })
  const messagesQuery = trpc.shop.adminMessages.useQuery(undefined, { enabled: isAdmin })
  const subscribersQuery = trpc.shop.adminSubscribers.useQuery(undefined, { enabled: isAdmin })

  const createProduct = trpc.shop.createProduct.useMutation()
  const updateProduct = trpc.shop.updateProduct.useMutation()
  const deleteProduct = trpc.shop.deleteProduct.useMutation()
  const updateOrder = trpc.shop.updateOrder.useMutation({
    onSuccess: async () => { await utils.shop.adminOrders.invalidate(); setNotice('تم حفظ تحديث الطلب.') },
    onError: (error) => setNotice(error.message),
  })
  const markRead = trpc.shop.markMessageRead.useMutation({ onSuccess: () => { void utils.shop.adminMessages.invalidate(); setNotice('تم تعليم الرسالة كمقروءة.') } })

  const refreshAll = () => {
    void utils.shop.adminOrders.invalidate(); void utils.shop.adminCatalog.invalidate()
    void utils.shop.adminMessages.invalidate(); void utils.shop.adminSubscribers.invalidate()
    void utils.shop.catalog.invalidate()
  }

  const filteredOrders = useMemo(() => (ordersQuery.data ?? []).filter((order) => {
    const statusMatch = statusFilter === 'all' || order.status === statusFilter
    const needle = search.trim().toLowerCase()
    return statusMatch && (!needle || `${order.orderNumber} ${order.customerName} ${order.phone}`.toLowerCase().includes(needle))
  }), [ordersQuery.data, statusFilter, search])

  const filteredProducts = useMemo(() => (catalogQuery.data ?? []).filter((product) => {
    const matchState = productFilter === 'all' || (productFilter === 'available' ? product.stock > 0 && product.active : productFilter === 'unavailable' ? product.stock === 0 && product.active : !product.active)
    const needle = search.trim().toLowerCase()
    return matchState && (!needle || `${product.name} ${product.subtitle}`.toLowerCase().includes(needle))
  }), [catalogQuery.data, productFilter, search])

  if (isLoading) return <div dir="rtl" className="admin-state">جارٍ التحقق من الجلسة…</div>
  if (!user) return (
    <div dir="rtl" className="admin-gate">
      <span className="brand-ar">ميار</span><h1>لوحة إدارة المتجر</h1>
      <p>سجّلي الدخول بحساب ميار لإدارة المنتجات والطلبات. صلاحية الإدارة تُمنح تلقائيًا لحساب المالك.</p>
      <button type="button" className="admin-button" onClick={() => { sessionStorage.setItem('mayar-after-login', '/admin'); window.location.href = '/login' }}>تسجيل الدخول بحساب Kimi</button>
      <Link to="/">العودة إلى المتجر</Link>
    </div>
  )
  if (!isAdmin) return (
    <div dir="rtl" className="admin-gate"><h1>لا تملكين صلاحية الإدارة</h1><p>هذا الحساب غير مرتبط بحساب مالك المتجر.</p><button type="button" className="admin-button" onClick={logout}>تسجيل الخروج</button><Link to="/">العودة للمتجر</Link></div>
  )

  const orders = ordersQuery.data ?? []
  const products = catalogQuery.data ?? []
  const activeOrders = orders.filter((o) => !['cancelled', 'delivered'].includes(o.status)).length
  const newMessages = (messagesQuery.data ?? []).filter((m) => m.status === 'new').length

  const saveProduct = async (payload: ProductPayload) => {
    if (editingProduct) await updateProduct.mutateAsync({ id: editingProduct.id, product: payload })
    else await createProduct.mutateAsync(payload)
    await Promise.all([utils.shop.adminCatalog.invalidate(), utils.shop.catalog.invalidate()])
    setEditorOpen(false)
    setNotice(editingProduct ? 'حُفظت التعديلات وتظهر الآن لجميع الزوار.' : 'أُضيف المنتج ونُشر فورًا في المتجر.')
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteProduct.mutateAsync({ id: deleteTarget.id })
      await Promise.all([utils.shop.adminCatalog.invalidate(), utils.shop.catalog.invalidate()])
      setNotice(`حُذف «${deleteTarget.name}» من المتجر فورًا. بقيت طلباته السابقة محفوظة.`)
      setDeleteTarget(null)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'تعذّر حذف المنتج.')
      setDeleteTarget(null)
    }
  }

  return (
    <div dir="rtl" className="admin-shell">
      <header className="admin-header">
        <div className="admin-brand"><span className="brand-ar">ميار</span><div><h1>إدارة متجر ميار</h1><p>المنتجات من قاعدة البيانات · الصور في التخزين السحابي · الأسعار بالجنيه المصري</p></div></div>
        <div className="admin-header-actions"><Link to="/" className="admin-button secondary">مشاهدة المتجر</Link><button type="button" className="admin-button secondary" onClick={logout}><LogOut size={17} /> خروج</button></div>
      </header>

      <main className="admin-main">
        <div className="admin-metrics">
          <div><Package size={22} /><span>المنتجات المعروضة<strong>{products.filter((p) => p.active).length}</strong></span></div>
          <div><Package size={22} /><span>منتجات نفد مخزونها<strong>{products.filter((p) => p.stock === 0 && p.active).length}</strong></span></div>
          <div><Check size={22} /><span>طلبات قيد العمل<strong>{activeOrders}</strong></span></div>
          <div><Users size={22} /><span>رسائل غير مقروءة<strong>{newMessages}</strong></span></div>
        </div>

        <div className="admin-toolbar">
          <nav className="admin-tabs" aria-label="أقسام لوحة الإدارة">
            <button type="button" className={tab === 'products' ? 'active' : ''} onClick={() => { setTab('products'); setSearch('') }}>المنتجات ({products.length})</button>
            <button type="button" className={tab === 'orders' ? 'active' : ''} onClick={() => { setTab('orders'); setSearch('') }}>الطلبات ({orders.length})</button>
            <button type="button" className={tab === 'messages' ? 'active' : ''} onClick={() => setTab('messages')}>الرسائل ({messagesQuery.data?.length ?? 0})</button>
            <button type="button" className={tab === 'subscribers' ? 'active' : ''} onClick={() => setTab('subscribers')}>المشتركون ({subscribersQuery.data?.length ?? 0})</button>
          </nav>
          <div className="admin-toolbar-actions"><button type="button" className="admin-button secondary small" onClick={refreshAll}><RefreshCw size={16} /> تحديث</button></div>
        </div>

        {notice && <div className="admin-notice" role="status">{notice}<button type="button" onClick={() => setNotice('')} aria-label="إغلاق التنبيه">×</button></div>}

        {tab === 'products' && (
          <section aria-label="إدارة المنتجات">
            <div className="products-admin-head">
              <div><h2>المنتجات في المتجر</h2><p>أي حفظ يظهر للزوار المفتوح لديهم المتجر خلال لحظات، ويُحفظ دائمًا في قاعدة البيانات.</p></div>
              <button type="button" className="admin-button add-product-button" onClick={() => { setEditingProduct(null); setEditorOpen(true) }}><Plus size={20} /> إضافة منتج جديد</button>
            </div>
            <div className="admin-filters product-filters">
              <label className="admin-search"><Search size={18} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحثي باسم المنتج" /></label>
              <select value={productFilter} onChange={(e) => setProductFilter(e.target.value as typeof productFilter)} aria-label="تصفية توفر المنتجات"><option value="all">كل المنتجات</option><option value="available">المتوفرة والظاهرة</option><option value="unavailable">نفد مخزونها</option><option value="hidden">المخفية من المتجر</option></select>
            </div>
            {catalogQuery.isLoading ? <div className="admin-state">جارٍ قراءة المنتجات من قاعدة البيانات…</div> : !filteredProducts.length ? <div className="admin-empty">لا توجد منتجات مطابقة. يمكنك إضافة منتج جديد بالزر أعلاه.</div> : (
              <div className="managed-products">
                {filteredProducts.map((product) => (
                  <article className="managed-product" key={product.id}>
                    <div className="managed-image"><img src={product.image} alt={product.name} width="400" height="400" loading="lazy" /><span className={`stock-pill ${product.stock === 0 ? 'out' : ''}`}>{!product.active ? 'مخفي' : product.stock > 0 ? `متوفر · ${product.stock}` : 'نفد المخزون'}</span></div>
                    <div className="managed-body"><h3>{product.name}</h3><p>{product.subtitle}</p><strong className="managed-price">{money(product.price)} ج.م {product.oldPrice && <del>{money(product.oldPrice)}</del>}</strong>
                      <div className="managed-colors">{product.colors.slice(0, 6).map((color) => <span key={color.name} title={color.name} style={{ backgroundColor: color.value }} />)}<small>{product.sizes.length} مقاسات</small></div>
                      <div className="managed-actions"><button type="button" className="admin-button small" onClick={() => { setEditingProduct(product); setEditorOpen(true) }}><Pencil size={15} /> تعديل</button><button type="button" className="admin-button secondary small delete-product-btn" onClick={() => setDeleteTarget(product)}><Trash2 size={15} /> حذف</button></div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'orders' && (
          <section aria-label="قائمة الطلبات">
            <div className="admin-filters">
              <label className="admin-search"><Search size={18} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحثي برقم الطلب أو الاسم أو الجوال" /></label>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as OrderStatus | 'all')} aria-label="تصفية حالة الطلب"><option value="all">كل الحالات</option>{orderStatuses.map((status) => <option key={status} value={status}>{orderStatusLabels[status]}</option>)}</select>
              <button type="button" className="admin-button secondary small" onClick={() => downloadCsv('mayar-orders.csv', [['رقم الطلب', 'التاريخ', 'العميلة', 'الجوال', 'المحافظة', 'العنوان', 'الإجمالي ج.م', 'الحالة', 'حالة الدفع'], ...filteredOrders.map((o) => [o.orderNumber, o.createdAt.toISOString(), o.customerName, o.phone, o.city, o.address, o.total, orderStatusLabels[o.status], o.paymentStatus])])}><Download size={16} /> تصدير CSV</button>
            </div>
            {ordersQuery.isLoading ? <div className="admin-state">جارٍ تحميل الطلبات…</div> : !filteredOrders.length ? <div className="admin-empty">لا توجد طلبات مطابقة حاليًا.</div> : (
              <div className="admin-orders">
                {filteredOrders.map((order: AdminOrder) => (
                  <article className={`admin-order status-${order.status}`} key={order.id}>
                    <div className="admin-order-head"><div><span className="order-code" dir="ltr">{order.orderNumber}</span><strong>{order.customerName}</strong><small>{new Date(order.createdAt).toLocaleString('ar-EG')}</small></div>
                      <div className="admin-order-controls">
                        <label>حالة الطلب<select value={order.status} disabled={updateOrder.isPending} onChange={(e) => updateOrder.mutate({ id: order.id, status: e.target.value as OrderStatus })}>{orderStatuses.map((status) => <option key={status} value={status}>{orderStatusLabels[status]}</option>)}</select></label>
                        <label>الدفع<select value={order.paymentStatus} disabled={updateOrder.isPending} onChange={(e) => updateOrder.mutate({ id: order.id, status: order.status, paymentStatus: e.target.value as 'pending' | 'paid' | 'refunded' })}><option value="pending">لم يُدفع بعد</option><option value="paid">تم الدفع</option><option value="refunded">تم الاسترداد</option></select></label>
                      </div>
                    </div>
                    <div className="admin-order-body">
                      <div className="admin-order-items">{order.items.map((item, i) => <div key={`${item.productId}-${i}`}><img src={item.image} alt="" width="52" height="52" /><span><strong>{item.name} × {item.quantity}</strong><small>{item.size} · {item.color} · {money(item.price)} ج.م للقطعة</small></span></div>)}</div>
                      <div className="admin-customer"><p><strong>الجوال:</strong> <a href={`tel:${order.phone}`} dir="ltr">{order.phone}</a></p><p><strong>العنوان:</strong> {order.city} — {order.address}</p>{order.notes && <p><strong>ملاحظات:</strong> {order.notes}</p>}</div>
                      <div className="admin-order-totals"><span>الإجمالي المستحق: <strong>{money(order.total)} ج.م</strong></span><small>الدفع عند الاستلام · الشحن {order.shipping ? `${money(order.shipping)} ج.م` : 'مجاني'} {order.discount ? `· خصم ${money(order.discount)} ج.م` : ''}</small></div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'messages' && (
          <section><div className="admin-section-intro"><h2>رسائل التواصل</h2></div><div className="admin-messages">{(messagesQuery.data ?? []).length ? (messagesQuery.data ?? []).map((m) => <article className={`admin-message ${m.status}`} key={m.id}><div><strong>{m.name}</strong><span dir="ltr">{m.contact}</span><small>{new Date(m.createdAt).toLocaleString('ar-EG')}</small></div><p>{m.message}</p>{m.status === 'new' ? <button type="button" className="admin-button secondary small" disabled={markRead.isPending} onClick={() => markRead.mutate({ id: m.id })}>تعليم كمقروءة</button> : <span className="read-badge">مقروءة</span>}</article>) : <div className="admin-empty">لا توجد رسائل بعد.</div>}</div></section>
        )}

        {tab === 'subscribers' && (
          <section className="admin-table-wrap"><div className="admin-section-intro"><div><h2>المشتركون في رسائل ميار</h2><p>{subscribersQuery.data?.length ?? 0} بريد مسجل في قاعدة البيانات.</p></div><button type="button" className="admin-button secondary small" onClick={() => downloadCsv('mayar-subscribers.csv', [['البريد الإلكتروني', 'تاريخ الاشتراك'], ...(subscribersQuery.data ?? []).map((s) => [s.email, s.createdAt.toISOString()])])}><Download size={16} /> تصدير CSV</button></div><ul className="subscriber-list">{(subscribersQuery.data ?? []).map((s) => <li key={s.id}><span dir="ltr">{s.email}</span><small>{new Date(s.createdAt).toLocaleDateString('ar-EG')}</small></li>)}</ul></section>
        )}
      </main>

      {editorOpen && <ProductEditor key={editingProduct?.id ?? 'new-product'} product={editingProduct} onSave={saveProduct} onClose={() => { if (!createProduct.isPending && !updateProduct.isPending) setEditorOpen(false) }} />}

      {deleteTarget && <div className="editor-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setDeleteTarget(null) }}><div className="delete-confirm" role="dialog" aria-modal="true" aria-label="تأكيد حذف المنتج"><h2>حذف «{deleteTarget.name}»؟</h2><p>سيختفي المنتج فورًا من المتجر لجميع الزوار. الطلبات السابقة التي تضمنت المنتج ستبقى محفوظة.</p><div className="editor-actions"><button type="button" className="admin-button danger" disabled={deleteProduct.isPending} onClick={confirmDelete}>{deleteProduct.isPending ? 'جارٍ الحذف…' : 'نعم، احذف المنتج'}</button><button type="button" className="admin-button secondary" onClick={() => setDeleteTarget(null)}>إلغاء</button></div></div></div>}
    </div>
  )
}
