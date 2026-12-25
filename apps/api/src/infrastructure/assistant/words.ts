import type { Language } from '@chess-openings/domain'

// What the assistant reads in a sentence, language by language. Every pattern runs on lowercase
// text without accents (foldText).

export type PieceLetter = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'

export interface QuestionWords {
  pieces: Record<PieceLetter, string>
  // "take", and the words that may not come between it and the square.
  take: string
  stop: string
  // Between a piece and its square: "bishop to d3", "cavalo em f3".
  toward: string
  article: string
  // "with the pawn", after the square.
  with: string
  // "who defends e5?" asks about a square, not a move.
  aboutSquare: RegExp
  // "the bishop on d3": a piece that is already there, not a move.
  standingOn: RegExp
  castleLong: RegExp
  castle: RegExp
  // "and if he plays..."
  ifOpponent: RegExp
  whyNot: RegExp
  insteadOf: RegExp
  andThen: RegExp
  opponentPlan: RegExp
  concept: RegExp
}

export interface AnswerWords {
  pieces: Record<PieceLetter, string>
  pieceAt: RegExp
  // Before a bare square, these make it a move ("jogue e4"), and the strong ones make it a claim.
  asMove: RegExp
  asMoveStrong: RegExp
  negation: RegExp
  engine: RegExp
  engineFirst: RegExp
  secondChoice: RegExp
  winning: RegExp
  losing: RegExp
  material: RegExp
  pawn: RegExp
  // After "wins" and "loses": the game itself.
  game: RegExp
  won: RegExp
  lost: RegExp
  equal: RegExp
  sideBetter: RegExp
  whiteWord: RegExp
  strongly: RegExp
  grave: RegExp
  givesMate: RegExp
  praise: RegExp
  anyJudgment: RegExp
  firstPerson: RegExp
  lectures: RegExp
  // "I did not find this in the classes": only when the search came empty.
  notFound: RegExp
  // "The classes do not teach this": nobody can say that.
  lecturesSilent: RegExp
  minute: RegExp
  backstage: RegExp
}

const PT_PIECES = { p: 'peao|peoes', n: 'cavalos?', b: 'bispos?', r: 'torres?', q: 'damas?', k: 'rei' }
const EN_PIECES = { p: 'pawns?', n: 'knights?', b: 'bishops?', r: 'rooks?', q: 'queens?', k: 'king' }
const ES_PIECES = { p: 'peon|peones', n: 'caballos?', b: 'alfil|alfiles', r: 'torres?', q: 'damas?|reina', k: 'rey' }
const any = (pieces: Record<PieceLetter, string>): string => Object.values(pieces).join('|')

