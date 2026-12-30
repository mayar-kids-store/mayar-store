export const orderStatuses = [
  'pending',
  'confirmed',
  'preparing',
  'shipped',
  'delivered',
  'cancelled',
] as const

export type OrderStatus = (typeof orderStatuses)[number]

export const orderStatusLabels: Record<OrderStatus, string> = {
  pending: 'بانتظار التأكيد',
  confirmed: 'تم تأكيد الطلب',
  preparing: 'قيد التجهيز',
  shipped: 'في الطريق للتوصيل',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
}

export type { Order as AdminOrder, ContactMessage as AdminMessage, Subscriber as AdminSubscriber } from '../db/schema'

export const FREE_SHIPPING_MINIMUM = 1500
export const SHIPPING_FEE = 60

export interface ProductColor {
  name: string
  value: string
}

export interface ProductPayload {
  name: string
  subtitle: string
  category: 'newborn' | 'girls' | 'boys'
  price: number
  oldPrice: number | null
  badge: string | null
  stock: number
  active: boolean
  featured: boolean
  sizes: string[]
  colors: ProductColor[]
  fabric: string
  care: string
  description: string
  imageKey: string
}

export interface OrderLine {
  productId: string
  name: string
  image: string
  size: string
  color: string
  price: number
  quantity: number
}
