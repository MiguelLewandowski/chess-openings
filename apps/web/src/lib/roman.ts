const NUMERALS: [number, string][] = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
]

// The menu numbers its chapters like a book's contents. Only small numbers occur here.
export function toRoman(value: number): string {
  let rest = value
  let out = ''
  for (const [amount, letters] of NUMERALS) {
    while (rest >= amount) {
      out += letters
      rest -= amount
    }
  }
  return out
}
