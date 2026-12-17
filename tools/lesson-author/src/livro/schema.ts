import { z } from 'zod'
import type { Tutorial } from '../tutorial/pgn'

// A book (endgames, middlegame structures) is a JSON file with the same shape as a tutorial:
// lessons that start from a position (FEN), each with a demonstration and a practice. JSON and
// not TypeScript, so an agent can write a lesson without touching code.

const proof = z
  .object({
    mate: z.boolean().optional(),
    check: z.boolean().optional(),
    stalemate: z.boolean().optional(),
    attacks: z.array(z.string()).optional(),
    through: z.array(z.string()).optional(),
  })
  .strict()

const move = z
  .object({
    san: z.string().min(1),
    comment: z.string().optional(),
    arrows: z.array(z.string()).optional(),
    proof: proof.optional(),
  })
  .strict()

const step = z
  .object({
    accept: z.array(z.string().min(1)).min(1, 'accept precisa de pelo menos um lance'),
    comment: z.string().min(1),
    reply: move.optional(),
    proof: proof.optional(),
    engine: z.enum(['sound', 'best']).optional(),
  })
  .strict()

const lesson = z
  .object({
    title: z.string().min(1),
    orientation: z.enum(['white', 'black']).optional(),
    demo: z.object({ fen: z.string().min(1), moves: z.array(move).min(1) }).strict(),
    practice: z
      .object({
        title: z.string().min(1),
        fen: z.string().min(1),
        intro: z.string().min(1),
        opening: move.optional(),
        steps: z.array(step).min(1),
      })
      .strict(),
  })
  .strict()

const book = z.object({ studyName: z.string().min(1), lessons: z.array(lesson).min(1) }).strict()

export function parseBook(raw: unknown): Tutorial {
  const parsed = book.safeParse(raw)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    throw new Error(`Livro inválido:\n${issues.join('\n')}`)
  }
  return parsed.data
}
