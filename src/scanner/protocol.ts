// Messages between the camera (main thread) and the decoder worker.

export type WorkerRequest =
  /** The codes that belong to a card (the table plus saved fixes); sent whenever they change. */
  | { type: 'known'; codes: readonly string[] }
  /** One reading area; the bitmap is transferred and closed by the worker. */
  | { type: 'frame'; id: number; bitmap: ImageBitmap }

export type WorkerReply = { id: number; code: string | null; error: string | null }
