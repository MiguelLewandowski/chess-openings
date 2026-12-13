import type { GlossaryTerm } from './GlossaryTerm'

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

// "columna e abierta", "columna c semiabierta": the comments often name the file in the middle.
const withFile = (before: string, after: string) => FILES.map((file) => `${before} ${file} ${after}`)

// The same concepts and ids as GLOSSARY_PT, in neutral Latin American Spanish. Left out on
// purpose: words too common in everyday Spanish to mark safely, such as the verb "cambiar" (only
// the noun "cambio" is marked) or a bare "calidad".
export const GLOSSARY_ES: GlossaryTerm[] = [
  // Files, diagonals and squares
  {
    id: 'open-file',
    term: 'columna abierta',
    forms: ['columna abierta', 'columnas abiertas', ...withFile('columna', 'abierta')],
    definition:
      'Columna sin ningún peón, de ninguno de los dos colores. Una torre o la dama ubicada en ella tiene camino libre hasta el campo rival.',
  },
  {
    id: 'half-open-file',
    term: 'columna semiabierta',
    forms: [
      'columna semiabierta',
      'columna semi-abierta',
      'columnas semiabiertas',
      'columnas semi-abiertas',
      ...withFile('columna', 'semiabierta'),
      ...withFile('columna', 'semi-abierta'),
    ],
    definition:
      'Columna en la que solo uno de los bandos todavía tiene peón. El que no tiene peón ahí usa la columna para que la torre presione al peón rival.',
  },
  {
    id: 'long-diagonal',
    term: 'diagonal larga',
    forms: ['diagonal larga', 'diagonales largas', 'gran diagonal', 'grandes diagonales'],
    definition:
      'Las dos diagonales más largas del tablero, a1–h8 y h1–a8. Pasan por el centro, así que un alfil en ellas (muchas veces en fianchetto) tiene un alcance enorme.',
  },
  {
    id: 'center',
    term: 'centro',
    forms: ['centro', 'casillas centrales'],
    definition:
      'Las casillas d4, d5, e4 y e5 y, en sentido amplio, sus vecinas. Las piezas y los peones en el centro alcanzan más casillas y ayudan a controlar todo el tablero.',
  },
  {
    id: 'classical-center',
    term: 'centro clásico',
    forms: ['centro clásico'],
    definition:
      'Los dos peones centrales lado a lado, en d4 y e4 (o d5 y e5 para las negras). Controla muchas casillas, pero se vuelve un blanco si no tiene apoyo.',
  },
  {
    id: 'kingside',
    term: 'flanco de rey',
    forms: ['flanco de rey', 'flanco del rey', 'ala de rey', 'ala del rey'],
    definition: 'La mitad del tablero que va de la columna e a la h, el lado donde el rey empieza la partida.',
  },
  {
    id: 'queenside',
    term: 'flanco de dama',
    forms: ['flanco de dama', 'flanco de la dama', 'ala de dama', 'ala de la dama'],
    definition: 'La mitad del tablero que va de la columna a a la d, el lado donde la dama empieza la partida.',
  },
  {
    id: 'weak-square',
    term: 'casilla débil',
    forms: ['casilla débil', 'casillas débiles'],
    definition:
      'Casilla que ya no se puede defender con peones, porque los vecinos avanzaron o desaparecieron. El rival puede instalar una pieza ahí sin que nadie la eche.',
  },
  {
    id: 'strong-square',
    term: 'casilla fuerte',
    forms: ['casilla fuerte', 'casillas fuertes'],
    definition:
      'Casilla que ningún peón rival puede atacar y donde una pieza propia queda bien instalada. Es lo contrario, visto desde el otro bando, de una casilla débil.',
  },
  {
    id: 'outpost',
    term: 'puesto avanzado',
    forms: ['puesto avanzado', 'puestos avanzados'],
    definition:
      'Casilla fuerte en el campo rival, protegida por un peón propio y fuera del alcance de los peones enemigos. Es el lugar ideal para un caballo.',
  },
  {
    id: 'hole',
    term: 'agujero',
    forms: ['agujero', 'agujeros', 'hueco', 'huecos'],
    definition:
      'Casilla débil en el propio campo, muchas veces cerca del rey, que ningún peón puede cubrir. Es una invitación para que una pieza rival se instale.',
  },
  {
    id: 'f7-square',
    term: 'casilla f7',
    forms: ['casilla f7', 'casilla f2', 'punto f7', 'punto f2'],
    definition:
      'Al comienzo de la partida, f7 (o f2 para las blancas) está defendida solo por el rey. Por eso es el blanco preferido de los ataques rápidos, como el Mate del Pastor.',
  },

  // Pawns
  {
    id: 'pawn-structure',
    term: 'estructura de peones',
    forms: ['estructura de peones', 'estructuras de peones', 'estructura', 'estructuras'],
    definition:
      'La disposición de los peones de ambos bandos. Como el peón no retrocede, la estructura cambia despacio y marca los planes de cada uno y las mejores casillas para las piezas.',
  },
  {
    id: 'carlsbad-structure',
    term: 'estructura Carlsbad',
    forms: ['estructura carlsbad', 'estructura de carlsbad', 'carlsbad'],
    definition:
      'Un bando tiene peón d sin c; el otro, c y d sin e: c6 y d5 contra d4 en el Gambito de Dama Declinado, c3 y d4 contra d5 en la Variante del Cambio de la Caro-Kann. El plan típico del bando sin peón c es el ataque de minorías.',
  },
  {
    id: 'central-pawn',
    term: 'peón central',
    forms: ['peón central', 'peones centrales'],
    definition: 'Los peones de las columnas d y e. Son los que más pelean por el centro en la apertura.',
  },
  {
    id: 'isolated-pawn',
    term: 'peón aislado',
    forms: ['peón aislado', 'peones aislados', 'peón de dama aislado', 'peón aislado de dama'],
    definition:
      'Peón sin peones del mismo color en las columnas vecinas, así que ningún peón puede defenderlo. Suele ser un blanco, pero da espacio y casillas activas a las piezas.',
  },
  {
    id: 'doubled-pawns',
    term: 'peones doblados',
    forms: ['peones doblados', 'peón doblado'],
    definition:
      'Dos peones del mismo color en la misma columna, uno delante del otro. No se defienden entre sí y el de adelante traba al de atrás, por eso suelen ser una debilidad.',
  },
  {
    id: 'passed-pawn',
    term: 'peón pasado',
    forms: ['peón pasado', 'peones pasados'],
    definition:
      'Peón sin ningún peón rival por delante, ni en su columna ni en las vecinas. Solo las piezas pueden impedir que llegue a coronar.',
  },
  {
    id: 'backward-pawn',
    term: 'peón retrasado',
    forms: ['peón retrasado', 'peones retrasados', 'peón atrasado', 'peones atrasados'],
    definition:
      'Peón que quedó detrás de sus vecinos y no puede avanzar con seguridad, porque la casilla de enfrente la controla el rival. Ningún peón puede defenderlo.',
  },
  {
    id: 'pawn-chain',
    term: 'cadena de peones',
    forms: ['cadena de peones', 'cadenas de peones'],
    definition:
      'Peones en diagonal, cada uno protegiendo al de adelante (como d4 y e5). El punto débil es la base, el peón de atrás, que ningún peón protege.',
  },
  {
    id: 'pawn-majority',
    term: 'mayoría de peones',
    forms: ['mayoría de peones', 'mayoría en el flanco de dama', 'mayoría en el flanco de rey'],
    definition:
      'Tener más peones que el rival en uno de los flancos. Una mayoría sana puede avanzar y crear un peón pasado.',
  },
  {
    id: 'minority-attack',
    term: 'ataque de minorías',
    forms: ['ataque de minorías', 'ataque de las minorías', 'ataque de minoría'],
    definition:
      'Avanzar peones en menor número contra la mayoría rival del mismo flanco, como los peones a y b contra a, b y c. El objetivo es cambiar y dejarle al otro bando un peón débil.',
  },
  {
    id: 'pawn-break',
    term: 'ruptura',
    forms: ['ruptura', 'rupturas', 'ruptura de peón'],
    definition:
      'Avance de peón que desafía la cadena o el centro rival para abrir líneas. En la Francesa, ...c5 y ...f6 son las rupturas típicas de las negras.',
  },
  {
    id: 'pawn-storm',
    term: 'avalancha de peones',
    forms: ['avalancha de peones', 'tormenta de peones'],
    definition: 'Avanzar varios peones juntos contra el enroque rival para abrir líneas hacia el rey.',
  },
  {
    id: 'promotion',
    term: 'promoción',
    forms: ['promoción', 'promociones', 'coronación', 'coronar', 'corona', 'coronan', 'coronó', 'coronando'],
    definition:
      'Cuando un peón llega a la última fila, se convierte en dama, torre, alfil o caballo, a elección de quien juega (casi siempre dama).',
  },
  {
    id: 'en-passant',
    term: 'captura al paso',
    forms: ['captura al paso', 'al paso', 'en passant'],
    blockers: ['salir al paso', 'sale al paso', 'salen al paso'],
    definition:
      'Captura especial: si un peón avanza dos casillas y queda al lado de un peón rival, este puede capturarlo como si hubiera avanzado una sola. Solo vale en la jugada inmediatamente siguiente.',
  },
  {
    id: 'poisoned-pawn',
    term: 'peón envenenado',
    forms: ['peón envenenado', 'peones envenenados'],
    definition: 'Peón que parece gratis, pero cuya captura sale cara: tiempo, una pieza o un ataque contra el rey.',
  },

  // Pieces
  {
    id: 'minor-piece',
    term: 'pieza menor',
    forms: ['pieza menor', 'piezas menores'],
    definition: 'Alfil o caballo. Cada uno vale unos tres peones.',
  },
  {
    id: 'major-piece',
    term: 'pieza mayor',
    forms: ['pieza mayor', 'piezas mayores', 'pieza pesada', 'piezas pesadas'],
    definition: 'Torre o dama, las piezas de más valor después del rey (unos cinco y nueve peones).',
  },
  {
    id: 'good-bishop',
    term: 'alfil bueno',
    forms: ['alfil bueno', 'alfiles buenos'],
    definition:
      'Alfil cuyos peones centrales están en casillas del otro color. Sus diagonales quedan libres, sin los propios peones en el camino.',
  },
  {
    id: 'bad-bishop',
    term: 'alfil malo',
    forms: ['alfil malo', 'alfiles malos'],
    definition:
      'Alfil encerrado detrás de sus propios peones, fijos en casillas de su mismo color. En la Francesa, es el alfil de c8 detrás de los peones de e6 y d5.',
  },
  {
    id: 'bishop-pair',
    term: 'pareja de alfiles',
    forms: ['pareja de alfiles', 'par de alfiles'],
    definition:
      'Tener los dos alfiles contra alfil y caballo o dos caballos. Juntos cubren casillas de ambos colores y, en posiciones abiertas, suelen dar una pequeña ventaja.',
  },
  {
    id: 'fianchetto',
    term: 'fianchetto',
    forms: ['fianchetto', 'fianchettos', 'fianchettar', 'fianchettado', 'fianchettada', 'fianchettando'],
    definition:
      'Avanzar el peón b o g una casilla y colocar el alfil en b2 o g2 (b7 o g7 para las negras). Desde ahí el alfil controla la diagonal larga.',
  },
  {
    id: 'hanging-piece',
    term: 'pieza colgada',
    forms: ['pieza colgada', 'piezas colgadas', 'pieza suelta', 'piezas sueltas'],
    definition: 'Pieza atacada y sin defensa, que se puede capturar gratis.',
  },

  // King and castling
  {
    id: 'castling',
    term: 'enroque',
    forms: [
      'enroque',
      'enroques',
      'enrocar',
      'enroca',
      'enrocan',
      'enrocamos',
      'enrocó',
      'enrocado',
      'enrocada',
      'enrocando',
    ],
    definition:
      'Jugada especial del rey con la torre: el rey se mueve dos casillas hacia la torre y esta pasa al otro lado de él. Protege al rey y pone la torre en juego.',
  },
  {
    id: 'kingside-castling',
    term: 'enroque corto',
    forms: ['enroque corto', 'enrocar corto', 'enroca corto', 'enrocan corto', 'enrocó corto'],
    definition:
      'Enroque hacia el flanco de rey: el rey va a g1 (g8) y la torre a f1 (f8). Es el más común y el más rápido de preparar.',
  },
  {
    id: 'queenside-castling',
    term: 'enroque largo',
    forms: ['enroque largo', 'enrocar largo', 'enroca largo', 'enrocan largo', 'enrocó largo'],
    definition:
      'Enroque hacia el flanco de dama: el rey va a c1 (c8) y la torre a d1 (d8). La torre llega directo a la columna d, pero el rey suele quedar algo más expuesto.',
  },
  {
    id: 'opposite-castling',
    term: 'enroques opuestos',
    forms: ['enroques opuestos', 'enroques a lados opuestos', 'enroques en flancos opuestos'],
    definition:
      'Cuando cada rey se enroca hacia un lado distinto. Suele convertirse en una carrera: cada bando lanza sus peones contra el rey del otro.',
  },
  {
    id: 'king-safety',
    term: 'seguridad del rey',
    forms: ['seguridad del rey'],
    definition:
      'Qué tan protegido está el rey: peones delante, piezas cerca y pocas líneas abiertas hacia él. En la apertura, enrocar temprano es la forma más común de lograrlo.',
  },
  {
    id: 'check',
    term: 'jaque',
    forms: ['jaque', 'jaques'],
    definition:
      'Ataque al rey. Quien recibe jaque tiene que resolverlo de inmediato: mover el rey, interponer una pieza o capturar a la que da jaque.',
  },
  {
    id: 'checkmate',
    term: 'jaque mate',
    forms: ['jaque mate', 'jaquemate', 'mate', 'mates'],
    definition: 'Jaque del que el rey no puede escapar. La partida termina ahí.',
  },
  {
    id: 'discovered-check',
    term: 'jaque descubierto',
    forms: ['jaque descubierto', 'jaques descubiertos', 'jaque a la descubierta'],
    definition:
      'Una pieza se aparta y descubre el jaque de otra que estaba detrás. Como el rey tiene que atenderlo, la pieza que se movió queda libre para capturar lo que quiera.',
  },
  {
    id: 'double-check',
    term: 'jaque doble',
    forms: ['jaque doble', 'jaques dobles', 'doble jaque'],
    definition: 'Jaque dado por dos piezas a la vez. La única defensa es mover el rey.',
  },
  {
    id: 'back-rank-mate',
    term: 'mate del pasillo',
    forms: ['mate del pasillo', 'mate de pasillo', 'mate en la última fila'],
    definition:
      'Mate de torre o dama en la primera (u octava) fila contra un rey encerrado detrás de sus propios peones.',
  },
  {
    id: 'smothered-mate',
    term: 'mate de la coz',
    forms: ['mate de la coz', 'mate ahogado'],
    definition: 'Mate de caballo contra un rey que no tiene adónde ir porque está rodeado por sus propias piezas.',
  },
  {
    id: 'scholars-mate',
    term: 'Mate del Pastor',
    forms: ['mate del pastor'],
    definition:
      'Mate rápido con dama y alfil en f7, como en 1.e4 e5 2.Ac4 Cc6 3.Dh5 Cf6 4.Dxf7#. Defender f7 a tiempo deshace la amenaza.',
  },

  // Tactics
  {
    id: 'tactics',
    term: 'táctica',
    forms: ['táctica', 'tácticas', 'táctico', 'tácticos', 'tácticamente'],
    definition:
      'Secuencia corta y forzada de jugadas que gana material o da mate, con motivos como la horquilla, la clavada y el ataque doble.',
  },
  {
    id: 'pin',
    term: 'clavada',
    forms: [
      'clavada',
      'clavadas',
      'clavado',
      'clavados',
      'clavar',
      'clava',
      'clavan',
      'clavamos',
      'clavó',
      'clavando',
    ],
    definition:
      'Una pieza no puede moverse sin exponer a otra más valiosa que está detrás. Si la de atrás es el rey, la clavada es absoluta y mover la pieza clavada es ilegal.',
  },
  {
    id: 'skewer',
    term: 'enfilada',
    forms: ['enfilada', 'enfiladas'],
    definition:
      'Lo contrario de la clavada: la pieza más valiosa está adelante, es atacada y, al moverse, deja que capturen la de atrás.',
  },
  {
    id: 'fork',
    term: 'horquilla',
    forms: ['horquilla', 'horquillas'],
    definition:
      'Una pieza que ataca a dos o más piezas rivales a la vez. La más famosa es la horquilla de caballo, que no se puede bloquear.',
  },
  {
    id: 'double-attack',
    term: 'ataque doble',
    forms: ['ataque doble', 'ataques dobles', 'doble ataque'],
    definition: 'Una jugada que crea dos amenazas a la vez. El rival solo puede responder a una de ellas.',
  },
  {
    id: 'discovered-attack',
    term: 'ataque a la descubierta',
    forms: ['ataque a la descubierta', 'ataque descubierto', 'ataques descubiertos', 'descubierta'],
    definition:
      'Una pieza se aparta y descubre el ataque de otra que estaba detrás. Es todavía más fuerte cuando la pieza que se mueve también amenaza algo.',
  },
  {
    id: 'x-ray',
    term: 'rayos X',
    forms: ['rayos x', 'rayo x'],
    definition:
      'Una torre, alfil o dama actúa a través de otra pieza en la misma línea, atacando o defendiendo la casilla de atrás en cuanto la del medio se aparta.',
  },
  {
    id: 'overloading',
    term: 'sobrecarga',
    forms: ['sobrecarga', 'sobrecargada', 'sobrecargado', 'sobrecargadas', 'sobrecargados'],
    definition: 'Una pieza con demasiadas tareas de defensa. Si la obligan a atender una, abandona la otra.',
  },
  {
    id: 'intermezzo',
    term: 'jugada intermedia',
    forms: ['jugada intermedia', 'jugadas intermedias', 'zwischenzug', 'intermezzo'],
    definition:
      'En vez de la respuesta esperada (como recapturar una pieza), una jugada con una amenaza más fuerte que el rival tiene que atender primero.',
  },
  {
    id: 'sacrifice',
    term: 'sacrificio',
    forms: [
      'sacrificio',
      'sacrificios',
      'sacrificar',
      'sacrifica',
      'sacrifican',
      'sacrificamos',
      'sacrificó',
      'sacrificando',
      'sacrificado',
      'sacrificada',
    ],
    definition: 'Entregar material a propósito para conseguir algo mayor: ataque al rey, mate o una ventaja duradera.',
  },
  {
    id: 'trap',
    term: 'trampa',
    forms: ['trampa', 'trampas', 'celada', 'celadas'],
    definition:
      'Línea en la que la jugada natural del rival es justo la que pierde material o lleva al mate. Solo funciona si cae en ella.',
  },
  {
    id: 'blockade',
    term: 'bloqueo',
    forms: ['bloqueo', 'bloqueador', 'bloqueadora'],
    definition:
      'Colocar una pieza, de preferencia un caballo, en la casilla justo delante de un peón rival (sobre todo uno pasado o aislado) para que no avance.',
  },

  // Material
  {
    id: 'material',
    term: 'material',
    forms: ['material', 'ventaja material', 'ventaja de material'],
    definition:
      'La suma del valor de las piezas de cada bando: peón 1, caballo y alfil 3, torre 5, dama 9. Quien tiene más tiene ventaja material.',
  },
  {
    id: 'trade',
    term: 'cambio',
    forms: ['cambio', 'cambios'],
    blockers: ['a cambio', 'en cambio', 'cambio de plan', 'cambio de planes'],
    definition:
      'Capturar una pieza y que el rival recapture la tuya, de valor parecido. Quien ataca suele evitar los cambios; quien tiene ventaja material suele buscarlos.',
  },
  {
    id: 'the-exchange',
    term: 'ganar la calidad',
    forms: [
      'ganar la calidad',
      'gana la calidad',
      'ganó la calidad',
      'perder la calidad',
      'pierde la calidad',
      'entregar la calidad',
      'entrega la calidad',
      'sacrificio de calidad',
      'sacrificio de la calidad',
      'sacrificar la calidad',
      'sacrifica la calidad',
      'calidad de más',
      'calidad de ventaja',
    ],
    definition:
      'La diferencia entre una torre y una pieza menor. Ganar la calidad es quedarse con la torre rival entregando a cambio un alfil o un caballo.',
  },
  {
    id: 'simplification',
    term: 'simplificar',
    forms: ['simplificar', 'simplifica', 'simplifican', 'simplificación', 'simplificando', 'simplificamos'],
    definition:
      'Cambiar piezas para que la posición quede más simple, normalmente cuando se tiene ventaja y se quiere llegar a un final ganado.',
  },

  // Openings
  {
    id: 'gambit',
    term: 'gambito',
    forms: ['gambito', 'gambitos'],
    definition: 'Apertura en la que se entrega material, casi siempre un peón, a cambio de desarrollo rápido, centro o ataque.',
  },
  {
    id: 'countergambit',
    term: 'contragambito',
    forms: ['contragambito', 'contragambitos', 'contra-gambito', 'contra-gambitos'],
    definition:
      'Gambito ofrecido por las negras, en general como respuesta a un gambito de las blancas. Un ejemplo es el Contragambito Albin, 1.d4 d5 2.c4 e5.',
  },
  {
    id: 'transposition',
    term: 'transposición',
    forms: ['transposición', 'transposiciones', 'transponer', 'transpone', 'transponiendo'],
    definition: 'Llegar a una posición conocida por otro orden de jugadas.',
  },
  {
    id: 'main-line',
    term: 'línea principal',
    forms: ['línea principal', 'líneas principales'],
    definition: 'La continuación más jugada y más estudiada a partir de una posición.',
  },
  {
    id: 'hypermodern',
    term: 'hipermoderno',
    forms: ['hipermoderno', 'hipermoderna', 'hipermodernos', 'hipermodernas'],
    definition:
      'Escuela que controla el centro a distancia, con alfiles en fianchetto y caballos, en vez de ocuparlo enseguida con peones, para atacarlo después. Ejemplos: la India de Rey y la Réti.',
  },

  // Strategy and time
  {
    id: 'development',
    term: 'desarrollo',
    forms: [
      'desarrollo',
      'desarrollar',
      'desarrolla',
      'desarrollan',
      'desarrollamos',
      'desarrollando',
      'desarrollaron',
      'desarrollado',
      'desarrollada',
      'desarrollados',
      'desarrolladas',
    ],
    definition:
      'Sacar caballos y alfiles de sus casillas iniciales y llevarlos a casillas activas. En la apertura, quien se desarrolla más rápido suele marcar el ritmo.',
  },
  {
    id: 'tempo',
    term: 'tiempo',
    forms: ['tiempo', 'tiempos', 'ganancia de tiempo'],
    blockers: [
      'al mismo tiempo',
      'mismo tiempo',
      'todo el tiempo',
      'a tiempo',
      'con el tiempo',
      'mucho tiempo',
      'poco tiempo',
      'algún tiempo',
      'tiempo justo',
    ],
    definition:
      'Una jugada, como unidad de ventaja en la apertura. Ganar un tiempo es hacer una jugada útil que obliga al rival a gastar la suya respondiendo.',
  },
  {
    id: 'initiative',
    term: 'iniciativa',
    forms: ['iniciativa'],
    definition: 'Ser quien hace las amenazas: el rival pasa sus jugadas respondiendo en vez de seguir sus propios planes.',
  },
  {
    id: 'space',
    term: 'espacio',
    forms: ['espacio', 'ventaja de espacio'],
    definition:
      'Las casillas que controlas, sobre todo en el campo rival. Con más espacio, tus piezas tienen más lugares para maniobrar.',
  },
  {
    id: 'plan',
    term: 'plan',
    forms: ['plan', 'planes'],
    definition:
      'La idea de mediano plazo que guía las jugadas: dónde atacar, qué peón avanzar, qué piezas cambiar. En la apertura, es saber qué hacer cuando se acaban las jugadas memorizadas.',
  },
  {
    id: 'compensation',
    term: 'compensación',
    forms: ['compensación', 'compensaciones'],
    definition: 'Lo que un bando recibe por el material entregado: desarrollo, ataque, iniciativa o una estructura mejor.',
  },
  {
    id: 'weakness',
    term: 'debilidad',
    forms: ['debilidad', 'debilidades'],
    definition: 'Peón o casilla difícil de defender, que se convierte en blanco del rival. Una posición con pocas debilidades se llama sólida.',
  },
  {
    id: 'counterplay',
    term: 'contrajuego',
    forms: ['contrajuego', 'contra-juego'],
    definition: 'Posibilidades activas del bando que está siendo presionado, que obligan al rival a dividir su atención.',
  },
  {
    id: 'counterattack',
    term: 'contraataque',
    forms: [
      'contraataque',
      'contraataques',
      'contraatacar',
      'contraataca',
      'contraatacan',
      'contraatacamos',
      'contra-ataque',
      'contra-ataques',
    ],
    definition: 'Responder a un ataque con un ataque propio en vez de solo defenderse.',
  },
  {
    id: 'waiting-move',
    term: 'jugada de espera',
    forms: ['jugada de espera', 'jugadas de espera'],
    definition:
      'Jugada útil y sin compromiso, hecha para pasar el turno y esperar que el rival se comprometa o empeore su propia posición.',
  },
  {
    id: 'zugzwang',
    term: 'zugzwang',
    forms: ['zugzwang'],
    definition:
      'Cuando cualquier jugada empeora la posición de quien tiene que mover; si pudiera pasar el turno, estaría mejor. Aparece sobre todo en los finales.',
  },
]
