// The part of a comment the lesson says out loud: whole sentences from its start, short enough to
// read in one breath. The rest waits under "Ver mais".
const VOICE_WORDS = 25

export interface CoachVoice {
  said: string
  // Whether the comment goes on after what is said.
  cut: boolean
}

// A sentence ends at its mark, before a capital, a number, a quote or the end of the text. The dot
// of a move number ("5. Cd5", "4... Cf6") ends nothing.
const SENTENCE =
  /[^\s][^]*?(?:(?<!(?:^|[\s(])\d{1,2}(?=[.…]+\s+(?:[KQRBNTDCAO]|[a-h][1-8x])))[.!?…]+["”»)]*(?=\s+["“«(¿¡]?[\p{Lu}\d]|\s*$)|$)/gu
// A sentence this short ("Xeque!", "As pretas rocam.") says little alone: the start of the next one joins it.
const LITTLE = 5

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length

// "e, ao sair de f3, ...": the comma after these words opens an aside, it closes nothing.
const OPEN_WORD = /\s(?:e|ou|mas|que|and|or|but|that|y|o|pero)$/iu
// What may be left for "Ver mais" after a comma: an afterthought, never the sentence's own verb.
const AFTERTHOUGHT =
  /^(?:e|mas|que|porque|pois|enquanto|onde|de onde|por onde|para onde|quando|já que|embora|com|sem|para|como|além de|mesmo|não|justamente|a casa|um dos|uma das|apoiad[oa]s?|\p{L}+ndo|and|but|because|while|where|when|since|although|with|without|so|which|not|y|pero|porque|pues|mientras|donde|cuando|aunque|con|sin)[\s,]/iu
// "Se as pretas tomam, ...", "Com uma torre só, ...": the main clause is still to come.
const OPENS_LATER =
  /^(?:se|quando|enquanto|depois|antes|ao|com|sem|para|em vez|como|embora|além|if|when|while|after|before|with|without|to|instead|although|once|si|cuando|mientras|después|al|con|sin|en vez|aunque)\s/iu
const AND = /^(?:e|and|y)\s/iu
// "dois motivos: protege o cavalo de c3": announcing two and saying one is worse than saying none.
const COUNTED = /\s(?:dois|duas|três|two|three|dos|tres)\s[^:]*:/iu

// Whether a sentence may stop at this comma and still say something complete.
function standsAlone(before: string, after: string): boolean {
  if (OPEN_WORD.test(before) || !AFTERTHOUGHT.test(after)) return false
  const turn = Math.max(before.lastIndexOf(':'), before.lastIndexOf(';'))
  const clause = before.slice(turn + 1).trim()
  // "...: o peão de d5, apoiado pela dama, ataca": what follows the colon has not said its verb yet.
  if (turn > 0 && wordCount(clause) < LITTLE) return false
  if (COUNTED.test(before) && !/\s(?:e|and|y)\s/iu.test(clause)) return false
  const [first, ...rest] = clause.split(/,\s*/)
  const opens = OPENS_LATER.test(first)
  if (opens && !rest.length) return false
  if (!AND.test(after)) return true
  // The "e" that closes a list ("não pode isto, não pode aquilo, e ...") cannot be left behind.
  const last = rest[rest.length - 1]
  const inList = !!last && !(opens && rest.length === 1) && !AFTERTHOUGHT.test(`${last} `)
  return !inList
}

// A sentence of its own too long to say stops at the last pause where it already stands alone.
function shorten(sentence: string, limit = VOICE_WORDS): string {
  let best = ''
  for (const pause of sentence.matchAll(/[:;,]|\s(?=(?:e|and|y)\s(?:o|a|os|as|the|el|la)\s)/gu)) {
    const before = sentence.slice(0, pause.index).trim()
    const after = sentence.slice(pause.index + 1).trim()
    if (wordCount(before) > limit) break
    if (wordCount(before) < 3) continue
    if (pause[0] === ',' && !standsAlone(before, after)) continue
    // Without a comma, "e o ..." may join two nouns as well as two sentences: only when nothing else serves.
    if (pause[0] === ' ' && (best || wordCount(before.split(',')[1] ?? '') < LITTLE || /,\s(?:só|only)\s/iu.test(before))) continue
    best = before
  }
  return best ? `${best}.` : sentence
}

export const sentencesOf = (text: string): string[] => (text.match(SENTENCE) ?? [text]).map((sentence) => sentence.trim())

export function coachVoice(comment: string): CoachVoice {
  const text = comment.replace(/\s+/g, ' ').trim()
  let said = ''
  for (const sentence of sentencesOf(text)) {
    const longer = said ? `${said} ${sentence}` : sentence
    if (wordCount(longer) <= VOICE_WORDS) {
      said = longer
      continue
    }
    const room = VOICE_WORDS - wordCount(said)
    const start = wordCount(said) < LITTLE ? shorten(sentence, room) : ''
    if (start && (!said || wordCount(start) <= room)) said = said ? `${said} ${start}` : start
    break
  }
  return { said, cut: said !== text }
}
