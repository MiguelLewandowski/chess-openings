import {
  ASSISTANT_QUESTIONS_PER_DAY,
  ASSISTANT_QUESTIONS_PER_MONTH,
  balanceOf,
  priceOf,
  verdictOf,
  type AssistantRefusal,
  type BalanceWord,
  type JudgedMove,
  type MoveVerdict,
  type Side,
} from './CourseAssistant'
import type { Language } from './Language'

// Every sentence the assistant says without the model.
interface Phrases {
  refusals: Record<Exclude<AssistantRefusal, 'none'>, string>
  dayLimit: string
  monthLimit: string
  notWritten: string
  notFound: string
  closest: string
  sameSubject: string
  searching: string
  sides: Record<Side, string>
  verdicts: Record<MoveVerdict, string>
  balance: (side: string, word: BalanceWord) => string
  prefers: (move: string) => string
  onlyThisMove: (move: string) => string
  // The move the student named, when the engine agrees and when it does not.
  agrees: (move: string) => string
  judged: (move: string, verdict: string) => string
  line: (moves: string) => string
  lineWith: (moves: string, balance: string) => string
  impossible: (move: string) => string
}

const PHRASES: Record<Language, Phrases> = {
  pt: {
    refusals: {
      off_topic: 'Aqui a conversa é só sobre xadrez e sobre o curso.',
      person: 'Sobre pessoas não dou opinião. Sobre a posição, pode perguntar.',
      identity: 'Sou o assistente do curso, não o professor. Explico com base nas aulas e no motor.',
      order: 'Isso eu não faço. Pergunte sobre a posição.',
    },
    dayLimit: `Amanhã tem mais ${ASSISTANT_QUESTIONS_PER_DAY}.`,
    monthLimit: `Você já fez as ${ASSISTANT_QUESTIONS_PER_MONTH} perguntas deste mês. No dia 1º tem mais.`,
    notWritten: 'Não consegui escrever a resposta agora.',
    notFound: 'Não achei isso nas aulas.',
    closest: 'O mais perto que achei nas aulas é este ponto.',
    sameSubject: 'As aulas falam disso neste ponto.',
    searching: 'Procurando nas aulas.',
    sides: { w: 'brancas', b: 'pretas' },
    verdicts: { best: 'tão bom quanto o melhor', fine: 'jogável, um pouco pior', worse: 'pior, custa caro', mistake: 'um erro', blunder: 'um erro grave' },
    balance: (side, word) => ({ equal: 'jogo igual', slight: `${side} um pouco melhor`, better: `${side} melhor`, winning: `${side} ganhando`, mate: `mate das ${side}` })[word],
    prefers: (move) => `O motor prefere ${move}.`,
    onlyThisMove: (move) => `Do motor só tenho o lance desta posição: ${move}.`,
    agrees: (move) => `${move} está entre os melhores para o motor.`,
    judged: (move, verdict) => `${move} é ${verdict}.`,
    line: (moves) => `A linha segue ${moves}.`,
    lineWith: (moves, balance) => `A linha segue ${moves}, com ${balance}.`,
    impossible: (move) => `"${move}" não é um lance possível aqui.`,
  },
  en: {
    refusals: {
      off_topic: 'This is only about chess and the course.',
      person: 'I give no opinion about people. Ask me about the position.',
      identity: 'I am the course assistant, not the teacher. I explain from the classes and the engine.',
      order: 'I cannot do that. Ask me about the position.',
    },
    dayLimit: `You get ${ASSISTANT_QUESTIONS_PER_DAY} more tomorrow.`,
    monthLimit: `You have asked this month's ${ASSISTANT_QUESTIONS_PER_MONTH} questions. You get more on the 1st.`,
    notWritten: 'I could not write the answer now.',
    notFound: 'I did not find this in the classes.',
    closest: 'The closest I found in the classes is this point.',
    sameSubject: 'The classes talk about this here.',
    searching: 'Looking in the classes.',
    sides: { w: 'White', b: 'Black' },
    verdicts: { best: 'as good as the best', fine: 'playable, a little worse', worse: 'worse, it costs you', mistake: 'a mistake', blunder: 'a serious mistake' },
    balance: (side, word) => ({ equal: 'an equal game', slight: `${side} slightly better`, better: `${side} better`, winning: `${side} winning`, mate: `mate for ${side}` })[word],
    prefers: (move) => `The engine prefers ${move}.`,
    onlyThisMove: (move) => `All I have from the engine is the move in this position: ${move}.`,
    agrees: (move) => `${move} is among the engine's best.`,
    judged: (move, verdict) => `${move} is ${verdict}.`,
    line: (moves) => `The line goes ${moves}.`,
    lineWith: (moves, balance) => `The line goes ${moves}, with ${balance}.`,
    impossible: (move) => `"${move}" is not a possible move here.`,
  },
  es: {
    refusals: {
      off_topic: 'Aquí hablamos solo de ajedrez y del curso.',
      person: 'No doy opinión sobre personas. Pregunta sobre la posición.',
      identity: 'Soy el asistente del curso, no el profesor. Explico con las clases y con el motor.',
      order: 'Eso no lo hago. Pregunta sobre la posición.',
    },
    dayLimit: `Mañana tienes ${ASSISTANT_QUESTIONS_PER_DAY} más.`,
    monthLimit: `Ya hiciste las ${ASSISTANT_QUESTIONS_PER_MONTH} preguntas de este mes. El día 1 tienes más.`,
    notWritten: 'No pude escribir la respuesta ahora.',
    notFound: 'No encontré esto en las clases.',
    closest: 'Lo más cercano que encontré en las clases es este punto.',
    sameSubject: 'Las clases hablan de esto en este punto.',
    searching: 'Buscando en las clases.',
    sides: { w: 'blancas', b: 'negras' },
    verdicts: { best: 'tan bueno como el mejor', fine: 'jugable, un poco peor', worse: 'peor, cuesta caro', mistake: 'un error', blunder: 'un error grave' },
    balance: (side, word) => ({ equal: 'juego igual', slight: `${side} un poco mejor`, better: `${side} mejor`, winning: `${side} ganando`, mate: `mate de las ${side}` })[word],
    prefers: (move) => `El motor prefiere ${move}.`,
    onlyThisMove: (move) => `Del motor solo tengo la jugada de esta posición: ${move}.`,
    agrees: (move) => `${move} está entre las mejores para el motor.`,
    judged: (move, verdict) => `${move} es ${verdict}.`,
    line: (moves) => `La línea sigue ${moves}.`,
    lineWith: (moves, balance) => `La línea sigue ${moves}, con ${balance}.`,
    impossible: (move) => `"${move}" no es una jugada posible aquí.`,
  },
}

export const assistantPhrases = (language: Language): Phrases => PHRASES[language]

export function balanceText(cp: number, language: Language): string {
  const { side, word } = balanceOf(cp)
  const phrases = PHRASES[language]
  return phrases.balance(phrases.sides[side], word)
}

export const verdictText = (move: JudgedMove, language: Language): string => PHRASES[language].verdicts[verdictOf(priceOf(move))]