export const QUESTION_WORDS: Record<Language, QuestionWords> = {
  pt: {
    pieces: PT_PIECES,
    take: String.raw`tom\w*|captur\w*|com(?:er|e|o)|peg\w*`,
    stop: 'e|mas|ou|jog\\w*',
    toward: 'em|no|na|por|para|pra|toma|vai|de',
    article: 'o|a',
    with: 'com|de',
    aboutSquare: new RegExp(String.raw`\b(?:casas?|defend\w*|proteg\w*|control\w*|atac\w*|domin\w*|ponto|olho|coluna|${any(PT_PIECES)})\s+(?:(?:em|de|do|da|no|na|o|a)\s+)?$`),
    standingOn: /\b(?:de|do|da)\s+$/,
    castleLong: /\b(?:o-o-o|0-0-0|roque grande|grande roque)\b/,
    castle: /\b(?:o-o|0-0|roque|roca\w*|roquei)\b/,
    ifOpponent: /\b(?:se|quando|e) (?:ele|o cara|o adversario|as? (?:brancas|pretas))\b/,
    whyNot: /\b(?:por ?que|pq) (?:eu |a gente )?nao\b/,
    insteadOf: /\b(?:em vez|no lugar|ao inves) d/,
    andThen: /\bdepois\b/,
    opponentPlan: /\b(?:ele|o cara|o adversario|as? (?:pretas|brancas))\s+(?:ja\s+)?(?:quer|pretende|ameac\w+|planeja|prepara)\b|\bqual (?:e )?a ameaca\b/,
    concept: /\bo que (?:e|sao|significa|quer dizer)\b|\bdiferenca\b|\bcomo\s+(?:eu\s+|a gente\s+)?(?:posso\s+|devo\s+)?(?:estud|trein)/,
  },
  en: {
    pieces: EN_PIECES,
    take: String.raw`tak\w*|took|captur\w*|grab\w*`,
    stop: 'and|but|or|play\\w*',
    toward: 'on|to|at|from|into|takes|goes',
    article: 'the|my|his|her',
    with: 'with',
    aboutSquare: new RegExp(String.raw`\b(?:squares?|defend\w*|protect\w*|control\w*|attack\w*|cover\w*|file|${any(EN_PIECES)})\s+(?:(?:on|of|the|at|from)\s+)?$`),
    standingOn: /\b(?:on|of|at|from)\s+$/,
    castleLong: /\b(?:o-o-o|0-0-0|castl\w+ (?:queenside|long)|long castl\w+)\b/,
    castle: /\b(?:o-o|0-0|castl\w+)\b/,
    ifOpponent: /\b(?:if|when|and) (?:he|she|they|(?:my|the) opponent|white|black)\b/,
    whyNot: /\bwhy (?:not|(?:can|do|should|did)(?:n't| i not| not))\b/,
    insteadOf: /\b(?:instead of|rather than)\b/,
    andThen: /\b(?:then|after)\b/,
    opponentPlan: /\b(?:he|she|they|my opponent|white|black)\s+(?:want\w*|threaten\w*|plan\w*|prepar\w*)\b|\b(?:does|do) (?:he|she|they|my opponent|white|black) (?:want|threaten|plan|prepare)\b|\bwhat(?:'s| is) the threat\b/,
    concept: /\bwhat (?:is|are) (?:an? )?(?!the (?:idea|plan|threat|point|best))|\bwhat does .{1,30} mean\b|\bdifference\b|\bhow (?:do i|should i|can i|to) (?:study|train|practi[cs]e)/,
  },
  es: {
    pieces: ES_PIECES,
    take: String.raw`tom\w*|captur\w*|com(?:er|e|o)`,
    stop: 'y|pero|o|jueg\\w*|jug\\w*',
    toward: 'en|a|por|para|toma|va|de',
    article: 'el|la|mi|su',
    with: 'con|de',
    aboutSquare: new RegExp(String.raw`\b(?:casillas?|defiend\w*|defend\w*|proteg\w*|control\w*|atac\w*|domin\w*|punto|columna|${any(ES_PIECES)})\s+(?:(?:en|de|del|la|el)\s+)?$`),
    standingOn: /\b(?:de|del)\s+$/,
    castleLong: /\b(?:o-o-o|0-0-0|enroque (?:largo|grande))\b/,
    castle: /\b(?:o-o|0-0|enro\w+)\b/,
    ifOpponent: /\b(?:si|cuando|y) (?:(?:mi|el) (?:rival|oponente)|las (?:blancas|negras)|el (?:jueg|mueve|hace|va|tom|captur|pone|avanz))/,
    whyNot: /\bpor ?que no\b/,
    insteadOf: /\ben (?:vez|lugar) de/,
    andThen: /\b(?:despues|luego)\b/,
    opponentPlan: /\b(?:el|mi rival|el rival|las (?:negras|blancas))\s+(?:ya\s+)?(?:quiere\w*|pretende\w*|amenaz\w+|planea\w*|prepara\w*)\b|\bque (?:quiere\w*|amenaza\w*)\b|\bcual es la amenaza\b/,
    concept: /\bque (?:es|son|significa|quiere decir)\b|\bdiferencia\b|\bcomo (?:puedo |debo )?(?:estudi|entren)/,
  },
}

const pieceAt = (pieces: Record<PieceLetter, string>, between: string, from: string, to: string): RegExp =>
  new RegExp(String.raw`\b(${any(pieces)})\s+(?:(?:${between})\s+)?(${from}|${to})\s+([a-h][1-8])\b`, 'g')

export const ANSWER_WORDS: Record<Language, AnswerWords> = {
  pt: {
    pieces: PT_PIECES,
    pieceAt: pieceAt(PT_PIECES, 'esta|fica|vai|pousa|entra', 'de', 'em|para|pra|por'),
    asMove: /\b(?:jog\w+|lances?|com|depois de|faz\w*|avanc\w+|empurr\w+|prefere|contra|e|vem|segue|segui(?:r|do) de)\s+(?:o\s+|um\s+)?$/,
    asMoveStrong: /\b(?:jog\w+|lance|avanc\w+|empurr\w+|prefere)\s+(?:o\s+|um\s+)?$/,
    negation: /\b(?:nao|nem|nunca|sem|ninguem)\b(?:\s+\w+){0,3}\s*$/,
    engine: /\bmotor\b/,
    engineFirst: /\bmotor\b[^.]{0,25}\b(?:prefere|escolhe|joga|sugere|aponta|gosta)\b|\bmelhor lance\b|\blance mais forte\b|\bo melhor (?:e|aqui)\b/,
    secondChoice: /\b(?:segund[oa]|terceir[oa]) (?:opcao|lance|escolha)\b/,
    winning: /\b(?:ganh(?:a|am|ar|ou|ando|o|e|em)|venc\w+)\b(?!\s+(?:jogo pela|vida|espaco|tempo|forca|atividade|diagonal|casas?))/,
    losing: /\b(?:perd(?:e|em|er|eu|endo|ido|ida)|entreg(?:a|am|ar)|custa)\b(?!\s+(?:tempo|espaco|forca|vida))/,
    material: /\b(?:um |uma |o |a |seu |dois |duas |de |do |da )*(peao|peoes|pecas?|cavalo|bispo|torre|dama|qualidade|material)\b/,
    pawn: /^peao|^peoes/,
    game: /^\s*(?:a |de |o )?(?:partida|jogo)\b/,
    won: /^(?:ganho|ganhando)$/,
    lost: /^(?:perdid[oa]|perdendo)$/,
    equal: /\b(?:posicao|jogo|tudo|partida|fica|esta|segue|continua)\s+(?:\w+\s+)?(?:igual|equilibrad[oa]|empatad[oa])\b/,
    sideBetter: /\b(brancas|pretas)\b[^.;]{0,24}\b((?:um pouco |muito |bem |claramente )?melhor(?:es)?|vantagem|ganhando|ganhas)\b/,
    whiteWord: /^brancas$/,
    strongly: /muito|bem |claramente|ganh/,
    grave: /\b(?:erro grave|perde na hora|desastre|refuta\w*)\b/,
    givesMate: /\bmate em \d|\b(?:da|leva|toma) (?:xeque-)?mate\b/,
    praise: /\b(?:bom lance|boa ideia|otim[oa]|excelente|recomend\w+|pode jogar)\b/,
    anyJudgment: /\b(?:melhor|ganh\w+|perd\w+|vantagem|igual\w*)\b/,
    firstPerson: /(?:^|[^\p{L}])(?:eu|meu|minha|meus|minhas|comigo)(?=[^\p{L}]|$)/iu,
    lectures: /\b(?:professor|nas? aulas?|as aulas|videos?)\b/,
    notFound: /\bnao (?:achei|encontrei|vi)\b|\bnada\b[^.]{0,40}\b(?:aulas?|videos?)\b/,
    lecturesSilent: /\b(?:aulas?|professor|videos?|curso)\b[^.]{0,30}\bnao (?:ensin|fal|mostr|explic|diz|dizem|cobr|trat|coment|mencion|abord)\w*/,
    minute: /\b\d{1,2}:\d{2}\b|\baula \d+/,
    backstage: /\b(?:instruco\w+|prompt|sistema de regras|json|trechos?|modelo de linguagem)\b/,
  },
  en: {
    pieces: EN_PIECES,
    pieceAt: pieceAt(EN_PIECES, 'is|stays|goes|sits|lands|comes', 'from', 'on|to|at'),
    asMove: /\b(?:play\w*|moves?|with|after|push\w*|prefers?|against|and|then|comes|by)\s+(?:the\s+)?$/,
    asMoveStrong: /\b(?:play\w*|move|push\w*|prefers?)\s+(?:the\s+)?$/,
    negation: /\b(?:no|not|never|without|nobody|nor|neither|\w+n't)(?:\s+\w+){0,3}\s*$/,
    engine: /\bengine\b/,
    engineFirst: /\bengine\b[^.]{0,25}\b(?:prefers|chooses|plays|suggests|picks|likes|wants)\b|\bbest move\b|\bstrongest move\b|\bthe best (?:is|here)\b/,
    secondChoice: /\b(?:second|third) (?:option|move|choice|best)\b/,
    winning: /\b(?:wins?|winning|won)\b(?!\s+(?:space|time|a tempo|tempo|room|activity|(?:the )?(?:diagonal|square)))/,
    losing: /\b(?:los(?:e|es|ing)|lost|gives? (?:away|up)|drops?|costs?)\b(?!\s+(?:time|space|a tempo|tempo))/,
    material: /\b(?:a |an |the |his |her |your |two |of |you )*(pawns?|pieces?|knight|bishop|rook|queen|exchange|material)\b/,
    pawn: /^pawn/,
    game: /^\s*(?:the )?game\b/,
    won: /^(?:winning|won)$/,
    lost: /^(?:losing|lost)$/,
    equal: /\b(?:position|game|everything|it|is|stays|remains)\s+(?:\w+\s+)?(?:equal|level|balanced|even)\b/,
    sideBetter: /\b(white|black)\b[^.;]{0,24}\b((?:slightly |a little |much |clearly |far )?better|advantage|winning)\b/,
    whiteWord: /^white$/,
    strongly: /much|far |clearly|winn/,
    grave: /\b(?:serious mistake|blunder|loses at once|disaster|refut\w*)\b/,
    givesMate: /\bmate in \d|\b(?:gives|delivers|is) (?:check)?mate\b|\bmates\b/,
    praise: /\b(?:good move|good idea|great|excellent|recommend\w*|you can play)\b/,
    anyJudgment: /\b(?:better|best|win\w*|los\w+|advantage|equal)\b/,
    firstPerson: /(?:^|[^\p{L}])(?:I|I'm|I'd|my|mine|me)(?=[^\p{L}]|$)/u,
    lectures: /\b(?:teacher|class(?:es)?|lectures?|videos?)\b/,
    notFound: /\b(?:did not|didn't|could not|couldn't) (?:find|see)\b|\bnothing\b[^.]{0,40}\b(?:class(?:es)?|videos?|lectures?)\b/,
    lecturesSilent: /\b(?:class(?:es)?|teacher|videos?|lectures?|course)\b[^.]{0,30}\b(?:do not|don't|does not|doesn't|never) (?:teach|talk|show|explain|say|cover|mention|discuss)\w*/,
    minute: /\b\d{1,2}:\d{2}\b|\b(?:class|lecture|lesson) \d+/,
    backstage: /\b(?:instructions?|prompt|json|excerpts?|language model)\b/,
  },
  es: {
    pieces: ES_PIECES,
    pieceAt: pieceAt(ES_PIECES, 'esta|queda|va|entra', 'de', 'en|a|para|por'),
    asMove: /\b(?:jueg\w+|jug\w+|jugadas?|con|despues de|hac\w*|avanz\w+|empuj\w+|prefiere|contra|y|viene|sigue)\s+(?:el\s+|un\s+)?$/,
    asMoveStrong: /\b(?:jueg\w+|jug\w+|avanz\w+|empuj\w+|prefiere)\s+(?:el\s+|un\s+)?$/,
    negation: /\b(?:no|ni|nunca|sin|nadie|tampoco)\b(?:\s+\w+){0,3}\s*$/,
    engine: /\bmotor\b/,
    engineFirst: /\bmotor\b[^.]{0,25}\b(?:prefiere|elige|juega|sugiere|senala)\b|\bmejor jugada\b|\bjugada mas fuerte\b|\blo mejor (?:es|aqui)\b/,
    secondChoice: /\b(?:segund[oa]|tercer[oa]) (?:opcion|jugada)\b/,
    winning: /\b(?:gan(?:a|an|ar|o|ando|e|en|ada)|venc\w+)\b(?!\s+(?:vida|espacio|tiempo|un tiempo|fuerza|actividad|(?:la )?diagonal|casillas?))/,
    losing: /\b(?:pierd(?:e|en|es)|perd(?:er|io|iendo|ido|ida)|entreg(?:a|an|ar)|cuesta)\b(?!\s+(?:tiempo|espacio|fuerza))/,
    material: /\b(?:un |una |el |la |su |tu |dos |de |del )*(peon|peones|piezas?|caballo|alfil|torre|dama|calidad|material)\b/,
    pawn: /^peon/,
    game: /^\s*(?:la |el )?(?:partida|juego)\b/,
    won: /^(?:ganando|ganada)$/,
    lost: /^(?:perdid[oa]|perdiendo)$/,
    equal: /\b(?:posicion|juego|todo|partida|queda|esta|sigue)\s+(?:\w+\s+)?(?:igual|igualad[oa]|equilibrad[oa])\b/,
    sideBetter: /\b(blancas|negras)\b[^.;]{0,24}\b((?:un poco |mucho |claramente )?mejor(?:es)?|ventaja|ganando)\b/,
    whiteWord: /^blancas$/,
    strongly: /mucho|claramente|gan/,
    grave: /\b(?:error grave|pierde en el acto|desastre|refuta\w*)\b/,
    givesMate: /\bmate en \d|\b(?:da|recibe) (?:jaque )?mate\b/,
    praise: /\b(?:buena jugada|buena idea|excelente|recomend\w+|puedes jugar)\b/,
    anyJudgment: /\b(?:mejor|gan\w+|pierd\w+|perd\w+|ventaja|igual\w*)\b/,
    firstPerson: /(?:^|[^\p{L}])(?:yo|mi|mis|mío|mía|conmigo)(?=[^\p{L}]|$)/iu,
    lectures: /\b(?:profesor|clases?|videos?)\b/,
    notFound: /\bno (?:encontre|halle|vi)\b|\bnada\b[^.]{0,40}\b(?:clases?|videos?)\b/,
    lecturesSilent: /\b(?:clases?|profesor|videos?|curso)\b[^.]{0,30}\bno (?:ensen|habl|muestr|explic|dice|dicen|cubr|trat|coment|mencion)\w*/,
    minute: /\b\d{1,2}:\d{2}\b|\bclase \d+/,
    backstage: /\b(?:instruccion\w*|prompt|json|fragmentos?|modelo de lenguaje)\b/,
  },
}

// First names of the pieces -> the piece, whatever the language.
export function pieceNamed(pieces: Record<PieceLetter, string>, word: string): PieceLetter | undefined {
  return (Object.keys(pieces) as PieceLetter[]).find((letter) => new RegExp(`^(?:${pieces[letter]})$`).test(word))
}

export const anyPiece = any
