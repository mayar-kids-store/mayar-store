import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { eq } from 'drizzle-orm'
import { getDb } from '../api/queries/connection'
import { imageAssets, products } from './schema'
import { seedProducts } from './seed-data'
import { storage } from '../api/lib/storage'

async function seed() {
  const db = getDb()
  let inserted = 0
  for (const item of seedProducts) {
    const existing = await db.select({ id: products.id }).from(products).where(eq(products.id, item.id)).limit(1)
    if (existing[0]) continue

    const bytes = readFileSync(new URL(`./seed-assets/${item.imageFile}`, import.meta.url))
    const saved = await storage.uploadFile({ fileContent: new Uint8Array(bytes), fileName: `products/${item.imageFile}`, contentType: 'image/webp' })
    await db.insert(imageAssets).values({
      key: saved.key,
      ownerId: null,
      fileName: saved.fileName,
      contentType: saved.contentType || 'image/webp',
      size: saved.size || bytes.byteLength,
    })
    await db.insert(products).values({
      id: item.id,
      name: item.name,
      subtitle: item.subtitle,
      category: item.category,
      price: item.price,
      oldPrice: item.oldPrice ?? null,
      badge: item.badge ?? null,
      imageKey: saved.key,
      stock: item.stock,
      active: true,
      featured: item.featured ?? false,
      sizes: item.sizes,
      colors: item.colors,
      fabric: item.fabric,
      care: item.care,
      description: item.description,
    })
    inserted += 1
    console.log(`Uploaded and seeded ${item.name} -> ${saved.key}`)
  }
  console.log(`Seed complete. New products inserted: ${inserted}`)
  process.exit(0)
}

seed().catch((error) => {
  console.error(error)
  process.exit(1)
})
