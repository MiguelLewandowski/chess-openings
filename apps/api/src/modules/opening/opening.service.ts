import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaOpeningChoiceRepository } from '../../infrastructure/repositories/prisma-opening-choice.repository'
import { ProgressService } from '../progress/progress.service'
import {
  ChooseOpeningStyle,
  OPENING_STYLES,
  OpeningFamilyNotFoundError,
  OpeningStyleNotAvailableError,
  courseKeyOf,
  familyNameOf,
  lessonTrack,
  type AccessMode,
  type LessonSummary,
  type OpeningChoice,
  type OpeningDetail,
  type OpeningPathSummary,
  type OpeningStyle,
  type OpeningSummary,
  type Language,
} from '@chess-openings/domain'

const OPENING_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  styleTags: true,
  isTutorial: true,
  language: true,
  family: true,
  style: true,
  accessMode: true,
  freeLessonCount: true,
  lessons: { select: { id: true, title: true, order: true, branch: true }, orderBy: { order: 'asc' } },
} as const

interface OpeningRow {
  id: string
  name: string
  slug: string
  description: string | null
  styleTags: string[]
  isTutorial: boolean
  language: Language
  family: string | null
  style: OpeningStyle | null
  accessMode: AccessMode
  freeLessonCount: number
  lessons: LessonSummary[]
}

type Choices = Map<string, OpeningStyle>
// The courses the student holds an access to (see courseKeyOf).
type Owned = Set<string>

@Injectable()
export class OpeningService {
  private readonly chooseOpeningStyle: ChooseOpeningStyle

  constructor(
    private readonly prisma: PrismaService,
    private readonly progressService: ProgressService,
    choiceRepo: PrismaOpeningChoiceRepository,
  ) {
    this.chooseOpeningStyle = new ChooseOpeningStyle(choiceRepo)
  }

  // The paths of a family become one entry, where its first path stood in the list.
  async findAll(userId?: string): Promise<OpeningSummary[]> {
    const [openings, choices, owned] = await Promise.all([
      this.prisma.opening.findMany({
        select: OPENING_SELECT,
        // A tutorial (how the pieces move) is where a beginner starts, so it leads the catalog.
        orderBy: [{ isTutorial: 'desc' }, { name: 'asc' }],
      }),
      this.findChoices(userId),
      this.findOwned(userId),
    ])

    const families = new Map<string, OpeningRow[]>()
    for (const opening of openings) {
      if (opening.family) families.set(opening.family, [...(families.get(opening.family) ?? []), opening])
    }

    const summaries: OpeningSummary[] = []
    for (const opening of openings) {
      if (!opening.family) {
        summaries.push(plainSummary(opening, owned))
      } else if (families.get(opening.family)?.[0] === opening) {
        summaries.push(familySummary(opening.family, families.get(opening.family) ?? [], choices.get(opening.family) ?? null, owned))
      }
    }
    return summaries
  }

  // A family slug answers with the family entry; any other slug with that opening. Either way
  // with the trail of the opening it describes, and the student's progress on it.
  async findBySlug(slug: string, userId?: string): Promise<OpeningDetail> {
    const summary = await this.findSummaryBySlug(slug, userId)
    const completed = userId ? await this.progressService.findCompletedLessonIds(userId, summary.id) : []
    return { ...summary, track: lessonTrack(summary.lessons, completed) }
  }

  private async findSummaryBySlug(slug: string, userId?: string): Promise<OpeningSummary> {
    const [paths, choices, owned] = await Promise.all([
      this.prisma.opening.findMany({ where: { family: slug }, select: OPENING_SELECT }),
      this.findChoices(userId),
      this.findOwned(userId),
    ])
    if (paths.length > 0) return familySummary(slug, paths, choices.get(slug) ?? null, owned)

    const opening = await this.prisma.opening.findUnique({ where: { slug }, select: OPENING_SELECT })
    if (!opening) throw new NotFoundException(`Opening '${slug}' not found.`)
    if (!opening.family) return plainSummary(opening, owned)

    const sisters = await this.prisma.opening.findMany({ where: { family: opening.family }, select: OPENING_SELECT })
    return { ...plainSummary(opening, owned), paths: toPaths(sisters), chosenStyle: choices.get(opening.family) ?? null }
  }

  async choose(userId: string, family: string, style: OpeningStyle): Promise<OpeningChoice> {
    try {
      return await this.chooseOpeningStyle.execute({ userId, family, style })
    } catch (error) {
      if (error instanceof OpeningFamilyNotFoundError) throw new NotFoundException(error.message)
      if (error instanceof OpeningStyleNotAvailableError) throw new BadRequestException(error.message)
      throw error
    }
  }

  async delete(id: string): Promise<void> {
    const opening = await this.prisma.opening.findUnique({ where: { id } })
    if (!opening) throw new NotFoundException(`Opening '${id}' not found.`)
    await this.prisma.opening.delete({ where: { id } })
  }

  private async findOwned(userId?: string): Promise<Owned> {
    if (!userId) return new Set()
    const rows = await this.prisma.courseAccess.findMany({ where: { userId }, select: { course: true } })
    return new Set(rows.map((row) => row.course))
  }

  private async findChoices(userId?: string): Promise<Choices> {
    if (!userId) return new Map()
    const rows = await this.prisma.userOpeningChoice.findMany({ where: { userId }, select: { family: true, style: true } })
    return new Map(rows.map((row) => [row.family, row.style]))
  }
}

function plainSummary({ accessMode, freeLessonCount, ...opening }: OpeningRow, owned: Owned): OpeningSummary {
  return {
    ...opening,
    paths: [],
    chosenStyle: null,
    access: { mode: accessMode, freeLessonCount, granted: owned.has(courseKeyOf(opening)) },
  }
}

function toPaths(openings: OpeningRow[]): OpeningPathSummary[] {
  return openings
    .flatMap((o) => (o.style ? [{ id: o.id, name: o.name, slug: o.slug, style: o.style, lessons: o.lessons }] : []))
    .sort((a, b) => OPENING_STYLES.indexOf(a.style) - OPENING_STYLES.indexOf(b.style))
}

// Name and slug are the family's; the rest describes the active path: the chosen one or,
// without a (still valid) choice, the calmest.
function familySummary(family: string, openings: OpeningRow[], chosenStyle: OpeningStyle | null, owned: Owned): OpeningSummary {
  const paths = toPaths(openings)
  const active = paths.find((p) => p.style === chosenStyle) ?? paths[0]
  const opening = openings.find((o) => o.id === active?.id) ?? openings[0]
  return {
    ...plainSummary(opening, owned),
    name: familyNameOf(opening.name),
    slug: family,
    paths,
    chosenStyle: paths.some((p) => p.style === chosenStyle) ? chosenStyle : null,
  }
}
