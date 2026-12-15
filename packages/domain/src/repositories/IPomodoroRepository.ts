export interface IPomodoroRepository {
  // Practice runs the user finished between the two instants.
  countPracticesBetween(userId: string, from: Date, to: Date): Promise<number>
  // A focus already paid covers part of these minutes.
  hasCountedOverlap(userId: string, from: Date, to: Date): Promise<boolean>
}
