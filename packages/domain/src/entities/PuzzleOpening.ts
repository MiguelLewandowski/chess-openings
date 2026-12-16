// The Lichess puzzle database tags a puzzle that starts before move 20 with its opening, in
// English with underscores ("Italian_Game Italian_Game_Classical_Variation": the family, then
// the variation). Course names here are free text in Portuguese, English or Spanish, so the bridge
// is a table of name patterns. Matching the whole family, not the first word of the name: "Defesa
// Siciliana" by its first word would match every defense in the database.
const OPENINGS: { pattern: RegExp; tags: string[] }[] = [
  { pattern: /\bbispo\b|bishop|alfil/, tags: ['Bishops_Opening'] },
  { pattern: /caro.?kann/, tags: ['Caro-Kann_Defense'] },
  { pattern: /frances|french/, tags: ['French_Defense'] },
  { pattern: /italian|giuoco/, tags: ['Italian_Game'] },
  { pattern: /sicilian/, tags: ['Sicilian_Defense'] },
  { pattern: /espanhol|espanol|ruy lopez|spanish/, tags: ['Ruy_Lopez'] },
  { pattern: /escoces|scotch/, tags: ['Scotch_Game'] },
  { pattern: /escandinav|scandinavian/, tags: ['Scandinavian_Defense'] },
  { pattern: /vien|vienna/, tags: ['Vienna_Game'] },
  {
    pattern: /londres|london/,
    tags: ['London_System', 'Queens_Pawn_Game_London_System', 'Queens_Pawn_Game_Accelerated_London_System', 'Indian_Defense_London_System'],
  },
  { pattern: /gambito d[ae] dama|queen'?s gambit/, tags: ['Queens_Gambit_Declined', 'Queens_Gambit_Accepted'] },
  { pattern: /gambito d[eo]l? rei|gambito de rey|king'?s gambit/, tags: ['Kings_Gambit', 'Kings_Gambit_Accepted', 'Kings_Gambit_Declined'] },
  { pattern: /ingles|english/, tags: ['English_Opening'] },
  { pattern: /philidor/, tags: ['Philidor_Defense'] },
  { pattern: /petrov|petroff|russ[ao]|russian/, tags: ['Russian_Game', 'Petrovs_Defense'] },
  { pattern: /quatro cavalos|cuatro caballos|four knights/, tags: ['Four_Knights_Game'] },
  { pattern: /\bpirc\b/, tags: ['Pirc_Defense'] },
  { pattern: /eslava|slav/, tags: ['Slav_Defense', 'Semi-Slav_Defense'] },
  { pattern: /india do rei|india de rey|king'?s indian/, tags: ['Kings_Indian_Defense'] },
  { pattern: /nimzo.?india/, tags: ['Nimzo-Indian_Defense'] },
  { pattern: /alekhine/, tags: ['Alekhine_Defense'] },
  { pattern: /holandes|dutch/, tags: ['Dutch_Defense'] },
  { pattern: /jobava/, tags: ['Rapport-Jobava_System'] },
  { pattern: /\bcolle\b/, tags: ['Queens_Pawn_Game_Colle_System'] },
]

function normalize(name: string): string {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

// The Lichess opening tags of a course, by its name. Empty when no family matches (a tutorial,
// or an opening the table does not know yet).
export function lichessOpeningTags(openingName: string): string[] {
  const name = normalize(openingName)
  const tags = OPENINGS.filter((o) => o.pattern.test(name)).flatMap((o) => o.tags)
  return [...new Set(tags)]
}
