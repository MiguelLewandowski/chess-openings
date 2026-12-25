// Where anyone writes to the house: data requests, course mistakes, anything else.
export const CONTACT_EMAIL = 'contato@casaphilidor.com'

export const MAX_PREVIEW_NOTE = 2000

export interface PreviewNote {
  course: string
  lesson: string
  // "4.Cf3", as the page shows it; null before the first move.
  move: string | null
  text: string
  link: string
}

// What the author of a draft would say in other words, for the administrator, who reads Portuguese.
// Plain text: whoever has the link writes it.
export function previewNoteEmail({ course, lesson, move, text, link }: PreviewNote): { subject: string; text: string } {
  // A line break in a header would start another one.
  const line = (value: string) => value.replace(/\s+/g, ' ').trim()
  return {
    subject: line(`Prévia de ${course}: ${lesson}`),
    text: [`Curso: ${course}\nLição: ${lesson}\nLance: ${move ? line(move) : 'antes do primeiro lance'}\nPágina: ${link}`, text.trim()].join('\n\n') + '\n',
  }
}
