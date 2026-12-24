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
  'SM-2',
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

// Words of the old game layer. The site has one idea, the pawn that walks to become a queen, and
// one name for each thing: these came out of the screens and do not come back.
const RETIRED = {
  pt: /\bXP\b|\bn[íi]vel\b|\bmetas?\b|ofensiva|protetor|conquista|\bcombo|dominad|pomodoro/i,
  en: /\bXP\b|\blevel \d|\byour level\b|\bgoals?\b|streak|\bfreezes?\b|achievement|\bcombo|mastered|pomodoro/i,
  es: /\bXP\b|\bnivel\b|\bmetas?\b|racha|protector|\blogros?\b|\bcombo|dominad|pomodoro/i,
}

// The folded "Ver tudo" of the profile keeps the old points; the diagnosis explains the Elo
// formula, which speaks of the strength of an opponent.
const RETIRED_ALLOWED = new Set(['profile.all.xp', 'diagnosis.result.how1'])

describe('messages', () => {
  it.each(['pt', 'en', 'es'] as const)('%s: no retired word on any screen', (locale) => {
    const found = Object.entries(MESSAGE_AREAS)
      .filter(([area]) => area !== 'admin')
      .flatMap(([area, byLocale]) => leaves(byLocale[locale], area))
      .filter(({ path, text }) => RETIRED[locale].test(text) && !RETIRED_ALLOWED.has(path))
    expect(found).toEqual([])
  })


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
