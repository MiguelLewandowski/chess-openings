import type { GlossaryTerm } from './GlossaryTerm'

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

// "coluna e aberta", "coluna c semiaberta": the comments often name the file in the middle.
const withFile = (before: string, after: string) => FILES.map((file) => `${before} ${file} ${after}`)

// Concepts that show up in opening comments, explained for players rated about 1200 to 1800.
// Left out on purpose: the board's basic geometry (coluna, fileira, diagonal), which this
// audience knows, and words too common in everyday Portuguese to mark safely ("abertura",
// "defesa", "linha").
export const GLOSSARY_PT: GlossaryTerm[] = [
  // Files, diagonals and squares
  {
    id: 'open-file',
    term: 'coluna aberta',
    forms: ['coluna aberta', 'colunas abertas', ...withFile('coluna', 'aberta')],
    definition:
      'Coluna sem nenhum peão, de nenhuma das cores. Uma torre ou a dama colocada nela ganha caminho livre até o campo adversário.',
  },
  {
    id: 'half-open-file',
    term: 'coluna semiaberta',
    forms: [
      'coluna semiaberta',
      'coluna semi-aberta',
      'colunas semiabertas',
      'colunas semi-abertas',
      ...withFile('coluna', 'semiaberta'),
      ...withFile('coluna', 'semi-aberta'),
    ],
    definition:
      'Coluna em que só um dos lados ainda tem peão. Quem não tem peão ali usa a coluna para a torre pressionar o peão adversário.',
  },
  {
    id: 'long-diagonal',
    term: 'diagonal longa',
    forms: ['diagonal longa', 'diagonais longas', 'grande diagonal', 'grandes diagonais'],
    definition:
      'As duas maiores diagonais do tabuleiro, a1–h8 e h1–a8. Passam pelo centro, então um bispo nelas (muitas vezes em fianqueto) tem alcance enorme.',
  },
  {
    id: 'center',
    term: 'centro',
    forms: ['centro', 'casas centrais'],
    definition:
      'As casas d4, d5, e4 e e5, e em sentido amplo as vizinhas delas. Peças e peões no centro alcançam mais casas e ajudam a controlar o tabuleiro todo.',
  },
  {
    id: 'classical-center',
    term: 'centro clássico',
    forms: ['centro clássico'],
    definition:
      'Os dois peões centrais lado a lado, em d4 e e4 (ou d5 e e5 para as pretas). Controla muitas casas, mas vira alvo se não tiver apoio.',
  },
  {
    id: 'kingside',
    term: 'ala do rei',
    forms: ['ala do rei', 'flanco do rei'],
    definition: 'A metade do tabuleiro das colunas e até h, o lado onde o rei começa a partida.',
  },
  {
    id: 'queenside',
    term: 'ala da dama',
    forms: ['ala da dama', 'flanco da dama'],
    definition: 'A metade do tabuleiro das colunas a até d, o lado onde a dama começa a partida.',
  },
  {
    id: 'weak-square',
    term: 'casa fraca',
    forms: ['casa fraca', 'casas fracas'],
    definition:
      'Casa que você não consegue mais defender com peões, porque os vizinhos já avançaram ou sumiram. O adversário pode instalar uma peça ali sem ser expulso.',
  },
  {
    id: 'strong-square',
    term: 'casa forte',
    forms: ['casa forte', 'casas fortes'],
    definition:
      'Casa que nenhum peão adversário consegue mais atacar e onde uma peça sua fica bem instalada. É o contrário, para o outro lado, de uma casa fraca.',
  },
  {
    id: 'outpost',
    term: 'posto avançado',
    forms: ['posto avançado', 'postos avançados'],
    definition:
      'Casa forte no campo adversário, protegida por um peão seu e fora do alcance dos peões inimigos. É o lugar ideal para um cavalo.',
  },
  {
    id: 'hole',
    term: 'buraco',
    forms: ['buraco', 'buracos'],
    definition:
      'Casa fraca no próprio campo, muitas vezes perto do rei, que nenhum peão pode mais cobrir. É um convite para uma peça adversária se instalar.',
  },
  {
    id: 'f7-square',
    term: 'ponto f7',
    forms: ['ponto f7', 'ponto f2', 'casa f7', 'casa f2'],
    definition:
      'No começo da partida, f7 (ou f2 para as brancas) é defendida só pelo rei. Por isso é o alvo preferido dos ataques rápidos, como o Mate do Pastor.',
  },

  // Pawns
  {
    id: 'pawn-structure',
    term: 'estrutura de peões',
    forms: ['estrutura de peões', 'estruturas de peões', 'estrutura', 'estruturas'],
    definition:
      'A disposição dos peões dos dois lados. Como peão não volta, a estrutura muda devagar e indica os planos de cada lado e as melhores casas para as peças.',
  },
  {
    id: 'carlsbad-structure',
    term: 'estrutura Carlsbad',
    forms: ['estrutura carlsbad', 'estrutura de carlsbad', 'carlsbad'],
    definition:
      'Um lado tem o peão d sem o peão c; o outro tem os peões c e d, sem o peão e (c6 e d5 contra d4 no Gambito da Dama, ou c3 e d4 contra d5 na Caro-Kann das Trocas). O plano típico de quem está sem o peão c é o ataque da minoria.',
  },
  {
    id: 'central-pawn',
    term: 'peão central',
    forms: ['peão central', 'peões centrais'],
    definition: 'Os peões das colunas d e e. São os que mais disputam o centro na abertura.',
  },
  {
    id: 'isolated-pawn',
    term: 'peão isolado',
    forms: ['peão isolado', 'peões isolados', 'peão da dama isolado'],
    definition:
      'Peão sem peões da mesma cor nas colunas vizinhas, então nenhum peão pode defendê-lo. Costuma virar alvo, mas dá espaço e casas ativas para as peças.',
  },
  {
    id: 'doubled-pawns',
    term: 'peões dobrados',
    forms: ['peões dobrados', 'peão dobrado'],
    definition:
      'Dois peões da mesma cor na mesma coluna, um atrás do outro. Não se defendem entre si e o da frente trava o de trás, por isso costumam ser uma fraqueza.',
  },
  {
    id: 'passed-pawn',
    term: 'peão passado',
    forms: ['peão passado', 'peões passados'],
    definition:
      'Peão sem nenhum peão adversário à frente, nem na própria coluna nem nas vizinhas. Só as peças podem impedir que ele chegue à promoção.',
  },
  {
    id: 'backward-pawn',
    term: 'peão atrasado',
    forms: ['peão atrasado', 'peões atrasados'],
    definition:
      'Peão que ficou para trás dos vizinhos e não consegue avançar com segurança, porque a casa à frente é controlada pelo adversário. Nenhum peão pode defendê-lo.',
  },
  {
    id: 'pawn-chain',
    term: 'cadeia de peões',
    forms: ['cadeia de peões', 'cadeias de peões', 'corrente de peões', 'correntes de peões'],
    definition:
      'Peões em diagonal, cada um protegendo o da frente (como d4 e e5). O ponto fraco é a base, o peão de trás, que nenhum peão protege.',
  },
  {
    id: 'pawn-majority',
    term: 'maioria de peões',
    forms: ['maioria de peões', 'maioria na ala da dama', 'maioria na ala do rei'],
    definition:
      'Ter mais peões que o adversário numa das alas. Uma maioria sadia pode avançar e criar um peão passado.',
  },
  {
    id: 'minority-attack',
    term: 'ataque da minoria',
    forms: ['ataque da minoria', 'ataque de minoria'],
    definition:
      'Avançar peões em menor número contra a maioria adversária na mesma ala, como os peões a e b contra a, b e c. O objetivo é trocar e deixar no outro lado um peão fraco.',
  },
  {
    id: 'pawn-break',
    term: 'ruptura',
    forms: ['ruptura', 'rupturas', 'quebra de peão'],
    definition:
      'Avanço de peão que desafia a cadeia ou o centro adversário para abrir linhas. Na Francesa, ...c5 e ...f6 são as rupturas típicas das pretas.',
  },
  {
    id: 'pawn-storm',
    term: 'avalanche de peões',
    forms: ['avalanche de peões', 'tempestade de peões'],
    definition: 'Avançar vários peões juntos contra o roque adversário para abrir linhas até o rei.',
  },
  {
    id: 'promotion',
    term: 'promoção',
    forms: ['promoção', 'promoções', 'promover', 'promove', 'promovido', 'promovida'],
    definition:
      'Quando um peão chega à última fileira, vira dama, torre, bispo ou cavalo, à escolha de quem joga (quase sempre dama).',
  },
  {
    id: 'en-passant',
    term: 'en passant',
    forms: ['en passant'],
    definition:
      'Captura especial: se um peão avança duas casas e para ao lado de um peão adversário, este pode tomá-lo como se ele tivesse andado uma só. Vale apenas no lance seguinte.',
  },
  {
    id: 'poisoned-pawn',
    term: 'peão envenenado',
    forms: ['peão envenenado', 'peões envenenados'],
    definition: 'Peão que parece de graça, mas cuja captura custa caro: tempo, uma peça ou um ataque contra o rei.',
  },

  // Pieces
  {
    id: 'minor-piece',
    term: 'peça menor',
    forms: ['peça menor', 'peças menores'],
    definition: 'Bispo ou cavalo. Cada um vale cerca de três peões.',
  },
  {
    id: 'major-piece',
    term: 'peça pesada',
    forms: ['peça pesada', 'peças pesadas', 'peça maior', 'peças maiores'],
    definition: 'Torre ou dama, as peças de maior valor depois do rei (cerca de cinco e nove peões).',
  },
  {
    id: 'good-bishop',
    term: 'bispo bom',
    forms: ['bispo bom', 'bispos bons'],
    definition:
      'Bispo cujos peões centrais estão em casas da outra cor. As diagonais dele ficam livres, sem os próprios peões no caminho.',
  },
  {
    id: 'bad-bishop',
    term: 'bispo ruim',
    forms: ['bispo ruim', 'bispos ruins', 'bispo mau', 'bispos maus'],
    definition:
      'Bispo preso atrás dos próprios peões, fixos em casas da mesma cor dele. Na Francesa, é o bispo de c8 atrás dos peões em e6 e d5.',
  },
  {
    id: 'bishop-pair',
    term: 'par de bispos',
    forms: ['par de bispos', 'dupla de bispos'],
    definition:
      'Ter os dois bispos contra bispo e cavalo ou dois cavalos. Juntos cobrem casas das duas cores e, em posição aberta, costumam valer uma pequena vantagem.',
  },
  {
    id: 'fianchetto',
    term: 'fianqueto',
    forms: ['fianqueto', 'fianquetos', 'fianquetar', 'fianquetado', 'fianquetada', 'fianquetando', 'fianqueteia'],
    definition:
      'Avançar o peão b ou g uma casa e colocar o bispo em b2 ou g2 (b7 ou g7 para as pretas). De lá o bispo controla a diagonal longa.',
  },
  {
    id: 'hanging-piece',
    term: 'peça solta',
    forms: ['peça solta', 'peças soltas', 'peça pendurada', 'peças penduradas'],
    definition: 'Peça atacada e sem defesa, que pode ser capturada de graça.',
  },

  // King and castling
  {
    id: 'castling',
    term: 'roque',
    forms: ['roque', 'roques', 'rocar', 'rocou', 'rocam', 'rocamos', 'rocado', 'rocada', 'rocando'],
    definition:
      'Lance especial do rei com a torre: o rei anda duas casas em direção à torre e ela passa para o outro lado dele. Protege o rei e coloca a torre em jogo.',
  },
  {
    id: 'kingside-castling',
    term: 'roque pequeno',
    forms: ['roque pequeno', 'roque curto'],
    definition:
      'Roque para a ala do rei: o rei vai para g1 (g8) e a torre para f1 (f8). É o mais comum e o mais rápido de preparar.',
  },
  {
    id: 'queenside-castling',
    term: 'roque grande',
    forms: ['roque grande', 'roque longo'],
    definition:
      'Roque para a ala da dama: o rei vai para c1 (c8) e a torre para d1 (d8). A torre já chega à coluna d, mas o rei costuma ficar um pouco mais exposto.',
  },
  {
    id: 'opposite-castling',
    term: 'roques opostos',
    forms: ['roques opostos', 'roques para lados opostos'],
    definition:
      'Quando cada rei roca para um lado. Costuma virar uma corrida: cada um avança os peões contra o rei do outro.',
  },
  {
    id: 'king-safety',
    term: 'segurança do rei',
    forms: ['segurança do rei'],
    definition:
      'O quanto o rei está protegido: peões na frente, peças por perto e poucas linhas abertas até ele. Na abertura, rocar cedo é o jeito mais comum de garantir isso.',
  },
  {
    id: 'check',
    term: 'xeque',
    forms: ['xeque', 'xeques'],
    definition:
      'Ataque ao rei. Quem leva xeque precisa resolver na hora: mover o rei, colocar uma peça no caminho ou capturar quem dá o xeque.',
  },
  {
    id: 'checkmate',
    term: 'xeque-mate',
    forms: ['xeque-mate', 'mate', 'mates'],
    definition: 'Xeque do qual o rei não tem como escapar. A partida termina ali.',
  },
  {
    id: 'discovered-check',
    term: 'xeque descoberto',
    forms: ['xeque descoberto', 'xeques descobertos'],
    definition:
      'Uma peça sai da frente e revela o xeque de outra que estava atrás. Como o rei precisa ser atendido, a peça que saiu fica livre para capturar o que quiser.',
  },
  {
    id: 'double-check',
    term: 'xeque duplo',
    forms: ['xeque duplo', 'xeques duplos'],
    definition: 'Xeque dado por duas peças ao mesmo tempo. A única defesa é mover o rei.',
  },
  {
    id: 'back-rank-mate',
    term: 'mate do corredor',
    forms: ['mate do corredor', 'mate de corredor', 'mate na última fileira'],
    definition:
      'Mate de torre ou dama na primeira (ou oitava) fileira contra um rei preso atrás dos próprios peões.',
  },
  {
    id: 'smothered-mate',
    term: 'mate sufocado',
    forms: ['mate sufocado', 'mate abafado'],
    definition: 'Mate de cavalo contra um rei que não tem para onde ir porque está cercado pelas próprias peças.',
  },
  {
    id: 'scholars-mate',
    term: 'Mate do Pastor',
    forms: ['mate do pastor'],
    definition:
      'Mate rápido com dama e bispo em f7, como em 1.e4 e5 2.Bc4 Cc6 3.Dh5 Cf6 4.Dxf7#. Defender f7 a tempo desfaz a ameaça.',
  },

  // Tactics
  {
    id: 'tactics',
    term: 'tática',
    forms: ['tática', 'táticas', 'tático', 'táticos', 'taticamente'],
    definition:
      'Sequência curta e forçada de lances que ganha material ou dá mate, usando motivos como garfo, cravada e ataque duplo.',
  },
  {
    id: 'pin',
    term: 'cravada',
    forms: [
      'cravada',
      'cravadas',
      'cravado',
      'cravados',
      'cravar',
      'crava',
      'cravam',
      'cravamos',
      'cravou',
      'cravando',
    ],
    definition:
      'Uma peça não pode sair do lugar sem expor outra mais valiosa atrás dela. Se a de trás é o rei, a cravada é absoluta e mover a peça cravada é ilegal.',
  },
  {
    id: 'skewer',
    term: 'espeto',
    forms: ['espeto', 'espetos'],
    definition:
      'O contrário da cravada: a peça mais valiosa está na frente, é atacada e, ao sair, deixa a de trás ser capturada.',
  },
  {
    id: 'fork',
    term: 'garfo',
    forms: ['garfo', 'garfos'],
    definition:
      'Uma peça que ataca duas ou mais peças adversárias de uma vez. O mais famoso é o garfo de cavalo, que não pode ser bloqueado.',
  },
  {
    id: 'double-attack',
    term: 'ataque duplo',
    forms: ['ataque duplo', 'ataques duplos'],
    definition: 'Um lance que cria duas ameaças ao mesmo tempo. O adversário só consegue responder a uma delas.',
  },
  {
    id: 'discovered-attack',
    term: 'ataque descoberto',
    forms: ['ataque descoberto', 'ataques descobertos'],
    definition:
      'Uma peça sai do caminho e revela o ataque de outra que estava atrás dela. Fica ainda mais forte quando a peça que sai também ameaça algo.',
  },
  {
    id: 'x-ray',
    term: 'raio-X',
    forms: ['raio-x', 'raios-x'],
    definition:
      'Uma torre, bispo ou dama atua através de outra peça na mesma linha, atacando ou defendendo a casa de trás assim que a do meio sair.',
  },
  {
    id: 'overloading',
    term: 'sobrecarga',
    forms: ['sobrecarga', 'sobrecarregada', 'sobrecarregado', 'sobrecarregadas', 'sobrecarregados'],
    definition:
      'Uma peça com defesas demais a fazer. Se for obrigada a cuidar de uma, abandona a outra.',
  },
  {
    id: 'intermezzo',
    term: 'lance intermediário',
    forms: ['lance intermediário', 'lances intermediários', 'zwischenzug'],
    definition:
      'Em vez da resposta esperada (como retomar uma peça), um lance com uma ameaça mais forte, que o adversário precisa atender antes.',
  },
  {
    id: 'sacrifice',
    term: 'sacrifício',
    forms: [
      'sacrifício',
      'sacrifícios',
      'sacrificar',
      'sacrifica',
      'sacrificam',
      'sacrificamos',
      'sacrificou',
      'sacrificando',
      'sacrificado',
      'sacrificada',
    ],
    definition: 'Entregar material de propósito para conseguir algo maior: ataque ao rei, mate ou vantagem duradoura.',
  },
  {
    id: 'trap',
    term: 'armadilha',
    forms: ['armadilha', 'armadilhas'],
    definition:
      'Linha em que o lance natural do adversário é justamente o que perde material ou leva ao mate. Só funciona se ele cair.',
  },
  {
    id: 'blockade',
    term: 'bloqueio',
    forms: ['bloqueio', 'bloqueador', 'bloqueadora'],
    definition:
      'Colocar uma peça, de preferência um cavalo, na casa logo à frente de um peão adversário (sobretudo um passado ou isolado) para ele não avançar.',
  },

  // Material
  {
    id: 'material',
    term: 'material',
    forms: ['material', 'vantagem material', 'vantagem de material'],
    definition:
      'A soma do valor das peças de cada lado: peão 1, cavalo e bispo 3, torre 5, dama 9. Quem tem mais tem vantagem material.',
  },
  {
    id: 'trade',
    term: 'troca',
    forms: ['troca', 'trocas'],
    blockers: ['em troca', 'troca a cor'],
    definition:
      'Capturar uma peça e ter a sua capturada de volta, de valor parecido. Quem ataca costuma evitar trocas; quem tem vantagem material costuma procurá-las.',
  },
  {
    id: 'the-exchange',
    term: 'ganhar a qualidade',
    forms: [
      'ganhar a qualidade',
      'ganha a qualidade',
      'ganhou a qualidade',
      'perder a qualidade',
      'perde a qualidade',
      'entregar a qualidade',
      'entrega a qualidade',
      'sacrifício de qualidade',
      'sacrifício da qualidade',
      'sacrificar a qualidade',
      'sacrifica a qualidade',
      'qualidade a mais',
      'qualidade de vantagem',
    ],
    definition:
      'A diferença entre uma torre e uma peça menor. Ganhar a qualidade é ficar com a torre do adversário dando em troca um bispo ou um cavalo.',
  },
  {
    id: 'simplification',
    term: 'simplificar',
    forms: ['simplificar', 'simplifica', 'simplificação', 'simplificando', 'simplificamos'],
    definition: 'Trocar peças para deixar a posição mais simples, normalmente quando se tem vantagem e se quer chegar a um final ganho.',
  },

  // Openings
  {
    id: 'gambit',
    term: 'gambito',
    forms: ['gambito', 'gambitos'],
    definition: 'Abertura em que se entrega material, quase sempre um peão, em troca de desenvolvimento rápido, centro ou ataque.',
  },
  {
    id: 'countergambit',
    term: 'contragambito',
    forms: ['contragambito', 'contragambitos', 'contra-gambito', 'contra-gambitos'],
    definition:
      'Gambito oferecido pelas pretas, em geral em resposta a um gambito das brancas. Ex.: o Contragambito Albin, 1.d4 d5 2.c4 e5.',
  },
  {
    id: 'transposition',
    term: 'transposição',
    forms: ['transposição', 'transposições', 'transpor', 'transpõe', 'transpondo'],
    definition: 'Chegar a uma posição conhecida por outra ordem de lances.',
  },
  {
    id: 'main-line',
    term: 'linha principal',
    forms: ['linha principal', 'linhas principais'],
    definition: 'A continuação mais jogada e mais estudada a partir de uma posição.',
  },
  {
    id: 'hypermodern',
    term: 'hipermoderno',
    forms: ['hipermoderno', 'hipermoderna', 'hipermodernos', 'hipermodernas'],
    definition:
      'Escola que controla o centro à distância, com bispos em fianqueto e cavalos, em vez de ocupá-lo logo com peões, para atacá-lo depois. Ex.: Índia do Rei e Réti.',
  },

  // Strategy and time
  {
    id: 'development',
    term: 'desenvolvimento',
    forms: [
      'desenvolvimento',
      'desenvolver',
      'desenvolve',
      'desenvolvem',
      'desenvolvemos',
      'desenvolvendo',
      'desenvolveu',
      'desenvolveram',
      'desenvolvido',
      'desenvolvida',
      'desenvolvidos',
      'desenvolvidas',
    ],
    definition:
      'Tirar cavalos e bispos das casas iniciais e levá-los a casas ativas. Na abertura, quem se desenvolve mais rápido costuma ditar o ritmo.',
  },
  {
    id: 'tempo',
    term: 'tempo',
    forms: ['tempo', 'tempos', 'ganho de tempo'],
    blockers: [
      'ao mesmo tempo',
      'mesmo tempo',
      'o tempo todo',
      'tempo certo',
      'algum tempo',
      'pouco tempo',
      'muito tempo',
      'com o tempo',
      'a tempo',
    ],
    definition:
      'Um lance, como unidade de vantagem na abertura. Ganhar um tempo é fazer um lance útil que obriga o adversário a gastar o dele respondendo.',
  },
  {
    id: 'initiative',
    term: 'iniciativa',
    forms: ['iniciativa'],
    definition: 'Estar fazendo as ameaças: o adversário passa os lances respondendo em vez de seguir os próprios planos.',
  },
  {
    id: 'space',
    term: 'espaço',
    forms: ['espaço', 'vantagem de espaço'],
    definition:
      'As casas que você controla, sobretudo no campo adversário. Com mais espaço, suas peças têm mais lugares para manobrar.',
  },
  {
    id: 'plan',
    term: 'plano',
    forms: ['plano', 'planos'],
    blockers: ['primeiro plano', 'segundo plano'],
    definition:
      'A ideia de médio prazo que guia os lances: onde atacar, que peão avançar, que peças trocar. Na abertura, é saber o que fazer quando acabam os lances decorados.',
  },
  {
    id: 'compensation',
    term: 'compensação',
    forms: ['compensação', 'compensações'],
    definition: 'O que um lado recebe pelo material entregue: desenvolvimento, ataque, iniciativa ou uma estrutura melhor.',
  },
  {
    id: 'weakness',
    term: 'fraqueza',
    forms: ['fraqueza', 'fraquezas'],
    definition: 'Peão ou casa difícil de defender, que vira alvo do adversário. Uma posição com poucas fraquezas é chamada de sólida.',
  },
  {
    id: 'counterplay',
    term: 'contrajogo',
    forms: ['contrajogo', 'contra-jogo'],
    definition: 'Chances ativas do lado que está sendo pressionado, que obrigam o adversário a dividir a atenção.',
  },
  {
    id: 'counterattack',
    term: 'contra-ataque',
    forms: ['contra-ataque', 'contra-ataques', 'contra-atacar', 'contra-ataca', 'contra-atacam', 'contra-atacamos'],
    definition: 'Responder a um ataque com um ataque próprio em vez de só se defender.',
  },
  {
    id: 'waiting-move',
    term: 'lance de espera',
    forms: ['lance de espera', 'lances de espera'],
    definition:
      'Lance útil e sem compromisso, feito para passar a vez e esperar que o adversário se comprometa ou piore a própria posição.',
  },
  {
    id: 'zugzwang',
    term: 'zugzwang',
    forms: ['zugzwang'],
    definition:
      'Quando qualquer lance piora a posição de quem precisa jogar; se pudesse passar a vez, ficaria melhor. Aparece mais nos finais.',
  },
]
