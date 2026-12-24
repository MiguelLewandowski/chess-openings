// The result of checking a course's chess (`pnpm lessons:audit`), saved next to its PGN. The
// engine only runs where the course is written; whoever imports it just reads this file. The
// hash ties the result to the exact text that was checked.

// Bumped when a rule changes: a course checked by older rules has to be checked again.
export const COURSE_AUDIT_VERSION = 1

export interface CourseAudit {
  version: number
  // SHA-256 of auditedText(files).
  sha256: string
  auditedAt: string
  engine: string
  // The players the statistics come from ("1200–1399").
  players: string
  // Each one keeps the course from being imported.
  blocks: string[]
  // For a person to read; they block nothing.
  warnings: string[]
  // Moves of the student that were checked, and the worst of them in pawns.
  moves: number
  worstLoss: number
}

// The text of a course, from its PGN files in order. Line endings and outer blank lines are not
// content.
export const auditedText = (files: string[]): string => files.map((pgn) => pgn.replace(/\r\n/g, '\n').trim()).join('\n\n')

// Why a course may not be imported, or null when its audit allows it. `audit` is the parsed
// file, null when there is none.
export function courseAuditProblem(audit: unknown, sha256: string): string | null {
  if (audit === null) return 'o xadrez deste curso ainda não foi conferido'
  if (!isCourseAudit(audit)) return 'o arquivo de conferência não pôde ser lido'
  if (audit.version !== COURSE_AUDIT_VERSION) return 'a conferência é de uma versão antiga das regras'
  if (audit.sha256 !== sha256) return 'o PGN mudou depois da conferência'
  if (audit.blocks.length > 0) return `a conferência achou ${audit.blocks.length} problema(s) que impedem a importação`
  return null
}

function isCourseAudit(value: unknown): value is CourseAudit {
  if (typeof value !== 'object' || value === null) return false
  const { version, sha256, blocks } = value as Record<string, unknown>
  return typeof version === 'number' && typeof sha256 === 'string' && Array.isArray(blocks)
}

// Where the result lives: "curso.pgn" -> "curso.conferencia.json" (the first file, when the
// course has several).
export const courseAuditPath = (pgnFile: string): string => pgnFile.replace(/\.pgn$/i, '') + '.conferencia.json'
