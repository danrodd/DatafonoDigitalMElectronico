// Which language the app speaks: a stored choice, otherwise the phone's language.

export const LOCALES = ['es', 'en'] as const
export type Locale = (typeof LOCALES)[number]

export const isLocale = (x: unknown): x is Locale => LOCALES.includes(x as Locale)

/** 'es' for any Spanish phone language (es, es-CO, es_419…), 'en' for everything else. */
export function detectLocale(language: string | null | undefined): Locale {
  return /^es(?![a-z])/i.test(language ?? '') ? 'es' : 'en'
}

/** A language chosen in Settings wins; `null` means "follow the phone". */
export const pickLocale = (stored: Locale | null, language: string | null | undefined): Locale =>
  stored ?? detectLocale(language)
