import { positionsAlong } from '../../src/infrastructure/assistant/board'
import { ChessWrapper } from '../../src/infrastructure/chess'

// The classes of "Professor Exemplo", who does not exist: every text here was written for the test.

const boardAfter = (line: string): string => positionsAlong(ChessWrapper.STARTING_FEN, line.split(' ')).pop() ?? ''

const COLLE = 'd4 d5 Nf3 Nf6 e3 e6 Bd3 c5'
const CASTLED = `${COLLE} b3 Nc6 O-O Bd6 Bb2 O-O`
const EXCHANGED = `${COLLE} b3 cxd4 exd4 Nc6 O-O Bd6`
const FRENCH = 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6'
const RUY = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O'
const LONDON = 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6'

const excerpt = (id: string, title: string, text: string, ...lines: string[]) => ({ id, title, text, boards: lines.map(boardAfter) })

// Talk that says nothing about the subject, to make an excerpt long.
const SMALL_TALK = 'Então pessoal vamos com calma aqui porque muita gente me pergunta isso toda semana e eu gosto de explicar devagar para ninguém ficar perdido no caminho. '

export const LONG_ANSWER = 'O garfo de cavalo em c7 ataca a torre e o rei ao mesmo tempo, e as pretas perdem a qualidade.'

export const LECTURES = [
  excerpt('colle-plano', 'Colle: a ideia', 'A formação é sempre a mesma: peão em d4, cavalo em f3, peão em e3 e bispo em d3. A ideia do sistema é se desenvolver sem pressa e só depois empurrar no centro.', 'd4 d5 Nf3 Nf6 e3 e6 Bd3'),
  excerpt('colle-bispo', 'Colle: o bispo da dama', 'Com b3 o bispo vai para b2 e passa a olhar a diagonal grande inteira. Era a peça mais fechada do time e vira a mais perigosa.', `${COLLE} b3`, CASTLED),
  excerpt('colle-ne5', 'Colle: cavalo no centro', 'O salto Ne5 é o começo de tudo: o cavalo fica plantado, a dama sai para f3 e a torre passa pela terceira fila apontando para o roque preto.', `${CASTLED} Ne5`),
  excerpt('colle-captura', 'Colle: quando ele toma em d4', 'Se o preto toma em d4, nós tomamos com o peão de e3. A coluna fica aberta para a torre e o bispo de c1 respira.', EXCHANGED),
  excerpt('colle-h7', 'Colle: o presente grego', 'O sacrifício em h7 funciona quando o cavalo chega a g5 com xeque e a dama entra em h5. Conte as peças que defendem antes de entregar o bispo.', `${CASTLED} Nbd2 Qe7`),
  excerpt('isolado', 'Peão isolado', 'O peão isolado de d4 dá espaço e casas para os cavalos, mas no final ele vira alvo. Quem tem o isolado quer ataque; quem joga contra quer trocar as peças leves.', 'd4 d5 c4 e6 Nc3 c5 cxd5 exd5 dxc5'),
  excerpt('colgantes', 'Peões colgantes', 'Os peões colgantes de c4 e d4 andam juntos. Um deles precisa avançar na hora certa, senão os dois ficam parados e viram alvo das torres.'),
  excerpt('passado', 'Peão passado', 'Peão passado tem que ser empurrado com a torre atrás dele. Se o rei inimigo está longe, ele vale uma peça.'),
  excerpt('francesa-c3', 'Francesa: a corrente', 'Na francesa do avanço o peão de c3 segura d4. A dama preta em b6 pressiona d4 e b2 ao mesmo tempo, então não corra com o bispo de c1.', FRENCH),
  excerpt('francesa-bispo', 'Francesa: o bispo ruim', 'O bispo das casas brancas das pretas fica trancado atrás de e6. Trocar esse bispo resolve metade dos problemas da francesa.', 'e4 e6 d4 d5 Nc3 Bb4'),
  excerpt('espanhola-a6', 'Espanhola: a pergunta', 'Com a6 as pretas perguntam ao bispo o que ele quer. Recuar para a4 mantém a pressão sobre o cavalo de c6.', 'e4 e5 Nf3 Nc6 Bb5 a6'),
  excerpt('espanhola-e4', 'Espanhola: a isca', 'Tomar o peão de e4 depois do roque é possível, mas a torre em e1 recupera tudo e ainda abre o centro contra o rei parado.', RUY),
  excerpt('londres-bispo', 'Londres: bispo cedo', 'No sistema Londres o bispo sai para f4 antes de fechar com e3. Assim ele nunca fica preso dentro da própria formação.', LONDON),
  excerpt('londres-db6', 'Londres: dama em b6', 'Quando a dama preta ataca b2 no Londres, a dama branca vai para b3 e oferece a troca. Quem troca primeiro abre a coluna para o outro.', `${LONDON} Nd2 Qb6`),
  excerpt('iniciante', 'Como estudar', 'Para quem está começando, metade do tempo de treino é tática. Resolva poucos problemas por dia, mas vá até o fim da conta em cada um.'),
  excerpt('derrotas', 'Aprender com derrotas', 'Analise primeiro as partidas que você perdeu. Escreva o que pensou em cada momento e só depois ligue o computador.'),
  excerpt('final-rei', 'Rei no final', 'No final o rei vira peça de ataque. Leve o rei para o centro assim que as damas saírem do tabuleiro.'),
  excerpt('vantagem', 'Com uma peça a mais', 'Com vantagem de material troque peças, não peões. Cada troca deixa a sua peça extra mais forte.'),
  excerpt('pendurar', 'Parar de pendurar', 'Antes de soltar o lance, conte quantas peças atacam e quantas defendem a casa. Esse descuido decide a maioria das partidas de quem está no início.'),
  excerpt('longo', 'Respondendo perguntas', `${SMALL_TALK.repeat(6)}${LONG_ANSWER} ${SMALL_TALK.repeat(4)}`),
]

