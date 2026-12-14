// The FAQPage JSON-LD of each landing page must match its visible FAQ word for word, or search
// engines may ignore it (and it would silently drift whenever the copy is edited).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()

function visibleFaq(html: string) {
  return [...html.matchAll(/<details>\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>/g)].map(
    ([, q, a]) => ({ q: text(q), a: text(a) }),
  )
}

function jsonLdFaq(html: string) {
  const block = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
  if (!block) throw new Error('missing JSON-LD')
  const faq = JSON.parse(block[1])['@graph'].find(
    (node: { '@type': string }) => node['@type'] === 'FAQPage',
  )
  return faq.mainEntity.map((item: { name: string; acceptedAnswer: { text: string } }) => ({
    q: item.name,
    a: item.acceptedAnswer.text,
  }))
}

describe.each(['acerca/index.html', 'en/about/index.html'])('%s', (file) => {
  const html = readFileSync(file, 'utf8')

  it('has a FAQPage JSON-LD that matches the visible FAQ', () => {
    const visible = visibleFaq(html)
    expect(visible.length).toBeGreaterThan(0)
    expect(jsonLdFaq(html)).toEqual(visible)
  })

  it('has exactly one h1', () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1)
  })
})
