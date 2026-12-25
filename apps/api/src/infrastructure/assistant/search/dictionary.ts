// What students say -> what teachers say, in chess Portuguese. `when` runs on the question without
// accents and in lowercase; `add` are extra words, all of them counted as one idea.
export interface Synonym {
  when: RegExp
  add: string
  weight?: number
  // The phrase itself is a subject ("a piece up"), even when each word alone is too common: it is
  // proof once two of its words show up.
  subject?: boolean
}

export const SYNONYMS: Synonym[] = [
  // plans and the board
  { when: /\bplanos?\b|\bestrateg\w+|\bo que (?:eu )?faco\b/, add: 'ideia plano formação desenvolvimento temático' },
  { when: /\bobjetivo|para que serve|\bserve para|utilidade|\bpor ?que jogar\b|qual a ideia/, add: 'ideia utilidade serve controlar evitar' },
  { when: /\bdiferenca\b|\bcompar\w+|\bversus\b/, add: 'diferença versão comparar característico' },
  { when: /\bataca\w*\b.*\brei\b|\bataque\b|mate no rei|\bala do rei\b/, add: 'ataque ala rei apontando passar torre dama sacrifício' },
  { when: /\bpression\w+|\bmira\w*\b/, add: 'pressão pressionar apontando mirando atacando' },
  { when: /falta de peca|\bfalta\w* (?:uma )?pecas?\b|poucas pecas/, add: 'faltam peças desenvolver desenvolvimento reforço apoio' },
  { when: /\bpresos?\b|trancad\w+|bispo (?:ruim|mau|frances)|fechad\w+/, add: 'fechado diagonal abrir apontando' },
  { when: /\bbispo (?:de|em|do) c1\b|bispo da dama|bispo de casas? (?:escuras?|pretas?)/, add: 'Bb2 b2 diagonal grande' },
  { when: /casas? (?:claras?|brancas?)/, add: 'casas brancas claras bispo' },
  { when: /casas? (?:escuras?|pretas?)/, add: 'casas pretas escuras bispo' },
  { when: /\brocar?\b|\broque\b|\brocou\b|\brocad\w+/, add: 'roque rocar rei segurança' },
  { when: /roque grande|lado da dama/, add: 'roque grande O-O-O' },
  { when: /\bcravad\w+|\bpregad\w+/, add: 'cravada cravado cravando' },
  { when: /\bgarfos?\b|ataque duplo|\bduplo\b/, add: 'garfo duplo' },
  { when: /sacrific\w+|entregar? (?:a )?peca/, add: 'sacrifício sacrificar presente grego' },
  { when: /\bh7\b|presente (?:de )?grego/, add: 'Bxh7 h7 presente grego sacrifício xeque' },
  { when: /\bruptura|\bromper|\bavanc\w+/, add: 'avançar abrir empurrar romper' },
  { when: /\babrir\b.*(?:jogo|centro|posicao)/, add: 'abrir linhas coluna diagonal centro' },
  { when: /\b(?:lev|traz|pass|mand)\w+ (?:a |as |minhas? )?(?:torre|dama|pecas?)|torre .*ataque/, add: 'passar passagem torre ataque' },
  { when: /\brei\b.*\bfina(?:l|is)\b|\bfina(?:l|is)\b.*\brei\b/, add: 'rei útil ativo centralizar melhorar infiltrar marcha' },
  // pawns
  { when: /pea?o\w* (?:da dama )?isolad\w+|peao (?:d[aeo] (?:dama|[a-h][1-8]?) )?(?:ficou |esta |fica )?(?:sozinho|solto)/, add: 'isolado isolou debilidade', weight: 0.9 },
  { when: /pea?o\w* (?:colgantes?|pendentes?|suspensos?)/, add: 'colgantes pendentes', weight: 1 },
  { when: /pea?o\w* (?:dobrad\w+)/, add: 'dobrados estrutura' },
  { when: /pea?o\w* passad\w+/, add: 'passado passados avançar bloquear' },
  { when: /\bestruturas?\b/, add: 'estrutura peões' },
  { when: /par de bispos|dois bispos|bispo ou cavalo/, add: 'par bispos longo prazo' },
  { when: /\btomar?\b|\bcapturar?\b|\bcome\w*\b|\bpegar o peao/, add: 'tomar toma captura' },
  { when: /\btroc\w+\b|simplific\w+/, add: 'trocar troca simplificar' },
  { when: /\bcentro\b/, add: 'centro ocupar central' },
  // learning
  { when: /perd\w+ (?:\w+ )?pecas?|de graca|pendur\w+|deix\w+ (?:a |uma )?(?:pecas? )?solt\w+|giv\w+ away|\bblunder\w*|\bhang\w* (?:my |a )?pieces?/, add: 'pendurar defensor defesa contar atacando defendendo tática descuido', subject: true },
  { when: /\bestud\w+|\bmelhorar\b|\bevoluir|\bsubir de (?:rating|nivel)/, add: 'estudar treinar tática estratégia finais analisar partidas recomendo' },
  { when: /\btrein\w+|\bpratic\w+/, add: 'treinar praticar testar contra máquina amigo' },
  { when: /\b(?:sub ?)?(?:8|10|12|14|15|18|20)00\b|\biniciantes?\b|\bcomecando\b|\bnovato/, add: 'iniciante rating nível abaixo começando' },
  { when: /\bavancad\w+|jogador(?:es)? forte|\bmestres?\b/, add: 'mestre forte nível grande' },
  { when: /\bdecor\w+|\bmemoriz\w+|\blembrar\b/, add: 'decorar memorizar memorização ideias conceito' },
  { when: /\blivros?\b|\bmaterial\b|\baplicativo|\bapp\b/, add: 'livro material aplicativo recomendo' },
  { when: /\banalis\w+.*partidas?|minhas partidas/, add: 'analisar partidas erros derrotas' },
  { when: /\bderrotas?\b|\bperdi\b|\bperdendo\b/, add: 'derrota perder aprendizado', subject: true },
  { when: /\bfina(?:l|is)\b/, add: 'final finais técnica torre rei' },
  { when: /\btaticas?\b/, add: 'tática tático tema golpe' },
  { when: /peca a mais|material a mais|vantagem material|estou ganhando/, add: 'vantagem material trocar simplificar simplificação ganhou', subject: true },
  { when: /\bpassiv\w+|\bretranq\w+|\bdefensiv\w+|\bcovarde/, add: 'retranqueira retranca passiva defensivo empatar' },
  { when: /\bagressiv\w+|\bafiad\w+/, add: 'agressivo ataque tático' },
  { when: /\bconserto|\bvoltar atras|\barrepend\w+/, add: 'volta consertar erro' },
  { when: /\bcomputador|\bengine|\bmotor\b|\bstockfish/, add: 'computador stockfish engine máquina' },
  { when: /\bquem (?:foi|e|era)\b/, add: 'jogador melhores história campeão mundial' },
  { when: /\bcopi\w+|\bimit\w+|\bsimetri\w+/, add: 'copiar cópia simétrica' },
  // the same subjects, asked in English or Spanish about classes in Portuguese
  { when: /\bplans?\b|\bplan(?:es)?\b|\bidea\b|\bpoint of\b/, add: 'plano ideia', weight: 0.9 },
  { when: /\battack\w*|\batac\w+|\bataque\b/, add: 'ataque atacar ala rei', weight: 0.9 },
  { when: /\bcastl\w+|\benroc\w+|\benroque\b/, add: 'roque rocar O-O', weight: 0.9 },
  { when: /\bisolated\b|\baislad\w+/, add: 'isolado', weight: 1 },
  { when: /\bhanging pawns\b|\bpeones colgantes\b/, add: 'colgantes pendentes', weight: 1 },
  { when: /\bpassed pawns?\b|\bpeon\w* pasad\w+/, add: 'passado passados', weight: 1 },
  { when: /\bpawns?\b|\bpeon(?:es)?\b/, add: 'peão peões', weight: 0.9 },
  { when: /\bknights?\b|\bcaballos?\b/, add: 'cavalo', weight: 0.9 },
  { when: /\bbishops?\b|\balfil(?:es)?\b/, add: 'bispo', weight: 0.9 },
  { when: /\brooks?\b/, add: 'torre', weight: 0.9 },
  { when: /\bqueens?\b|\breina\b/, add: 'dama', weight: 0.9 },
  { when: /\bkings?\b|\brey\b/, add: 'rei', weight: 0.9 },
  { when: /\btak(?:e|es|ing)\b|\bcaptur\w+|\bcomer\b/, add: 'tomar toma captura', weight: 0.9 },
  { when: /\btrad(?:e|es|ing)\b|\bexchang\w+|\bcambi\w+/, add: 'trocar troca', weight: 0.9 },
  { when: /\bcenter\b|\bcentre\b/, add: 'centro central', weight: 0.9 },
  { when: /\bsacrific\w+/, add: 'sacrifício sacrificar', weight: 0.9 },
  { when: /\bendgames?\b|\bfinales\b/, add: 'final finais', weight: 0.9 },
  { when: /\bpin(?:ned|s)?\b|\bclavad\w+/, add: 'cravada cravado', weight: 1 },
  { when: /\bstudy\b|\bimprove\b|\bestudiar\b|\bmejorar\b/, add: 'estudar treinar melhorar', weight: 0.9 },
]

