import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { eq } from 'drizzle-orm'
import { createRouter, publicQuery, adminQuery } from './middleware'
import { getDb } from '../server/queries/connection'
import { contactMessages } from '@db/schema'
import { orderStatuses } from '@contracts/shop'
import { enforceRateLimit } from './rate-limit'
import { notifyCatalogChanged } from './catalogEvents'
import {
  createProductRecord,
  deleteProductRecord,
  listAdminCatalog,
  listPublicCatalog,
  updateProductRecord,
} from '../server/queries/products'
import {
  addContactMessage,
  addSubscriber,
  createOrderRecord,
  findOrderForTracking,
  findOrders,
  listMessages,
  listSubscribers,
  updateOrderAdmin,
} from '../server/queries/shop'

const cartItemSchema = z.object({
  productId: z.string().min(1).max(80),
  size: z.string().min(1).max(50),
  color: z.string().min(1).max(50),
  quantity: z.number().int().min(1).max(20),
})

export const productPayloadSchema = z.object({
  name: z.string().trim().min(2).max(180),
  subtitle: z.string().trim().min(2).max(255),
  category: z.enum(['newborn', 'girls', 'boys']),
  price: z.number().int().min(1).max(10000000),
  oldPrice: z.number().int().min(1).max(10000000).nullable(),
  badge: z.string().max(80).nullable(),
  stock: z.number().int().min(0).max(1000000),
  active: z.boolean(),
  featured: z.boolean(),
  sizes: z.array(z.string().trim().min(1).max(50)).min(1).max(30),
  colors: z.array(z.object({
    name: z.string().trim().min(1).max(50),
    value: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  })).min(1).max(20),
  fabric: z.string().trim().min(2).max(1000),
  care: z.string().trim().min(2).max(1000),
  description: z.string().trim().min(2).max(3000),
  imageKey: z.string().min(1).max(512),
})

export const shopRouter = createRouter({
  catalog: publicQuery.query(() => listPublicCatalog()),

  createOrder: publicQuery
    .input(z.object({
      items: z.array(cartItemSchema).min(1).max(30),
      customer: z.object({
        name: z.string().trim().min(2).max(160),
        phone: z.string().min(9).max(30),
        city: z.string().trim().min(2).max(100),
        address: z.string().trim().min(5).max(500),
        notes: z.string().trim().max(600).optional(),
      }),
      couponCode: z.string().max(30).optional(),
      idempotencyKey: z.string().uuid(),
    }))
    .mutation(async ({ ctx, input }) => {
      enforceRateLimit(ctx.req, 'create-order', 15, 10 * 60 * 1000)
      try {
        const { order } = await createOrderRecord({
          customerName: input.customer.name,
          phone: input.customer.phone,
          city: input.customer.city,
          address: input.customer.address,
          notes: input.customer.notes,
          items: input.items,
          couponCode: input.couponCode,
          idempotencyKey: input.idempotencyKey,
        })
        return { number: order.orderNumber, total: order.total, status: order.status, items: order.items }
      } catch (error) {
        if (error instanceof TRPCError) throw error
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'تعذّر تسجيل الطلب الآن. حاولي مرة أخرى.' })
      }
    }),

  trackOrder: publicQuery
    .input(z.object({ orderNumber: z.string().min(4).max(32), phone: z.string().min(9).max(30) }))
    .query(async ({ ctx, input }) => {
      enforceRateLimit(ctx.req, 'track-order', 35, 10 * 60 * 1000)
      const order = await findOrderForTracking(input.orderNumber, input.phone)
      if (!order) throw new TRPCError({ code: 'NOT_FOUND', message: 'لم نجد طلبًا يطابق رقم الطلب ورقم الجوال معًا.' })
      return {
        number: order.orderNumber,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod,
        total: order.total,
        shipping: order.shipping,
        items: order.items,
        city: order.city,
        createdAt: order.createdAt,
      }
    }),

  sendMessage: publicQuery
    .input(z.object({ name: z.string().trim().min(2).max(160), contact: z.string().trim().min(6).max(160), message: z.string().trim().min(8).max(2000) }))
    .mutation(async ({ ctx, input }) => {
      enforceRateLimit(ctx.req, 'contact-message', 10, 60 * 60 * 1000)
      await addContactMessage(input)
      return { ok: true }
    }),

  subscribe: publicQuery
    .input(z.object({ email: z.string().trim().email().max(320) }))
    .mutation(async ({ ctx, input }) => {
      enforceRateLimit(ctx.req, 'newsletter', 10, 60 * 60 * 1000)
      await addSubscriber(input.email)
      return { ok: true }
    }),

  adminOrders: adminQuery.query(() => findOrders()),
  adminCatalog: adminQuery.query(() => listAdminCatalog()),
  adminMessages: adminQuery.query(() => listMessages()),
  adminSubscribers: adminQuery.query(() => listSubscribers()),

  createProduct: adminQuery
    .input(productPayloadSchema)
    .mutation(async ({ input }) => {
      const product = await createProductRecord(input)
      notifyCatalogChanged()
      return product
    }),

  updateProduct: adminQuery
    .input(z.object({ id: z.string().min(1).max(80), product: productPayloadSchema }))
    .mutation(async ({ input }) => {
      const updated = await updateProductRecord(input.id, input.product)
      notifyCatalogChanged()
      return updated
    }),

  deleteProduct: adminQuery
    .input(z.object({ id: z.string().min(1).max(80) }))
    .mutation(async ({ input }) => {
      const result = await deleteProductRecord(input.id)
      notifyCatalogChanged()
      return result
    }),

  updateOrder: adminQuery
    .input(z.object({
      id: z.number().int().positive(),
      status: z.enum(orderStatuses),
      paymentStatus: z.enum(['pending', 'paid', 'refunded']).optional(),
    }))
    .mutation(({ input }) => updateOrderAdmin(input)),

  markMessageRead: adminQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      await getDb().update(contactMessages).set({ status: 'read' }).where(eq(contactMessages.id, input.id))
      return { ok: true }
    }),
})
