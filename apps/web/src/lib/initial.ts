// The letter inside the seal of a person's name. The first letter, not the first character: half an
// emoji is not a character at all, and the server and the browser would write it differently.
export function initialOf(name: string): string {
  const letter = name.match(/\p{L}/u)?.[0] ?? [...name.trim()][0] ?? ''
  return letter.toUpperCase()
}
