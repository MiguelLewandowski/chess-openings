import { ApiProperty } from '@nestjs/swagger'
import { NotebookDto } from '../../progress/dto/notebook.dto'
import { ACCESS_MODES, COURSE_STATUSES, LANGUAGES, LESSON_PARTS, OPENING_STYLES, type AccessMode, type CourseStatus, type Language, type LessonPart, type LessonState, type OpeningStyle } from '@chess-openings/domain'

export class LessonSummaryDto {
  @ApiProperty() id: string
  @ApiProperty() title: string
  @ApiProperty() order: number
  @ApiProperty({
    nullable: true,
    example: '2...Cf6',
    description: "The opponent move that opens the lesson's branch of the trail; null when the lessons form a single branch.",
  })
  branch: string | null

  @ApiProperty({ required: false, enum: LESSON_PARTS, description: 'The part of the course. Only LINES is asked from memory, comes back for review and locks the next lesson of its branch; the others are played once.' })
  part?: LessonPart
}

const LESSON_STATES: LessonState[] = ['DONE', 'OPEN', 'LOCKED']

export class TrackLessonDto extends LessonSummaryDto {
  @ApiProperty({
    enum: LESSON_STATES,
    description: 'DONE: completed · OPEN: first of its branch, the lesson before it in the branch is done, or not a line · LOCKED: otherwise.',
  })
  state: LessonState

  @ApiProperty({ required: false, description: 'An offer for who is starting out: never suggested, never counted as missing.' })
  optional?: boolean
}

export class TrackBranchDto {
  @ApiProperty({ enum: LESSON_PARTS }) part: LessonPart

  @ApiProperty({ nullable: true, example: '2...Cf6', description: 'Null for the single branch of an opening without branches.' })
  branch: string | null

  @ApiProperty({ type: [TrackLessonDto], description: 'The lessons of the branch, in order.' }) lessons: TrackLessonDto[]
}

export class LessonTrackDto {
  @ApiProperty({ type: [TrackBranchDto], description: 'Branches in the order of their first lesson.' }) branches: TrackBranchDto[]

  @ApiProperty({ nullable: true, description: 'The lesson to suggest: the first one not done, in the course order when the course has a quick start, else branch by branch.' })
  nextLessonId: string | null
}

export class OpeningPathDto {
  @ApiProperty() id: string
  @ApiProperty({ example: 'Abertura do Bispo — Tático' }) name: string
  @ApiProperty({ example: 'abertura-do-bispo-tatico' }) slug: string
  @ApiProperty({ enum: OPENING_STYLES }) style: OpeningStyle
  @ApiProperty({ type: [LessonSummaryDto] }) lessons: LessonSummaryDto[]

  @ApiProperty({ type: [OpeningPathDto], description: 'The family paths, calmest first; empty for an opening without paths.' })
  paths: OpeningPathDto[]

  @ApiProperty({ nullable: true, enum: OPENING_STYLES, description: 'The path the logged-in student chose; null without a choice or a token.' })
  chosenStyle: OpeningStyle | null
}

export class CourseAccessDto {
  @ApiProperty({ enum: COURSE_STATUSES, description: 'DRAFT: only who opened its secret link (or holds the course) gets it at all.' })
  status: CourseStatus

  @ApiProperty({ enum: ACCESS_MODES, description: 'FREE: every lesson open · PAID: only the free sample without the course.' })
  mode: AccessMode

  @ApiProperty({ example: 2, description: 'In a paid course, the first lessons (by order) open to everyone.' })
  freeLessonCount: number

  @ApiProperty({ description: 'The logged-in student holds the course (code, admin or purchase).' })
  granted: boolean
}

export class OpeningResponseDto {
  @ApiProperty() id: string
  @ApiProperty() name: string
  @ApiProperty() slug: string
  @ApiProperty({ nullable: true, description: 'What the course promises, in one sentence.' }) description: string | null
  @ApiProperty({ nullable: true, description: 'Whom the course is for.' }) audience: string | null
  @ApiProperty({ type: [String], description: 'What the student takes from it: three lines, or none.' }) outcomes: string[]
  @ApiProperty({ example: { '1...d5': 53 }, description: "How often each branch's reply is played, in percent of the games; empty when nobody measured it." })
  replies: Record<string, number>

  @ApiProperty({ type: [String] }) styleTags: string[]
  @ApiProperty({ description: 'Tutorial: listed like an opening, but its lessons are never reviewed.' }) isTutorial: boolean
  @ApiProperty({ enum: LANGUAGES, description: 'The language the course is written in; its content is never translated.' })
  language: Language
  @ApiProperty({ nullable: true, description: 'Slug of the family this opening is a path of; null for an opening without paths.', example: 'abertura-do-bispo' })
  family: string | null