// Words any chess question may have. They help to rank, but never prove the class is about it.
export const COMMON_WORDS =
  'jogar jogo lance lances plano ideia melhor pior posição xadrez abertura partida bom boa ruim certo errado serve preto preta branco branca pretas brancas adversário oponente ganhar perder peça peças funciona contra mudar muda quantos quanto primeiro linha variante ensina professor recomenda recomendar ajuda importante precisa preciso devo deve querem quer escreva hora horas dia semana logo dever atrás entrar lidar passar acontecer normal vale pena graça parar levar ' +
  'play move moves best better worse good bad opening game position white black opponent win lose jugar jugada jugadas mejor peor bueno malo apertura partida blancas negras rival ganar'

// Opening names. The student names one and the excerpt does not: it is about something else.
export const OPENING_NAMES =
  'najdorf evans philidor siciliana francesa caro kann londres catala grunfeld benoni holandesa pirc alekhine escandinava italiana espanhola escocesa vienense inglesa reti budapeste benko merano eslava stonewall trompowsky jobava dragao sveshnikov petrov berlim marshall nimzo larsen bird colle'

// Without one of these (or a move, a name, a board) only a very strong match counts.
export const CHESS_WORDS =
  'xadrez enxadrista abertura defesa gambito sistema peça peão torre bispo cavalo dama rei roque xeque mate final tática estratégia tabuleiro centro ala coluna diagonal casa lance variante partida sacrifício cravada garfo rating blitz bullet rápida engine computador iniciante mestre adversário oponente atacar ataque brancas pretas troca captura tomar decorar analisar livro derrota'
