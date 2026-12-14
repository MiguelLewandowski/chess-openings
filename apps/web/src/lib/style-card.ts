import {
  ARCHETYPE_CHAMPION,
  ARCHETYPE_PATH,
  ARCHETYPE_TRAITS,
  OPENING_STYLE_NAMES,
  isStyleArchetype,
  quizMoveLabel,
  signatureOf,
  type StyleArchetype,
  type StyleTraits,
} from '@chess-openings/domain'
import { format } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type QuizText = Messages['quiz']

// The name on a shared card is the only personal data it carries, and the player types it.
const NAME_MAX = 24

export function cleanCardName(raw: string | null | undefined): string {
  return (raw ?? '')
    .replace(/[<>"`\p{Cc}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
    .trim()
}

export function parseCardStyle(raw: string): StyleArchetype | null {
  return isStyleArchetype(raw) ? raw : null
}

function withName(path: string, name: string): string {
  const clean = cleanCardName(name)
  return clean ? `${path}?${new URLSearchParams({ nome: clean })}` : path
}

export const styleCardPath = (style: StyleArchetype, name: string) => withName(`/quiz/carta/${style}`, name)
export const styleCardImagePath = (style: StyleArchetype, name: string) => withName(`/quiz/carta/${style}/imagem`, name)

const TRAIT_ORDER: (keyof StyleTraits)[] = ['initiative', 'calculation', 'structure', 'defence']

export interface StyleCardModel {
  style: StyleArchetype
  title: string
  champion: string
  path: string
  fen: string
  orientation: 'white' | 'black'
  arrow: { from: string; to: string }
  move: string
  caption: string
  traits: { key: keyof StyleTraits; label: string; value: number }[]
}

/** Everything the style card shows, in the language of the page (the profile, the image). */
export function styleCard(style: StyleArchetype, t: QuizText, locale: Locale): StyleCardModel {
  const { question, option } = signatureOf(style)
  const move = quizMoveLabel(question, option.san)
  const credit = t.questions[question.id as keyof QuizText['questions']]
  const short = 'short' in credit ? credit.short : ''
  return {
    style,
    title: t.archetypes[style].title,
    champion: ARCHETYPE_CHAMPION[style],
    path: format(t.card.path, { path: OPENING_STYLE_NAMES[locale][ARCHETYPE_PATH[style]] }),
    fen: question.fen,
    orientation: question.sideToMove === 'w' ? 'white' : 'black',
    arrow: { from: option.from, to: option.to },
    move,
    caption: format(t.card.caption, { move, credit: short }),
    traits: TRAIT_ORDER.map((key) => ({ key, label: t.card.traits[key], value: ARCHETYPE_TRAITS[style][key] })),
  }
}
