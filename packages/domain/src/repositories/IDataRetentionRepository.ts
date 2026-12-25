// Each one answers how many rows went.
export interface IDataRetentionRepository {
  deleteGuestsUnseenSince(date: Date): Promise<number>
  deletePasswordLinksBefore(date: Date): Promise<number>
  deleteReminderRecordsBefore(date: Date): Promise<number>
  // The buyers' e-mails of older sales whose product still opens no course. The orders stay.
  forgetUnlinkedBuyersBefore(date: Date): Promise<number>
  // The secrets behind the visitors' codes of the days before this one (YYYY-MM-DD, Brasília).
  deleteVisitorSaltsBefore(day: string): Promise<number>
}
