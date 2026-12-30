import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { storage, StorageError } from '.../server/lib/storage'
import { getDb } from '.../server/queries/connection'
import { imageAssets } from '@db/schema'
import { authenticateRequest } from '../kimi/auth'
import { enforceRateLimit } from '../rate-limit'

const allowedTypes = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
])

function storageStatus(error: StorageError) {
  if (error.code === 'STORAGE_QUOTA_EXCEEDED' || error.code === 'STORAGE_FILE_TOO_LARGE') return { status: 413 as const, message: 'حجم الصورة أو مساحة التخزين المسموح بها غير كافٍ. استخدمي صورة أصغر أو راجعي الرصيد.' }
  if (error.code === 'STORAGE_REVIEW_REJECTED' || error.code === 'STORAGE_INVALID_INPUT') return { status: 400 as const, message: 'تعذّر قبول ملف الصورة. اختاري صورة منتج واضحة بصيغة JPG أو PNG أو WebP.' }
  if (error.code === 'STORAGE_RATE_LIMITED') return { status: 429 as const, message: 'طلبات رفع الصور كثيرة مؤقتًا. انتظري دقيقة وحاولي مجددًا.' }
  if (error.code === 'STORAGE_NOT_PROVISIONED') return { status: 503 as const, message: 'التخزين السحابي غير متاح حاليًا. أعدي فتح الموقع أو انشريه ثم حاولي مجددًا.' }
  return { status: 502 as const, message: 'تعذّر رفع الصورة إلى التخزين السحابي الآن. حاولي مرة أخرى.' }
}

export const adminImageRoutes = new Hono()
adminImageRoutes.post(
  '/',
  bodyLimit({ maxSize: 16 * 1024 * 1024, onError: (c) => c.json({ error: 'حجم ملف الصورة كبير جدًا.' }, 413) }),
  async (c) => {
    let user
    try { user = await authenticateRequest(c.req.raw.headers) } catch { return c.json({ error: 'سجّلي الدخول بحساب المالك أولًا.' }, 401) }
    if (user.role !== 'admin') return c.json({ error: 'هذه العملية مخصصة لصاحب المتجر فقط.' }, 403)
    try {
      enforceRateLimit(c.req.raw, `image-upload-${user.id}`, 50, 10 * 60 * 1000)
      const body = await c.req.parseBody()
      const file = body.file
      if (!(file instanceof File)) return c.json({ error: 'اختاري ملف صورة صالحًا.' }, 400)
      const ext = allowedTypes.get(file.type)
      if (!ext) return c.json({ error: 'صيغة الصورة غير مدعومة. استخدمي JPG أو PNG أو WebP.' }, 400)
      if (file.size <= 0 || file.size > 10 * 1024 * 1024) return c.json({ error: 'حجم الصورة يجب أن يكون أقل من 10 ميجابايت.' }, 413)

      const bytes = new Uint8Array(await file.arrayBuffer())
      const fileName = `products/${randomUUID()}.${ext}`
      const saved = await storage.uploadFile({ fileContent: bytes, fileName, contentType: file.type })
      await getDb().insert(imageAssets).values({
        key: saved.key,
        ownerId: String(user.id),
        fileName: saved.fileName,
        contentType: saved.contentType || file.type,
        size: saved.size || bytes.byteLength,
      })
      return c.json({ key: saved.key, url: `/api/image?key=${encodeURIComponent(saved.key)}` })
    } catch (error) {
      if (error instanceof StorageError) {
        const mapped = storageStatus(error)
        return c.json({ error: mapped.message, code: error.code }, mapped.status)
      }
      if (error instanceof Error && error.message.includes('عدد كبير')) return c.json({ error: error.message }, 429)
      throw error
    }
  },
)

export const publicImageRoutes = new Hono()
publicImageRoutes.get('/', async (c) => {
  const key = c.req.query('key')
  if (!key || key.length > 512) return c.json({ error: 'مفتاح صورة غير صالح.' }, 400)
  try {
    const asset = await getDb().select({ key: imageAssets.key }).from(imageAssets).where(eq(imageAssets.key, key)).limit(1)
    if (!asset[0]) return c.json({ error: 'الصورة غير موجودة.' }, 404)
    const signed = await storage.getPresignedUrl({ key })
    c.header('Cache-Control', 'private, max-age=60')
    return c.redirect(signed.url, 302)
  } catch {
    return c.json({ error: 'تعذّر عرض الصورة الآن.' }, 404)
  }
})