  @ApiProperty({ nullable: true, enum: OPENING_STYLES, description: 'Which path of the family; null for an opening without paths.' })
  style: OpeningStyle | null

  @ApiProperty({ type: [LessonSummaryDto] }) lessons: LessonSummaryDto[]

  @ApiProperty({ type: [OpeningPathDto], description: 'The family paths, calmest first; empty for an opening without paths.' })
  paths: OpeningPathDto[]

  @ApiProperty({ nullable: true, enum: OPENING_STYLES, description: 'The path the logged-in student chose; null without a choice or a token.' })
  chosenStyle: OpeningStyle | null

  @ApiProperty({ type: CourseAccessDto }) access: CourseAccessDto
}

export class OpeningStartDto {
  @ApiProperty({ enum: ['white', 'black'], description: 'The side the student plays.' }) color: 'white' | 'black'
  @ApiProperty({ type: [String], example: ['d4', 'd5', 'Bf4'], description: 'The moves from the initial position, in SAN.' }) line: string[]
}

export class LessonNoteDto {
  @ApiProperty() lessonId: string
  @ApiProperty({ description: 'What to do once the line is over, as the lesson closes its theory.' }) plan: string
  @ApiProperty({ description: 'The position where the plan applies: the end of the line.' }) fen: string
}

export class CoverMoveDto {
  @ApiProperty() id: string
  @ApiProperty({ example: 'Bc4' }) san: string
  @ApiProperty({ description: 'Position after the move.' }) fen: string
  @ApiProperty({ nullable: true }) parentId: string | null
  @ApiProperty() isOpponentResponse: boolean
}

export class OpeningCoverDto {
  @ApiProperty({ description: 'Id of the opening (for a family, of each path).' }) openingId: string
  @ApiProperty({ nullable: true, description: 'Position before the first move; null = the starting position.' })
  initialFen: string | null

  @ApiProperty({ description: "The line comes from the course's sheet: its last position is the cover." }) chosen: boolean

  @ApiProperty({ nullable: true, example: '2...Cf6', description: "The first lesson's branch: the cover stops right before it." })
  branch: string | null

  @ApiProperty({ type: [CoverMoveDto], description: "Main line of the first lesson's theory (first reply at every node)." })
  moves: CoverMoveDto[]
}

export class CourseAuthorDto {
  @ApiProperty() name: string
  @ApiProperty({ type: String, nullable: true, description: 'A small picture as a data: address.' }) photo: string | null
  @ApiProperty({ type: String, nullable: true }) bio: string | null
  @ApiProperty({ type: [String] }) links: string[]
}

export class CourseOfferDto {
  @ApiProperty({ type: CourseAuthorDto, nullable: true }) author: CourseAuthorDto | null
  @ApiProperty({ type: String, nullable: true, description: 'Where the course is sold, outside the app.' }) buyUrl: string | null
  @ApiProperty({ type: String, nullable: true, example: 'R$ 10' }) priceText: string | null
}

export class PriceNowDto {
  @ApiProperty({ example: 'USD' }) currency: 'USD'
  @ApiProperty({ example: 2000, description: "In the currency's smallest unit." }) amount: number
  @ApiProperty({ type: Number, nullable: true, description: 'During a presale, the price after it.' }) laterAmount: number | null
  @ApiProperty({ type: String, nullable: true, example: '2027-01-31', description: 'Last day of the presale price.' }) presaleEndsOn: string | null
  @ApiProperty({ type: String, nullable: true, example: '2027-03-15', description: 'The day the course is promised for; null once it is ready.' }) arrivesOn: string | null
}

export class OpeningDetailDto extends OpeningResponseDto {
  @ApiProperty({ type: LessonTrackDto, description: "The trail of the opening (a family's active path), with the logged-in student's progress." })
  track: LessonTrackDto

  @ApiProperty({ type: [LessonNoteDto], description: 'Plans of the lessons the logged-in student completed, in lesson order; empty without a token.' })
  notes: LessonNoteDto[]

  @ApiProperty({ type: NotebookDto, nullable: true, description: 'The board of pawns of the course, one per lesson, all at home without a token; null for a tutorial.' })
  notebook: NotebookDto | null

  @ApiProperty({ type: OpeningCoverDto, nullable: true, description: 'The line its cover shows; null for a tutorial or a paid course without a free sample.' })
  cover: OpeningCoverDto | null

  @ApiProperty({ type: CourseOfferDto, nullable: true, description: 'Who wrote the course and where it is sold; null for a house course.' })
  offer: CourseOfferDto | null

  @ApiProperty({ type: PriceNowDto, nullable: true, description: 'What the house charges today; null when this reader cannot buy the course here.' })
  price: PriceNowDto | null

  @ApiProperty({ type: Number, nullable: true, description: 'How long one of its lessons takes, on average; an estimate from what is in them.' })
  minutesPerLesson: number | null
}
