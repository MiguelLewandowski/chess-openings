import type { AssistantAnswer, AssistantPreview, Language } from '@chess-openings/domain'

export interface AssistantQuestion {
  exerciseId: string
  // From the exercise's first position to the one on the board, in SAN.
  moves: string[]
  question: string
  language: Language
  quick?: { cp: number; san: string[] }
}

export type AssistantOutcome =
  | { type: 'answer'; answer: AssistantAnswer }
  | { type: 'limit'; text: string }
  // tooFast: more than the API takes in a minute.
  | { type: 'failed'; tooFast: boolean }

type StreamLine = ({ type: 'preview' } & AssistantPreview) | { type: 'answer'; answer: AssistantAnswer } | { type: 'limit'; text: string } | { type: 'error' }

const FAILED: AssistantOutcome = { type: 'failed', tooFast: false }

// One JSON per line: what the engine knows comes first, the written answer some seconds later.
export async function readAnswer(res: Response, onPreview: (preview: AssistantPreview) => void): Promise<AssistantOutcome> {
  if (!res.ok || !res.body) return { type: 'failed', tooFast: res.status === 429 }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  for (;;) {
    const { done, value } = await reader.read()
    rest += value ?? ''
    const lines = rest.split('\n')
    rest = done ? '' : (lines.pop() ?? '')
    for (const line of lines) {
      if (!line.trim()) continue
      const message = JSON.parse(line) as StreamLine
      if (message.type === 'preview') onPreview({ text: message.text, arrow: message.arrow })
      else return message.type === 'error' ? FAILED : message
    }
    if (done) return FAILED
  }
}

export async function askAssistant(question: AssistantQuestion, onPreview: (preview: AssistantPreview) => void, signal: AbortSignal): Promise<AssistantOutcome> {
  try {
    const res = await fetch('/api/assistant/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(question), signal })
    return await readAnswer(res, onPreview)
  } catch {
    return FAILED
  }
}
