// Turns a visitor's address into an id that only lasts the day: the hash uses a random salt
// of that day, which is thrown away the next day, so yesterday's ids can no longer be
// recomputed from an address. The address itself is never stored.
export interface IVisitorHasher {
  hash(day: string, ip: string, userAgent: string): Promise<string>
}
