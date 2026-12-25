import { describe, expect, it } from 'vitest'
import { readAnswer } from '../assistant-stream'

const answer = { text: 'O motor prefere 5.b3.', origin: 'engine', quick: false, refusal: 'none', source: null, arrow: null, line: null, author: 'model' }

// The network cuts the text anywhere, in the middle of a line or of an accent.
function response(text: string, cuts: number[] = []): Response {
  const bytes = new TextEncoder().encode(text)
  const edges = [0, ...cuts, bytes.length]
  return new Response(
    new ReadableStream({
      start(controller) {
        edges.slice(1).forEach((end, i) => controller.enqueue(bytes.slice(edges[i], end)))
        controller.close()
      },
    }),
  )
}

const line = (value: object) => `${JSON.stringify(value)}\n`

describe('readAnswer', () => {
  it('shows what the engine knows and then returns the answer, wherever the network cuts', async () => {
    const text = line({ type: 'preview', text: '5.b3 está entre os melhores.', arrow: null }) + line({ type: 'answer', answer })
    for (const cut of [1, 45, 46, 47, 80]) {
      const previews: string[] = []
      expect(await readAnswer(response(text, [cut]), (preview) => previews.push(preview.text))).toEqual({ type: 'answer', answer })
      expect(previews).toEqual(['5.b3 está entre os melhores.'])
    }
  })

  it('passes the limit on, without an answer', async () => {
    expect(await readAnswer(response(line({ type: 'limit', text: 'Amanhã tem mais 10.' })), () => undefined)).toEqual({ type: 'limit', text: 'Amanhã tem mais 10.' })
  })

  it('fails when the API says so, or stops halfway', async () => {
    expect(await readAnswer(response(line({ type: 'error' })), () => undefined)).toEqual({ type: 'failed', tooFast: false })
    expect(await readAnswer(response(line({ type: 'preview', text: 'a', arrow: null })), () => undefined)).toEqual({ type: 'failed', tooFast: false })
    expect(await readAnswer(new Response(null, { status: 404 }), () => undefined)).toEqual({ type: 'failed', tooFast: false })
    expect(await readAnswer(new Response(null, { status: 429 }), () => undefined)).toEqual({ type: 'failed', tooFast: true })
  })
})
