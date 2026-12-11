import { es } from './es'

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

/** Active translator. Only Spanish ships today; add `en.ts` typed as `Messages` to support English. */
export const t = createTranslator(es)
