export type Category = 'all' | 'newborn' | 'girls' | 'boys'
export type ProductCategory = Exclude<Category, 'all'>

export interface Product {
  id: string
  name: string
  subtitle: string
  category: ProductCategory
  price: number
  oldPrice?: number
  stock: number
  active: boolean
  image: string
  imageKey: string
  badge?: string
  sizes: string[]
  colors: { name: string; value: string }[]
  fabric: string
  care: string
  description: string
  featured?: boolean
}

export interface CartItem {
  key: string
  productId: string
  size: string
  color: string
  quantity: number
}

export const categories: { id: Category; label: string }[] = [
  { id: 'all', label: 'كل القطع' },
  { id: 'newborn', label: 'حديثو الولادة' },
  { id: 'girls', label: 'لبنات' },
  { id: 'boys', label: 'لأولاد' },
]

export const money = (value: number) =>
  new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(value)
