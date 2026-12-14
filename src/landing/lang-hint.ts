// Landing pages: suggests the other language when the browser's does not match the page's.
// Non-blocking and never redirects; any choice or dismissal is remembered in localStorage.

export const STORAGE_KEY = 'landing.lang-hint'

/**
 * Whether to suggest the other page. The Spanish page suggests English to every non-Spanish
 * browser; the English page suggests Spanish only to Spanish browsers. A stored choice wins.
 */
export function shouldSuggest(
  pageLang: string,
  browserLang: string | undefined,
  stored: string | null,
): boolean {
  if (stored !== null) return false
  const page = pageLang.toLowerCase().split('-')[0]
  const browser = (browserLang ?? '').toLowerCase().split('-')[0]
  if (browser === '' || browser === page) return false
  return page === 'es' || browser === 'es'
}

function read(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function remember(value: string) {
  try {
    localStorage.setItem(STORAGE_KEY, value)
  } catch {
    // Storage blocked (private mode): the hint may show again, which is harmless.
  }
}

function init() {
  // Following either language link is an explicit choice.
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-lang-choice]')) {
    link.addEventListener('click', () => remember(link.dataset.langChoice ?? 'chosen'))
  }
  const hint = document.querySelector<HTMLElement>('.lang-hint')
  if (!hint || !shouldSuggest(document.documentElement.lang, navigator.language, read())) return
  hint.querySelector('button')?.addEventListener('click', () => {
    remember('dismissed')
    hint.hidden = true
  })
  hint.hidden = false
}

if (typeof document !== 'undefined') init()
