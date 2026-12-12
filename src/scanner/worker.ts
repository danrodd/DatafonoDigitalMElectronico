/// <reference lib="webworker" />
// Decoder off the main thread: the camera sends the reading area as an ImageBitmap (transferred,
// no copy) and gets the code back, so reading never blocks taps, menus or animations.
import { decode } from './decode'
import type { WorkerReply, WorkerRequest } from './protocol'

let known = new Set<string>()
let context: OffscreenCanvasRenderingContext2D | null = null

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const message = event.data
  if (message.type === 'known') {
    known = new Set(message.codes)
    return
  }
  const { id, bitmap } = message
  let reply: WorkerReply
  try {
    reply = { id, code: read(bitmap), error: null }
  } catch (error) {
    reply = { id, code: null, error: String(error) }
  } finally {
    bitmap.close()
  }
  self.postMessage(reply)
}

function read(bitmap: ImageBitmap): string | null {
  const { width, height } = bitmap
  if (!context)
    context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('OffscreenCanvas 2d context unavailable')
  const canvas = context.canvas
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  context.drawImage(bitmap, 0, 0)
  return decode(context.getImageData(0, 0, width, height), (code) => known.has(code))
}
