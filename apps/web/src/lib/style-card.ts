import {
  ARCHETYPE_CHAMPION,
  ARCHETYPE_TRAITS,
  isStyleArchetype,
  quizMoveLabel,
  signatureOf,
  type BoardQuestion,
  type StyleArchetype,
  type StyleTraits,
} from '@chess-openings/domain'
import { format } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { sanToLanguage } from './notation-words'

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

function withName(path: string, name: string, extra: Record<string, string> = {}): string {
  const clean = cleanCardName(name)
  const query = new URLSearchParams({ ...(clean && { nome: clean }), ...extra }).toString()
  return query ? `${path}?${query}` : path
}

export const styleCardPath = (style: StyleArchetype, name: string) => withName(`/quiz/carta/${style}`, name)
export const styleCardImagePath = (style: StyleArchetype, name: string) => withName(`/quiz/carta/${style}/imagem`, name)
/** The same card lying down, for the preview of a link (1200x630). */
export const styleCardPreviewPath = (style: StyleArchetype, name: string) => withName(`/quiz/carta/${style}/imagem`, name, { formato: 'link' })

/** "13.Rb1" in pt, "13.Kb1" in en: the quiz's moves in the letters of the page, like the lessons. */
export function quizMove(question: BoardQuestion, san: string, locale: Locale): string {
  return quizMoveLabel(question, sanToLanguage(san, locale))
}

const TRAIT_ORDER: (keyof StyleTraits)[] = ['initiative', 'calculation', 'structure', 'defence']

export interface StyleCardModel {
  style: StyleArchetype
  title: string
  champion: string
  fen: string
  orientation: 'white' | 'black'
  arrow: { from: string; to: string }
  move: string
  caption: string
  // The caption without the leading move, for where the move is printed apart (the share image).
  detail: string
  traits: { key: keyof StyleTraits; label: string; value: number }[]
}

/** Everything the style card shows, in the language of the page (the profile, the image). */
export function styleCard(style: StyleArchetype, t: QuizText, locale: Locale): StyleCardModel {
  const { question, option, playedInGame } = signatureOf(style)
  const move = quizMove(question, option.san, locale)
  const short = t.card.positions[question.id as keyof QuizText['card']['positions']] ?? ''
  // The card may show the archetype's choice where the master played something else: then it
  // says what he played, so no one reads "10.Bxf6, Morphy" as Morphy's move.
  const caption = playedInGame
    ? format(t.card.caption, { move, credit: short })
    : format(t.card.captionOther, {
        credit: short,
        master: question.master,
        masterMove: quizMove(question, question.masterMove, locale),
        name: t.archetypes[style].name,
        move,
      })
  return {
    style,
    title: t.archetypes[style].title,
    champion: ARCHETYPE_CHAMPION[style],
    fen: question.fen,
    orientation: question.sideToMove === 'w' ? 'white' : 'black',
    arrow: { from: option.from, to: option.to },
    move,
    caption,
    detail: playedInGame ? format(t.card.detail, { credit: short }) : caption,
    traits: TRAIT_ORDER.map((key) => ({ key, label: t.card.traits[key], value: ARCHETYPE_TRAITS[style][key] })),
  }
}