export interface AskedQuestion {
  question: string
  line?: string
  right: string[]
}

// Written as a student would, never with the sentence of the class.
export const QUESTIONS: AskedQuestion[] = [
  { question: 'qual é o plano das brancas aqui?', line: 'd4 d5 Nf3 Nf6 e3 e6 Bd3', right: ['colle-plano'] },
  { question: 'como eu tiro o bispo de c1 da prisão?', line: COLLE, right: ['colle-bispo'] },
  { question: 'o que faço depois de colocar o cavalo em e5?', line: `${CASTLED} Ne5`, right: ['colle-ne5'] },
  { question: 'por que tomar com o peão de e3 e não com o cavalo?', line: EXCHANGED, right: ['colle-captura'] },
  { question: 'quando dá para entregar o bispo em h7?', line: CASTLED, right: ['colle-h7'] },
  { question: 'como eu ataco o rei dele depois do roque?', line: CASTLED, right: ['colle-ne5', 'colle-h7'] },
  { question: 'meu peão de d4 ficou sozinho, isso é ruim?', right: ['isolado'] },
  { question: 'o que são peões pendentes?', right: ['colgantes'] },
  { question: 'como uso um peão passado?', right: ['passado'] },
  { question: 'por que a dama dele foi para b6?', line: FRENCH, right: ['francesa-c3'] },
  { question: 'por que falam que o bispo da francesa é ruim?', right: ['francesa-bispo'] },
  { question: 'para onde eu recuo o bispo?', line: 'e4 e5 Nf3 Nc6 Bb5 a6', right: ['espanhola-a6'] },
  { question: 'ele pode comer meu peão de e4?', line: RUY, right: ['espanhola-e4'] },
  { question: 'por que o bispo sai antes do peão no Londres?', right: ['londres-bispo'] },
  { question: 'sou iniciante, como devo estudar?', right: ['iniciante'] },
  { question: 'vale a pena olhar as partidas que eu perdi?', right: ['derrotas'] },
  { question: 'o que faço com o rei no final?', right: ['final-rei'] },
  { question: 'estou com uma peça a mais, e agora?', right: ['vantagem'] },
  { question: 'how do I stop giving away pieces? sempre deixo peça solta', right: ['pendurar'] },
  { question: 'what does an isolated pawn mean?', right: ['isolado'] },
]

export const NOT_IN_THE_CLASSES = ['como se joga a najdorf?', 'qual a receita de bolo de cenoura?', 'quem ganhou o jogo de futebol ontem?', 'que horas são em Tóquio?']

export const lineBoard = (line: string): string => boardAfter(line)
