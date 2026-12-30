import { asc, desc, eq } from 'drizzle-orm'
import { TRPCError } from '@trpc/server'
import { randomUUID } from 'node:crypto'
import { getDb } from './connection'
import { imageAssets, products, type ProductRow } from '@db/schema'
import type { ProductCategory } from '../../src/data'
import type { ProductPayload } from '@contracts/shop'

export function productImageUrl(imageKey: string) {
  return `/api/image?key=${encodeURIComponent(imageKey)}`
}

export function toClientProduct(row: ProductRow) {
  return {
    id: row.id,
    name: row.name,
    subtitle: row.subtitle,
    category: row.category as ProductCategory,
    price: row.price,
    oldPrice: row.oldPrice ?? undefined,
    stock: row.stock,
    active: row.active,
    image: productImageUrl(row.imageKey),
    imageKey: row.imageKey,
    badge: row.badge ?? undefined,
    sizes: row.sizes,
    colors: row.colors,
    fabric: row.fabric,
    care: row.care,
    description: row.description,
    featured: row.featured,
  }
}

export async function listPublicCatalog() {
  const rows = await getDb().select().from(products).where(eq(products.active, true)).orderBy(desc(products.featured), asc(products.createdAt))
  return rows.map(toClientProduct)
}

export async function listAdminCatalog() {
  const rows = await getDb().select().from(products).orderBy(desc(products.featured), asc(products.createdAt))
  return rows.map(toClientProduct)
}

async function assertImageAsset(imageKey: string) {
  const rows = await getDb().select({ key: imageAssets.key }).from(imageAssets).where(eq(imageAssets.key, imageKey)).limit(1)
  if (!rows[0]) throw new TRPCError({ code: 'BAD_REQUEST', message: 'صورة المنتج غير موجودة في التخزين السحابي. أعيدي رفع الصورة.' })
}

export async function createProductRecord(input: ProductPayload) {
  await assertImageAsset(input.imageKey)
  const id = randomUUID()
  await getDb().insert(products).values({
    id,
    name: input.name.trim(),
    subtitle: input.subtitle.trim(),
    category: input.category,
    price: input.price,
    oldPrice: input.oldPrice,
    badge: input.badge?.trim() || null,
    imageKey: input.imageKey,
    stock: input.stock,
    active: input.active,
    featured: input.featured,
    sizes: input.sizes,
    colors: input.colors,
    fabric: input.fabric.trim(),
    care: input.care.trim(),
    description: input.description.trim(),
  })
  const created = await getDb().select().from(products).where(eq(products.id, id)).limit(1)
  return toClientProduct(created[0])
}

export async function updateProductRecord(id: string, input: ProductPayload) {
  const existing = await getDb().select().from(products).where(eq(products.id, id)).limit(1)
  if (!existing[0]) throw new TRPCError({ code: 'NOT_FOUND', message: 'المنتج غير موجود أو ربما حُذف بالفعل.' })
  await assertImageAsset(input.imageKey)
  await getDb().update(products).set({
    name: input.name.trim(),
    subtitle: input.subtitle.trim(),
    category: input.category,
    price: input.price,
    oldPrice: input.oldPrice,
    badge: input.badge?.trim() || null,
    imageKey: input.imageKey,
    stock: input.stock,
    active: input.active,
    featured: input.featured,
    sizes: input.sizes,
    colors: input.colors,
    fabric: input.fabric.trim(),
    care: input.care.trim(),
    description: input.description.trim(),
    updatedAt: new Date(),
  }).where(eq(products.id, id))
  const updated = await getDb().select().from(products).where(eq(products.id, id)).limit(1)
  return toClientProduct(updated[0])
}

export async function deleteProductRecord(id: string) {
  const existing = await getDb().select().from(products).where(eq(products.id, id)).limit(1)
  if (!existing[0]) throw new TRPCError({ code: 'NOT_FOUND', message: 'المنتج غير موجود.' })
  await getDb().delete(products).where(eq(products.id, id))
  // The cloud image asset stays available so historical order thumbnails never break.
  return { ok: true }
}
