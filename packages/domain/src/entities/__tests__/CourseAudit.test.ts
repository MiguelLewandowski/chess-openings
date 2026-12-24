import { describe, expect, it } from 'vitest'
import { COURSE_AUDIT_VERSION, auditedText, courseAuditProblem, type CourseAudit } from '../CourseAudit'

const audit: CourseAudit = {
  version: COURSE_AUDIT_VERSION,
  sha256: 'abc',
  auditedAt: '2026-12-24',
  engine: 'stockfish',
  players: '1200–1399',
  blocks: [],
  warnings: ['fim de linha'],
  moves: 10,
  worstLoss: 0.2,
}

describe('courseAuditProblem', () => {
  it('should allow a course whose audit matches and found nothing that blocks', () => {
    expect(courseAuditProblem(audit, 'abc')).toBeNull()
  })

  it('should refuse a missing, unreadable, old, outdated or failed audit', () => {
    expect(courseAuditProblem(null, 'abc')).toMatch(/ainda não foi conferido/)
    expect(courseAuditProblem({ blocks: 'x' }, 'abc')).toMatch(/não pôde ser lido/)
    expect(courseAuditProblem({ ...audit, version: 0 }, 'abc')).toMatch(/versão antiga/)
    expect(courseAuditProblem(audit, 'other')).toMatch(/mudou depois/)
    expect(courseAuditProblem({ ...audit, blocks: ['lição 1'] }, 'abc')).toMatch(/1 problema/)
  })

  it('should not see a change where only the line endings differ', () => {
    expect(auditedText(['1. e4\r\n\r\n', '1. d4'])).toBe(auditedText(['1. e4\n', '1. d4\n']))
  })
})
