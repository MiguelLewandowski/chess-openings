// Turns a visitor's address into an id that only lasts the day: the hash uses a random salt
// of that day, which is thrown away the next day, so yesterday's ids can no longer be
// recomputed from an address. The address itself is never stored.
export interface VisitorHashes {
  // The browser of the day: salt + address + user agent.
  visitor: string
  // The address of the day: salt + address, to cap how many browsers one address counts.
  address: string
}

export interface IVisitorHasher {
  // null when the day can no longer get a salt (a newer day already has one): not counted.
  hash(day: string, ip: string, userAgent: string): Promise<VisitorHashes | null>
}
