import { Hono } from 'hono'

const clients = new Set<ReadableStreamDefaultController<Uint8Array>>()
const encoder = new TextEncoder()

export function notifyCatalogChanged() {
  const message = encoder.encode(`event: catalog\ndata: {"at":${Date.now()}}\n\n`)
  for (const controller of clients) {
    try { controller.enqueue(message) } catch { clients.delete(controller) }
  }
}

export const catalogEventsRoute = new Hono()
catalogEventsRoute.get('/', () => {
  let streamController: ReadableStreamDefaultController<Uint8Array> | null = null
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      streamController = controller
      clients.add(controller)
      controller.enqueue(encoder.encode('event: connected\ndata: "ok"\n\n'))
    },
    cancel() {
      if (streamController) clients.delete(streamController)
    },
  })
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
})
