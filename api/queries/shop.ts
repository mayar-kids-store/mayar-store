import { and, desc, eq, gte, sql } from 'drizzle-orm'
import { TRPCError } from '@trpc/server'
import { randomInt } from 'node:crypto'
import { getDb } from './connection'
import { contactMessages, orders, products as productTable, subscribers } from '@db/schema'
import { productImageUrl } from './products'
import { FREE_SHIPPING_MINIMUM, SHIPPING_FEE, type OrderLine, type OrderStatus } from '@contracts/shop'

export const COUPON_CODE = 'MIYAR10'

export function normalizePhone(value: string) {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩'
  let digits = value.replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d))).replace(/\D/g, '')
  if (digits.startsWith('0020')) digits = `0${digits.slice(4)}`
  else if (digits.startsWith('20') && digits.length === 12 && digits[2] === '1') digits = `0${digits.slice(2)}`
  else if (digits.startsWith('00966')) digits = `0${digits.slice(5)}`
  else if (digits.startsWith('966') && digits.length === 12) digits = `0${digits.slice(3)}`
  return digits
}

export function affectedRowsOf(result: unknown): number {
  const direct = (result as { affectedRows?: number } | null)?.affectedRows
  if (typeof direct === 'number') return direct
  const nested = (result as Array<{ affectedRows?: number }> | null)?.[0]?.affectedRows
  return nested ?? 0
}

export function validatePhone(phone: string) {
  const normalized = normalizePhone(phone)
  if (!/^\d{9,15}$/.test(normalized)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'رقم الجوال غير صحيح. تأكدي من الرقم واكتبيه كاملًا.' })
  }
  return normalized
}

export function createOrderRecord(input: {
  customerName: string
  phone: string
  city: string
  address: string
  notes?: string
  items: { productId: string; size: string; color: string; quantity: number }[]
  couponCode?: string
  idempotencyKey: string
}) {
  const phone = validatePhone(input.phone)
  const couponCode = input.couponCode?.trim().toUpperCase() || null
  if (couponCode && couponCode !== COUPON_CODE) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'رمز الخصم غير صالح أو لم يعد فعالًا.' })
  }

  return getDb().transaction(async (tx) => {
    const prior = await tx.select().from(orders).where(eq(orders.idempotencyKey, input.idempotencyKey)).limit(1)
    if (prior[0]) {
      return { order: prior[0], duplicate: true }
    }

    const lines: OrderLine[] = []
    for (const item of input.items) {
      const productRows = await tx.select().from(productTable).where(eq(productTable.id, item.productId)).limit(1)
      const base = productRows[0]
      if (!base) throw new TRPCError({ code: 'BAD_REQUEST', message: 'إحدى القطع لم تعد متاحة. حدّثي السلة.' })
      if (!base.sizes.includes(item.size) || !base.colors.some((c) => c.name === item.color)) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: `خيار المقاس أو اللون غير صحيح لـ«${base.name}».` })
      }
      const stockRow = base
      if (!stockRow || !stockRow.active) {
        throw new TRPCError({ code: 'CONFLICT', message: `«${base.name}» غير متاح حاليًا.` })
      }
      const updated = await tx.update(productTable)
        .set({ stock: sql`${productTable.stock} - ${item.quantity}` })
        .where(and(eq(productTable.id, item.productId), eq(productTable.active, true), gte(productTable.stock, item.quantity)))
      if (affectedRowsOf(updated) !== 1) {
        throw new TRPCError({ code: 'CONFLICT', message: `المتوفر من «${base.name}» أقل من الكمية المطلوبة. حدّثي السلة وحاولي مجددًا.` })
      }
      lines.push({ productId: base.id, name: base.name, image: productImageUrl(base.imageKey), size: item.size, color: item.color, price: stockRow.price, quantity: item.quantity })
    }

    const subtotal = lines.reduce((sum, item) => sum + item.price * item.quantity, 0)
    const discount = couponCode === COUPON_CODE ? Math.round(subtotal * 0.1) : 0
    const shipping = subtotal >= FREE_SHIPPING_MINIMUM ? 0 : SHIPPING_FEE
    const total = subtotal - discount + shipping
    const now = new Date()
    const orderNumber = `MY-${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}-${String(randomInt(1000, 10000))}`
    await tx.insert(orders).values({
      orderNumber,
      idempotencyKey: input.idempotencyKey,
      customerName: input.customerName.trim(),
      phone,
      city: input.city,
      address: input.address.trim(),
      notes: input.notes?.trim() || null,
      items: lines,
      subtotal,
      discount,
      shipping,
      total,
      couponCode,
    })
    const created = await tx.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1)
    return { order: created[0], duplicate: false }
  })
}

export async function findOrders() {
  return getDb().select().from(orders).orderBy(desc(orders.createdAt)).limit(200)
}

export async function findOrderForTracking(orderNumber: string, phone: string) {
  const normalized = validatePhone(phone)
  const rows = await getDb().select().from(orders).where(and(eq(orders.orderNumber, orderNumber.trim().toUpperCase()), eq(orders.phone, normalized))).limit(1)
  return rows[0] ?? null
}

export async function updateOrderAdmin(input: { id: number; status: OrderStatus; paymentStatus?: 'pending' | 'paid' | 'refunded' }) {
  return getDb().transaction(async (tx) => {
    const existing = await tx.select().from(orders).where(eq(orders.id, input.id)).limit(1)
    const order = existing[0]
    if (!order) throw new TRPCError({ code: 'NOT_FOUND', message: 'الطلب غير موجود.' })

    let stockRestored = order.stockRestored
    if (input.status === 'cancelled' && order.status !== 'cancelled') {
      for (const item of order.items) {
        await tx.update(productTable).set({ stock: sql`${productTable.stock} + ${item.quantity}` }).where(eq(productTable.id, item.productId))
      }
      stockRestored = true
    } else if (order.status === 'cancelled' && input.status !== 'cancelled' && order.stockRestored) {
      for (const item of order.items) {
        const updated = await tx.update(productTable).set({ stock: sql`${productTable.stock} - ${item.quantity}` })
          .where(and(eq(productTable.id, item.productId), eq(productTable.active, true), gte(productTable.stock, item.quantity)))
        if (affectedRowsOf(updated) !== 1) throw new TRPCError({ code: 'CONFLICT', message: 'المخزون الحالي لا يكفي لإعادة تفعيل الطلب.' })
      }
      stockRestored = false
    }

    await tx.update(orders).set({
      status: input.status,
      paymentStatus: input.paymentStatus ?? order.paymentStatus,
      stockRestored,
      updatedAt: new Date(),
    }).where(eq(orders.id, input.id))
    const updated = await tx.select().from(orders).where(eq(orders.id, input.id)).limit(1)
    return updated[0]
  })
}

export async function addContactMessage(input: { name: string; contact: string; message: string }) {
  await getDb().insert(contactMessages).values(input)
}

export async function addSubscriber(email: string) {
  await getDb().insert(subscribers).values({ email: email.toLowerCase() }).onDuplicateKeyUpdate({ set: { email: email.toLowerCase() } })
}

export async function listMessages() {
  return getDb().select().from(contactMessages).orderBy(desc(contactMessages.createdAt)).limit(200)
}

export async function listSubscribers() {
  return getDb().select().from(subscribers).orderBy(desc(subscribers.createdAt)).limit(1000)
}
