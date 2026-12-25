import { assistantIsOn, assistantMonth, type IAssistantUsageRepository } from '@chess-openings/domain'
import { getAnthropicApiKey } from '../../common/env'

// Whether the lessons of a course show its assistant now. Without the key nothing is even read.
export async function offersAssistant(usage: IAssistantUsageRepository, course: string): Promise<boolean> {
  if (getAnthropicApiKey() === null) return false
  const settings = await usage.settings(course)
  return settings !== null && settings.enabled && assistantIsOn(settings, await usage.spentInMonth(course, assistantMonth(new Date())))
}
