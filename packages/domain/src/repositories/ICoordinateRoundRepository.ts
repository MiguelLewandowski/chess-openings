import type { CoordinateXpEntry } from '../entities/CoordinateDrill'

export interface ICoordinateRoundRepository {
  // The XP the student's coordinate rounds paid since `since` (for the daily cap).
  xpSince(userId: string, since: Date): Promise<CoordinateXpEntry[]>
}
