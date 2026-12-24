import { create } from 'zustand'
import type { DrawShape } from 'chessground/draw'
import type { SquareMention } from '@/lib/comment-squares'

type Mention = Pick<SquareMention, 'kind' | 'squares'>

// UI state shared by the comment and the board beside it: which squares the comments on screen
// cite (each text registers its own, under its id) and which one the student points at in the
// text. The board reads it to draw its highlights; nothing here is lesson state.
interface CommentSquaresState {
  sources: Record<string, Mention[]>
  focused: { source: string; squares: string[] } | null
  // What the demonstration draws on the board: only what the sentence on the page is about. Null
  // while a piece is still moving, when the board shows nothing but the move.
  drawing: DrawShape[] | null
  show: (source: string, mentions: Mention[]) => void
  hide: (source: string) => void
  focus: (source: string, squares: string[]) => void
  blur: (source: string) => void
  draw: (drawing: DrawShape[] | null) => void
}

export const useCommentSquares = create<CommentSquaresState>((set) => ({
  sources: {},
  focused: null,
  drawing: null,
  show: (source, mentions) => set((s) => ({ sources: { ...s.sources, [source]: mentions } })),
  hide: (source) =>
    set((s) => {
      const sources = { ...s.sources }
      delete sources[source]
      return { sources, focused: s.focused?.source === source ? null : s.focused }
    }),
  focus: (source, squares) => set({ focused: { source, squares } }),
  blur: (source) => set((s) => (s.focused?.source === source ? { focused: null } : s)),
  draw: (drawing) => set({ drawing }),
}))

export function allMentions(sources: Record<string, Mention[]>): Mention[] {
  return Object.values(sources).flat()
}
