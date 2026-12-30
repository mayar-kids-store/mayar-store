import { TRPCError } from '@trpc/server'

const buckets = new Map<string, { count: number; resetAt: number }>()

function clientKey(req: Request, scope: string) {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  const ip = req.headers.get('x-real-ip') || forwarded || 'unknown'
  return `${scope}:${ip}`
}

export function enforceRateLimit(req: Request, scope: string, max: number, windowMs: number) {
  const now = Date.now()
  const key = clientKey(req, scope)
  const current = buckets.get(key)
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
  } else if (current.count >= max) {
    throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'تم إرسال عدد كبير من الطلبات. انتظري قليلًا ثم حاولي مجددًا.' })
  } else {
    current.count += 1
  }
  if (buckets.size > 5000) {
    for (const [k, value] of buckets) if (value.resetAt <= now) buckets.delete(k)
  }
}
