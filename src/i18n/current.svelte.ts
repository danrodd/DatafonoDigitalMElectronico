// Reactive active locale: anything that calls t() re-renders when it changes.
import type { Locale } from './locale'

export const current = $state<{ locale: Locale }>({ locale: 'es' })
