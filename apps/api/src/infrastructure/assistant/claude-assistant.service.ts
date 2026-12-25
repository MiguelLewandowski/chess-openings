import Anthropic from '@anthropic-ai/sdk'
import { Injectable, Logger } from '@nestjs/common'
import {
  ASSISTANT_ORIGINS,
  ASSISTANT_REFUSALS,
  type AssistantAssignment,
  type AssistantDraft,
  type AssistantOrigin,
  type AssistantRefusal,
  type ICreatorAssistant,
  type WrittenDraft,
} from '@chess-openings/domain'
import { getAnthropicApiKey, getAnthropicBaseUrl, getAssistantModel } from '../../common/env'
import { DRAFT_SCHEMA, answerLanguage, assistantInstructions } from './instructions'

// US$ per million tokens, which is also millionths of a dollar per token.
// Haiku costs five times this past 100 thousand tokens in a request; these have some 7 thousand.
const PRICES: Record<string, { input: number; output: number; cacheWrite: number; cacheRead: number }> = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
  'claude-sonnet-5-6': { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  'claude-opus-5-6': { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
}
// A model without a price here is counted as the dearest: the ceiling must never be passed in silence.
const DEAREST = PRICES['claude-opus-5-6']

// Room for the model to think at low effort before the few words of the answer.
const MAX_TOKENS = 3000

@Injectable()
export class ClaudeAssistantService implements ICreatorAssistant {
  private readonly logger = new Logger(ClaudeAssistantService.name)
  private client: Anthropic | null = null

  async write(assignment: AssistantAssignment): Promise<WrittenDraft> {
    const model = getAssistantModel()
    const response = await this.connect().messages.create(
      {
        model,
        max_tokens: MAX_TOKENS,
        system: [{ type: 'text', text: assistantInstructions(assignment.instructionsVersion), cache_control: { type: 'ephemeral' } }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: DRAFT_SCHEMA } },
        messages: [{ role: 'user', content: messageFor(assignment) }],
      },
      // The SDK would try again after a timeout, and the student would wait twice.
      { timeout: assignment.timeoutMs, maxRetries: 0 },
    )
    const costMicros = costOf(model, response.usage)
    // Declined, cut or out of format: paid for, and useless.
    if (response.stop_reason !== 'end_turn') {
      this.logger.warn(`The model stopped by ${response.stop_reason}.`)
      return { draft: null, costMicros }
    }
    const texts = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : []))
    return { draft: parseDraft(texts[texts.length - 1] ?? ''), costMicros }
  }

  private connect(): Anthropic {
    const apiKey = getAnthropicApiKey()
    if (!apiKey) throw new Error('The course assistant has no key.')
    return (this.client ??= new Anthropic({ apiKey, baseURL: getAnthropicBaseUrl() }))
  }
}

export function messageFor({ facts, language, revision }: AssistantAssignment): string {
  const parts = [facts, answerLanguage(language)]
  if (revision) {
    const reasons = revision.problems.map((problem) => `- ${problem.reason}`).join('\n')
    parts.push(`<revisao>\nSua resposta anterior foi: ${JSON.stringify(revision.draft)}\nO programa barrou por isto:\n${reasons}\nEscreva de novo, corrigindo só isso.\n</revisao>`)
  }
  return parts.join('\n')
}

export function costOf(model: string, usage: Pick<Anthropic.Usage, 'input_tokens' | 'output_tokens' | 'cache_creation_input_tokens' | 'cache_read_input_tokens'>): number {
  const price = PRICES[model] ?? DEAREST
  return Math.ceil(
    usage.input_tokens * price.input +
      usage.output_tokens * price.output +
      (usage.cache_creation_input_tokens ?? 0) * price.cacheWrite +
      (usage.cache_read_input_tokens ?? 0) * price.cacheRead,
  )
}

export function parseDraft(text: string): AssistantDraft | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const { refusal, answer, moves, sources, origin } = value as Record<string, unknown>
  if (typeof answer !== 'string' || !isRefusal(refusal) || !isOrigin(origin) || !Array.isArray(moves) || !Array.isArray(sources)) return null
  if (!moves.every((move): move is string => typeof move === 'string') || !sources.every(isSource)) return null
  return { refusal, answer: answer.trim(), moves, sources: sources.map(({ excerpt, proof }) => ({ excerpt, proof })), origin }
}

const isRefusal = (value: unknown): value is AssistantRefusal => (ASSISTANT_REFUSALS as readonly unknown[]).includes(value)
const isOrigin = (value: unknown): value is AssistantOrigin => (ASSISTANT_ORIGINS as readonly unknown[]).includes(value)

function isSource(value: unknown): value is AssistantDraft['sources'][number] {
  if (typeof value !== 'object' || value === null) return false
  const { excerpt, proof } = value as Record<string, unknown>
  return Number.isInteger(excerpt) && typeof proof === 'string'
}
