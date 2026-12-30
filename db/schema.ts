import {
  boolean,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  serial,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/mysql-core'
import type { OrderLine, ProductColor } from '@contracts/shop'

export const users = mysqlTable('users', {
  id: serial('id').primaryKey(),
  unionId: varchar('unionId', { length: 255 }).notNull().unique(),
  name: varchar('name', { length: 255 }),
  email: varchar('email', { length: 320 }),
  avatar: text('avatar'),
  role: mysqlEnum('role', ['user', 'admin']).default('user').notNull(),
  createdAt: timestamp('createdAt').defaultNow().notNull(),
  updatedAt: timestamp('updatedAt').defaultNow().notNull().$onUpdate(() => new Date()),
  lastSignInAt: timestamp('lastSignInAt').defaultNow().notNull(),
})

export const inventory = mysqlTable('inventory', {
  productId: varchar('productId', { length: 80 }).primaryKey(),
  price: int('price').notNull(),
  stock: int('stock').notNull().default(20),
  active: boolean('active').notNull().default(true),
  updatedAt: timestamp('updatedAt').defaultNow().notNull().$onUpdate(() => new Date()),
})

export const products = mysqlTable('products', {
  id: varchar('id', { length: 80 }).primaryKey(),
  name: varchar('name', { length: 180 }).notNull(),
  subtitle: varchar('subtitle', { length: 255 }).notNull(),
  category: mysqlEnum('category', ['newborn', 'girls', 'boys']).notNull(),
  price: int('price').notNull(),
  oldPrice: int('oldPrice'),
  badge: varchar('badge', { length: 80 }),
  imageKey: varchar('imageKey', { length: 512 }).notNull(),
  stock: int('stock').notNull().default(0),
  active: boolean('active').notNull().default(true),
  featured: boolean('featured').notNull().default(false),
  sizes: json('sizes').$type<string[]>().notNull(),
  colors: json('colors').$type<ProductColor[]>().notNull(),
  fabric: text('fabric').notNull(),
  care: text('care').notNull(),
  description: text('description').notNull(),
  createdAt: timestamp('createdAt').defaultNow().notNull(),
  updatedAt: timestamp('updatedAt').defaultNow().notNull().$onUpdate(() => new Date()),
}, (table) => [
  index('products_category_idx').on(table.category),
  index('products_active_idx').on(table.active),
])

export const imageAssets = mysqlTable('image_assets', {
  key: varchar('key', { length: 512 }).primaryKey(),
  ownerId: varchar('ownerId', { length: 80 }),
  fileName: varchar('fileName', { length: 255 }).notNull(),
  contentType: varchar('contentType', { length: 80 }).notNull(),
  size: int('size').notNull(),
  createdAt: timestamp('createdAt').defaultNow().notNull(),
})

export const orders = mysqlTable('orders', {
  id: serial('id').primaryKey(),
  orderNumber: varchar('orderNumber', { length: 32 }).notNull().unique(),
  idempotencyKey: varchar('idempotencyKey', { length: 64 }).notNull().unique(),
  customerName: varchar('customerName', { length: 160 }).notNull(),
  phone: varchar('phone', { length: 30 }).notNull(),
  city: varchar('city', { length: 100 }).notNull(),
  address: text('address').notNull(),
  notes: text('notes'),
  items: json('items').$type<OrderLine[]>().notNull(),
  subtotal: int('subtotal').notNull(),
  discount: int('discount').notNull().default(0),
  shipping: int('shipping').notNull(),
  total: int('total').notNull(),
  couponCode: varchar('couponCode', { length: 30 }),
  status: mysqlEnum('status', ['pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled']).default('pending').notNull(),
  paymentMethod: varchar('paymentMethod', { length: 30 }).notNull().default('cod'),
  paymentStatus: mysqlEnum('paymentStatus', ['pending', 'paid', 'refunded']).default('pending').notNull(),
  stockRestored: boolean('stockRestored').notNull().default(false),
  createdAt: timestamp('createdAt').defaultNow().notNull(),
  updatedAt: timestamp('updatedAt').defaultNow().notNull().$onUpdate(() => new Date()),
}, (table) => [
  index('orders_phone_idx').on(table.phone),
  index('orders_status_idx').on(table.status),
])

export const contactMessages = mysqlTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 160 }).notNull(),
  contact: varchar('contact', { length: 160 }).notNull(),
  message: text('message').notNull(),
  status: mysqlEnum('status', ['new', 'read']).default('new').notNull(),
  createdAt: timestamp('createdAt').defaultNow().notNull(),
})

export const subscribers = mysqlTable('subscribers', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 320 }).notNull().unique(),
  createdAt: timestamp('createdAt').defaultNow().notNull(),
})

export type User = typeof users.$inferSelect
export type InsertUser = typeof users.$inferInsert
export type InventoryItem = typeof inventory.$inferSelect
export type ProductRow = typeof products.$inferSelect
export type ImageAsset = typeof imageAssets.$inferSelect
export type Order = typeof orders.$inferSelect
export type ContactMessage = typeof contactMessages.$inferSelect
export type Subscriber = typeof subscribers.$inferSelect
