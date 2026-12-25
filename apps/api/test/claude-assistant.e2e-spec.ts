import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { AssistantAssignment } from '@chess-openings/domain'
import { ClaudeAssistantService, costOf, parseDraft } from '../src/infrastructure/assistant/claude-assistant.service'

const DRAFT = { refusal: 'none', answer: 'b3 segura c4.', moves: ['b3'], sources: [], origin: 'engine' }
const ASSIGNMENT: AssistantAssignment = { instructionsVersion: 'v1', language: 'pt', facts: '<pergunta>por que b3?</pergunta>', timeoutMs: 5000 }

// A stand-in for the provider: the real SDK speaks to it, and nothing is paid.
describe('Claude assistant adapter', () => {
  const before = { key: process.env.ANTHROPIC_API_KEY, url: process.env.ANTHROPIC_BASE_URL, model: process.env.ASSISTANT_MODEL }
  const requests: Record<string, unknown>[] = []
  let server: Server
  let reply: { stop_reason: string; content: object[]; delayMs?: number }

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = ''
      req.on('data', (chunk) => (body += chunk))
      req.on('end', () => {
        requests.push(JSON.parse(body))
        const { delayMs = 0, ...rest } = reply
        setTimeout(() => {
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ id: 'msg', type: 'message', role: 'assistant', model: 'm', stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 2000 }, ...rest }))
        }, delayMs)
      })
    })
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
    process.env.ANTHROPIC_API_KEY = 'not-a-key'
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    delete process.env.ASSISTANT_MODEL
  })

  beforeEach(() => {
    requests.length = 0
    reply = { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: JSON.stringify(DRAFT) }] }
  })

  afterAll(async () => {
    for (const [name, value] of [['ANTHROPIC_API_KEY', before.key], ['ANTHROPIC_BASE_URL', before.url], ['ASSISTANT_MODEL', before.model]] as const) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
    server.closeAllConnections()
    await new Promise((done) => server.close(done))
  })

  it('asks for the format, keeps the instructions in the cache and counts the cost', async () => {
    const written = await new ClaudeAssistantService().write(ASSIGNMENT)
    expect(written).toEqual({ draft: DRAFT, costMicros: 1000 * 2 + 100 * 10 + 200 })
    expect(requests).toHaveLength(1)
    expect(requests[0]).toMatchObject({
      model: 'claude-sonnet-5-6',
      system: [{ type: 'text', cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'low', format: { type: 'json_schema' } },
      messages: [{ role: 'user', content: expect.stringContaining('português') }],
    })
    // Rejected by the current models.
    for (const field of ['temperature', 'top_p', 'thinking', 'tool_choice']) expect(requests[0]).not.toHaveProperty(field)
  })

  it('sends the held draft back with the reasons', async () => {
    await new ClaudeAssistantService().write({ ...ASSIGNMENT, language: 'en', revision: { draft: { ...DRAFT, refusal: 'none', origin: 'engine' }, problems: [{ rule: 'size', reason: 'Longa demais.' }] } })
    const [{ content }] = requests[0].messages as { content: string }[]
    expect(content).toContain('Longa demais.')
    expect(content).toContain('inglês')
  })

  it.each(['refusal', 'max_tokens', 'schema_enforcement_failed'])('has no draft, but a cost, when the model stops by %s', async (stop_reason) => {
    reply.stop_reason = stop_reason
    expect(await new ClaudeAssistantService().write(ASSIGNMENT)).toEqual({ draft: null, costMicros: 3200 })
  })

  it('gives up at the time limit, without trying again', async () => {
    reply.delayMs = 1500
    await expect(new ClaudeAssistantService().write({ ...ASSIGNMENT, timeoutMs: 200 })).rejects.toThrow()
    expect(requests).toHaveLength(1)
  })

  it('refuses a draft out of format', () => {
    expect(parseDraft('not json')).toBeNull()
    expect(parseDraft(JSON.stringify({ ...DRAFT, origin: 'heart' }))).toBeNull()
    expect(parseDraft(JSON.stringify({ ...DRAFT, sources: [{ excerpt: '1', proof: 'x' }] }))).toBeNull()
  })

  it('counts a model it has no price for as the dearest', () => {
    const usage = { input_tokens: 10, output_tokens: 0, cache_creation_input_tokens: null, cache_read_input_tokens: null }
    expect(costOf('claude-of-tomorrow', usage)).toBe(40)
  })
})
