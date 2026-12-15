import { current } from './current.svelte'
import { en } from './en'
import { es } from './es'
import type { Locale } from './locale'

export type Params = Record<string, string | number>

/** Every locale must define the same keys as the Spanish source dictionary. */
export type Messages = Record<keyof typeof es, string>

// ponytail: plain {placeholder} replacement, no plural/ICU rules; add a library if real plurals are needed
export function createTranslator<M extends Record<string, string>>(messages: M) {
  return (key: keyof M, params: Params = {}): string =>
    messages[key].replace(/\{(\w+)\}/g, (match, name: string) =>
      Object.hasOwn(params, name) ? String(params[name]) : match,
    )
}

const translators: Record<Locale, ReturnType<typeof createTranslator<Messages>>> = {
  es: createTranslator<Messages>(es),
  en: createTranslator<Messages>(en),
}

/** Active translator: reads the reactive locale, so the UI follows a language switch live. */
export const t = (key: keyof Messages, params?: Params): string =>
  translators[current.locale](key, params)

export const getLocale = (): Locale => current.locale

/** Switches the UI language and the document's `lang` (screen readers, hyphenation). */
export function setLocale(locale: Locale): void {
  current.locale = locale
  if (typeof document !== 'undefined') document.documentElement.lang = locale
}
