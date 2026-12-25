import { ApiProperty } from '@nestjs/swagger'
import { LANGUAGES, type Language, type LessonPawn, type Notebook, type PawnCount, type PawnRank, type PawnWalkedToday, type StudyDayReport } from '@chess-openings/domain'

const RANKS: PawnRank[] = [2, 4, 5, 6, 7, 8]

class LessonPawnDto implements LessonPawn {
  @ApiProperty() lessonId: string
  @ApiProperty() title: string
  @ApiProperty() order: number
  @ApiProperty({ enum: RANKS, description: '2 at home (never played), 4 to 7 on the way, 8 a queen.' }) rank: PawnRank
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) nextReview: string | null
  @ApiProperty({ description: 'Its line is in the review queue now.' }) due: boolean
  @ApiProperty({ enum: RANKS, nullable: true, description: 'Where remembering the line today takes the pawn; its own square when the review only holds it. Null when not due.' })
  litSquare: PawnRank | null
  @ApiProperty() canWalk: boolean
}

class PawnCountDto implements PawnCount {
  @ApiProperty() queens: number
  @ApiProperty() onTheWay: number
  @ApiProperty() canWalk: number
}

export class NotebookDto implements Notebook {
  @ApiProperty() openingId: string
  @ApiProperty() slug: string
  @ApiProperty({ description: 'The name of the course; of the family for a path of one.' }) name: string
  @ApiProperty({ enum: LANGUAGES }) language: Language
  @ApiProperty({ enum: ['white', 'black'], description: 'The side the student plays.' }) side: 'white' | 'black'
  @ApiProperty({ type: [LessonPawnDto], description: 'One per lesson, in order.' }) pawns: LessonPawnDto[]
  @ApiProperty({ type: PawnCountDto }) count: PawnCountDto
}

class PawnWalkedTodayDto implements PawnWalkedToday {
  @ApiProperty() lessonId: string
  @ApiProperty() title: string
  @ApiProperty() order: number
  @ApiProperty() slug: string
  @ApiProperty() name: string
  @ApiProperty({ enum: LANGUAGES }) language: Language
  @ApiProperty({ enum: ['white', 'black'] }) side: 'white' | 'black'
  @ApiProperty({ enum: RANKS, description: 'Where the pawn stood when the day began.' }) from: PawnRank
  @ApiProperty({ enum: RANKS }) to: PawnRank
}

export class StudyDayReportDto implements StudyDayReport {
  @ApiProperty({ type: [PawnWalkedTodayDto], description: 'The pawns that moved today, in the order they were played.' }) walks: PawnWalkedTodayDto[]
  @ApiProperty({ description: 'Lines, cards and moves of the repertoire that come back tomorrow, besides what is still due.' }) backTomorrow: number
  @ApiProperty({ type: Object, description: 'The moves chosen outside any course: how many are due now and when the next one after them is.' }) ownMoves: StudyDayReport['ownMoves']
}
