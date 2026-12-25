// The stable code the API sends with a refusal ("PRESALE_CHANGED"), out of the error apiFetch throws.
export function apiErrorCode(error: unknown): string | null {
  const body = error instanceof Error ? /^API error \d{3}: (\{[\s\S]*\})$/.exec(error.message)?.[1] : undefined
  if (!body) return null
  try {
    const { code } = JSON.parse(body) as { code?: unknown }
    return typeof code === 'string' ? code : null
  } catch {
    return null
  }
}
