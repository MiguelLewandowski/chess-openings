export type ReminderLinkOutcome = 'off' | 'on' | 'invalid' | 'failed'

// A 400 means the API did not recognise the signed token: retrying will not help, the page
// points to the profile instead. Anything else may pass on a second try.
export function reminderLinkFailure(error: unknown): 'invalid' | 'failed' {
  return error instanceof Error && error.message.startsWith('API error 400') ? 'invalid' : 'failed'
}
