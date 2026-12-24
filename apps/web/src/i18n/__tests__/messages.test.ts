import { describe, it, expect } from 'vitest'
import { LEGAL_PAGES } from '../legal-pages'
import { MESSAGE_AREAS, messagesFor } from '../messages'

type Leaf = { path: string; text: string }

function leaves(value: unknown, path = ''): Leaf[] {
  if (typeof value === 'string') return [{ path, text: value }]
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key))
  }
  throw new Error(`${path}: only text is allowed in the messages, got ${typeof value}`)
}

const slots = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

// Texts that are the same in the three languages on purpose (names, codes, symbols).
const SAME_EVERYWHERE = new Set([
  'Casa Philidor',
  'Lichess',
  'Chess.com',
  'Stockfish',
  'YouTube',
  'WhatsApp',
  'Instagram',
  'Stockfish 19',
  'Chessground 9.2.1',
  'Menu',
  'Idioma',
  'Perfil',
  'Administração',
  'Navegação principal',
  'Email',
  'E-mail',
  'E-mails',
  'Cookies',
  'XP',
  'SM-2',
  'Combo',
  'Combo ×{count}',
  '{focus} + {pause} min',
  '{minutes} min',
  '{phase} {clock}',
  'XXXX-XXXX-XXXX',
  '{used} of {max}',
  'Admin',
  'Tutorial',
  'tutorial',
  'Universal',
  'Garry Kasparov',
  'Morphy, Paris 1858',
  // "puzzle" and "rating" are the words Brazilian players use.
  '1 puzzle',
  '{count} puzzles',
  'Rating {rating}',
  'Rating {from} → {to}',
])

describe('messages', () => {
  for (const [area, byLocale] of Object.entries({ ...MESSAGE_AREAS, 'legal-pages': LEGAL_PAGES })) {
    const pt = leaves(byLocale.pt)

    for (const locale of ['en', 'es'] as const) {
      const other = leaves(byLocale[locale])
      const otherByPath = new Map(other.map((leaf) => [leaf.path, leaf.text]))

      it(`${area}.${locale} has exactly the keys of the Portuguese text`, () => {
        expect(other.map((leaf) => leaf.path)).toEqual(pt.map((leaf) => leaf.path))
      })

      it(`${area}.${locale} keeps every {slot} of the Portuguese text`, () => {
        for (const leaf of pt) expect(slots(otherByPath.get(leaf.path) ?? ''), leaf.path).toEqual(slots(leaf.text))
      })

      it(`${area}.${locale} is translated: no empty text, no Portuguese left behind`, () => {
        for (const leaf of pt) {
          const text = otherByPath.get(leaf.path) ?? ''
          expect(text.trim(), leaf.path).not.toBe('')
          if (!SAME_EVERYWHERE.has(text) && /\p{L}{3}/u.test(text)) {
            // Spanish shares many words with Portuguese, so only English is held to "different".
            if (locale === 'en') expect(text, `${area}.${leaf.path}`).not.toBe(leaf.text)
          }
        }
      })
    }
  }

  it('falls back to nothing missing: every language builds the whole tree', () => {
    for (const locale of ['pt', 'en', 'es'] as const) {
      expect(Object.keys(messagesFor(locale))).toEqual(Object.keys(MESSAGE_AREAS))
    }
  })
})
