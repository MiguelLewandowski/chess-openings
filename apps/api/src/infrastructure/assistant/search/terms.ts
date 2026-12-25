import { foldText } from '@chess-openings/domain'

// Words -> search terms. The same folding runs on the class and on the question. The classes are in
// Portuguese; moves are kept in one spelling whatever letters they were written with.

// Function words and the fillers of speech: they say nothing about the subject.
const STOP_WORDS = new Set(
  foldText(
    'a o as os um uma uns umas de do da dos das em no na nos nas num numa por pelo pela pelos pelas para pra pro pras pros com sem sob sobre ate e ou mas nem que se ja so tambem muito muita muitos muitas mais menos tao tanto ' +
      'eu tu ele ela eles elas vos voce voces me te lhe lhes meu minha meus minhas seu sua seus suas dele dela deles delas nosso nossa isso isto aquilo esse essa esses essas este esta estes estas aquele aquela aqueles aquelas ' +
      'ser sou eh era foi fui sao somos sera seria fosse estar estao estou estava tava ta to tem ter tenho tinha tive teve temos havia ha haver vai vou vamos ir ia indo vem vir ' +
      'ne ai la ali aqui assim tipo entao bom bem cara gente pessoal enfim tal ok beleza sei sabe entendeu entende acho deixa coisa coisas negocio digamos dizer falar fala falo falou sim nao bastante meio ainda agora depois quando onde como qual quais quem porque cada todo toda todos todas outro outra outros outras mesmo mesma ' +
      'poder pode posso podem fazer faz faco fez fazendo dar dou deu dei dando ver vejo viu ve olha olhar ficar fica ficou querer quer quero quiser ' +
      'nessa nesse nisso nesta neste dessa desse disso desta deste daqui dai dali naquela naquele devem alguma algum algumas alguns qualquer sempre antes ' +
      'the an of is to and in on at it he she they we you my do does did what why how when if can should would mean means stop el los las del un una por que como cuando donde le lo su mi yo es son',
  ).split(' '),
)

// Light Portuguese stemmer: plural, gender, diminutives and the common verb endings.
export function stem(word: string): string {
  if (word.length < 4 || /\d/.test(word)) return word
  // A passed pawn is not something that passes.
  if (/^passad[oa]s?$/.test(word)) return 'passado'
  const trimmed = (text: string) => (text.length > 3 ? text.replace(/[aeoi]$/, '') : text).replace(/qu$/, 'c').replace(/gu$/, 'g')
  const singular = word
    .replace(/coes$/, 'cao')
    .replace(/oes$/, 'ao')
    .replace(/aes$/, 'ao')
    .replace(/([aeou])is$/, '$1l')
    .replace(/ns$/, 'm')
    .replace(/([rz])es$/, '$1')
    .replace(/s$/, '')
    .replace(/(?:zinh|inh)[ao]$/, '')
  const root =
    singular.length < 5
      ? singular
      : singular.replace(/(?:ariam|eriam|iriam|assem|essem|issem|avam|aram|eram|iram|arei|erei|irei|aria|eria|iria|ando|endo|indo|amos|emos|imos|asse|esse|isse|adas?|ados?|idas?|idos?|ava|ara|era|ira|aca?o|ou|ar|er|ir|am|em|ei|iu|eu)$/, '')
  return trimmed(root.length >= 3 ? root : singular)
}

const PIECE: Record<string, string> = { K: 'r', Q: 'd', N: 'c' }

// "Nf3", "Cf3", "Cxf3+" -> cf3 and its square.
function moveTerms(token: string): string[] | null {
  if (/^[oO0]-[oO0]-[oO0]$/.test(token)) return ['o-o-o', 'roc']
  if (/^[oO0]-[oO0]$/.test(token)) return ['o-o', 'roc']
  const match = /^([KQNRDTBC])?([a-h])?[1-8]?(x)?([a-h][1-8])(?:=[QRBNDTC])?[+#]?$/.exec(token)
  if (!match) return null
  const [, piece, file, takes, square] = match
  if (piece) return [(PIECE[piece] ?? piece.toLowerCase()) + square, square]
  return file && takes ? [`${file}x${square}`, square] : [square]
}

const TOKEN = /[Oo0]-[Oo0](?:-[Oo0])?|[A-Za-zÀ-ÿ]+(?:-[A-Za-zÀ-ÿ]+)*\d*(?:=[QRBNDTC])?[+#]?|\d+/g

// Each term with the place of its word in the text.
export function placedTerms(text: string): { term: string; index: number }[] {
  return [...text.matchAll(TOKEN)].flatMap(({ 0: token, index }) => {
    const move = moveTerms(token)
    if (move) return move.map((term) => ({ term, index }))
    return foldText(token)
      .replace(/[+#=]/g, '')
      .split('-')
      .filter((word) => word.length > 1 && !STOP_WORDS.has(word))
      .map((word) => ({ term: stem(word), index }))
  })
}

export const terms = (text: string): string[] => placedTerms(text).map(({ term }) => term)

const NAMED_MOVE: [RegExp, string][] = [
  [/\b(?:rei|king|rey) (?:(?:em|de|para|pra|por|toma|to|takes|on|a|en) )?([a-h][1-8])\b/g, 'R'],
  [/\b(?:dama|queen|reina) (?:(?:em|de|para|pra|por|toma|to|takes|on|a|en) )?([a-h][1-8])\b/g, 'D'],
  [/\b(?:torre|rook) (?:(?:em|de|para|pra|por|toma|to|takes|on|a|en) )?([a-h][1-8])\b/g, 'T'],
  [/\b(?:bispo|bishop|alfil) (?:(?:em|de|para|pra|por|toma|to|takes|on|a|en) )?([a-h][1-8])\b/g, 'B'],
  [/\b(?:cavalo|knight|caballo) (?:(?:em|de|para|pra|por|toma|to|takes|on|a|en) )?([a-h][1-8])\b/g, 'C'],
]

// "cavalo f3", typed, is the move the transcript writes as Cf3.
export function questionTerms(question: string): string[] {
  const plain = foldText(question)
  const named = NAMED_MOVE.flatMap(([pattern, letter]) => [...plain.matchAll(pattern)].map((match) => letter + match[1]))
  return [...new Set([...terms(question), ...named.flatMap((move) => moveTerms(move) ?? [])])]
}
