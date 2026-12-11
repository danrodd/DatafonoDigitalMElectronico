<script lang="ts">
  // A balance that rolls to its new value like a counter: from `from` on mount, and from what it
  // shows whenever `to` changes. Starts after `delay` ms (synced with the money cue).
  import { untrack } from 'svelte'
  import { digits, ROLL_MS } from './present'

  let { from, to, delay = 0 }: { from: number; to: number; delay?: number } = $props()

  let shown = $state(untrack(() => from))

  const ease = (k: number) => 1 - (1 - k) ** 3

  $effect(() => {
    const target = to
    const start = untrack(() => shown)
    if (start === target) return
    if (matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      shown = target
      return
    }
    const t0 = performance.now() + delay
    let frame = 0
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - t0) / ROLL_MS))
      shown = Math.round(start + (target - start) * ease(k))
      if (k < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  })
</script>

{digits(shown)}
