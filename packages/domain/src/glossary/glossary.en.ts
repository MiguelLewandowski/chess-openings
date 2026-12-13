import type { GlossaryTerm } from './GlossaryTerm'

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

// "open e-file", "half-open c-file": the comments often name the file by its letter. The hyphen
// reads as a space, so "e-file" and "e file" are the same form.
const withFile = (before: string) => FILES.map((file) => `${before} ${file}-file`)

// The same concepts and ids as GLOSSARY_PT, written for English lessons. Left out on purpose:
// words too common in everyday English to mark safely, such as a bare "break" (it would also
// catch "break the pin") or "the exchange" alone (it means a trade as often as rook for minor piece).
export const GLOSSARY_EN: GlossaryTerm[] = [
  // Files, diagonals and squares
  {
    id: 'open-file',
    term: 'open file',
    forms: ['open file', 'open files', ...withFile('open')],
    definition:
      'A file with no pawns of either color. A rook or queen placed on it has a clear road into the enemy camp.',
  },
  {
    id: 'half-open-file',
    term: 'half-open file',
    forms: [
      'half-open file',
      'half-open files',
      'semi-open file',
      'semi-open files',
      'semiopen file',
      'semiopen files',
      ...withFile('half-open'),
      ...withFile('semi-open'),
    ],
    definition:
      'A file where only one side still has a pawn. The side with no pawn there uses the file for a rook to pressure the enemy pawn.',
  },
  {
    id: 'long-diagonal',
    term: 'long diagonal',
    forms: ['long diagonal', 'long diagonals'],
    definition:
      'The two longest diagonals on the board, a1–h8 and h1–a8. They run through the center, so a bishop on one of them (often fianchettoed) has huge range.',
  },
  {
    id: 'center',
    term: 'center',
    forms: ['center', 'centre', 'central squares'],
    definition:
      'The squares d4, d5, e4 and e5, and in a wider sense the squares around them. Pieces and pawns in the center reach more squares and help control the whole board.',
  },
  {
    id: 'classical-center',
    term: 'classical center',
    forms: ['classical center', 'classical centre'],
    definition:
      'Both central pawns side by side on d4 and e4 (or d5 and e5 for Black). It controls a lot of squares, but becomes a target if it lacks support.',
  },
  {
    id: 'kingside',
    term: 'kingside',
    forms: ['kingside', 'king side', "king's side"],
    definition: 'The half of the board from the e-file to the h-file, the side where the king starts the game.',
  },
  {
    id: 'queenside',
    term: 'queenside',
    forms: ['queenside', 'queen side', "queen's side"],
    definition: 'The half of the board from the a-file to the d-file, the side where the queen starts the game.',
  },
  {
    id: 'weak-square',
    term: 'weak square',
    forms: ['weak square', 'weak squares'],
    definition:
      'A square you can no longer defend with pawns, because the pawns next to it have advanced or gone. The opponent can settle a piece there without being chased away.',
  },
  {
    id: 'strong-square',
    term: 'strong square',
    forms: ['strong square', 'strong squares'],
    definition:
      'A square no enemy pawn can attack anymore, where one of your pieces stands well. It is the flip side of a weak square.',
  },
  {
    id: 'outpost',
    term: 'outpost',
    forms: ['outpost', 'outposts'],
    definition:
      "A strong square in the opponent's half, protected by one of your pawns and out of reach of the enemy pawns. It is the ideal spot for a knight.",
  },
  {
    id: 'hole',
    term: 'hole',
    forms: ['hole', 'holes'],
    definition:
      'A weak square in your own camp, often near the king, that no pawn can cover anymore. It invites an enemy piece to settle in.',
  },
  {
    id: 'f7-square',
    term: 'f7 square',
    forms: ['f7 square', 'f2 square', 'f7 point', 'f2 point'],
    definition:
      "At the start of the game, f7 (or f2 for White) is defended only by the king. That makes it the favorite target of quick attacks like Scholar's Mate.",
  },

  // Pawns
  {
    id: 'pawn-structure',
    term: 'pawn structure',
    forms: ['pawn structure', 'pawn structures', 'structure', 'structures'],
    definition:
      "How both sides' pawns are placed. Since pawns never move back, the structure changes slowly and points to each side's plans and the best squares for the pieces.",
  },
  {
    id: 'carlsbad-structure',
    term: 'Carlsbad structure',
    forms: ['carlsbad structure', 'carlsbad structures', 'carlsbad'],
    definition:
      "One side has a d-pawn and no c-pawn; the other, c- and d-pawns and no e-pawn: c6/d5 vs d4 in the Queen's Gambit Declined, c3/d4 vs d5 in the Caro-Kann Exchange. The side without the c-pawn typically plays the minority attack.",
  },
  {
    id: 'central-pawn',
    term: 'central pawn',
    forms: ['central pawn', 'central pawns', 'center pawn', 'center pawns', 'centre pawn', 'centre pawns'],
    definition: 'The pawns on the d- and e-files. They do most of the fighting for the center in the opening.',
  },
  {
    id: 'isolated-pawn',
    term: 'isolated pawn',
    forms: ['isolated pawn', 'isolated pawns', "isolated queen's pawn", 'isolated d-pawn', 'isolani'],
    definition:
      'A pawn with no friendly pawns on the files next to it, so no pawn can defend it. It often becomes a target, but it gives the pieces space and active squares.',
  },
  {
    id: 'doubled-pawns',
    term: 'doubled pawns',
    forms: ['doubled pawns', 'doubled pawn'],
    definition:
      'Two pawns of the same color on the same file, one in front of the other. They cannot defend each other and the front one blocks the back one, so they are usually a weakness.',
  },
  {
    id: 'passed-pawn',
    term: 'passed pawn',
    forms: ['passed pawn', 'passed pawns', 'passer', 'passers'],
    definition:
      'A pawn with no enemy pawn in front of it, either on its own file or on the files next to it. Only pieces can stop it from reaching promotion.',
  },
  {
    id: 'backward-pawn',
    term: 'backward pawn',
    forms: ['backward pawn', 'backward pawns'],
    definition:
      'A pawn left behind its neighbors that cannot advance safely, because the square in front of it is controlled by the opponent. No pawn can defend it.',
  },
  {
    id: 'pawn-chain',
    term: 'pawn chain',
    forms: ['pawn chain', 'pawn chains'],
    definition:
      'Pawns on a diagonal, each one protecting the one in front (like d4 and e5). Its weak point is the base, the rear pawn, which no pawn protects.',
  },
  {
    id: 'pawn-majority',
    term: 'pawn majority',
    forms: ['pawn majority', 'pawn majorities', 'queenside majority', 'kingside majority'],
    definition:
      'Having more pawns than the opponent on one wing. A healthy majority can advance and create a passed pawn.',
  },
  {
    id: 'minority-attack',
    term: 'minority attack',
    forms: ['minority attack', 'minority attacks'],
    definition:
      'Pushing fewer pawns against the enemy majority on the same wing, like the a- and b-pawns against a, b and c. The goal is to trade and leave the other side with a weak pawn.',
  },
  {
    id: 'pawn-break',
    term: 'pawn break',
    forms: ['pawn break', 'pawn breaks', 'pawn lever', 'pawn levers'],
    definition:
      "A pawn advance that challenges the enemy chain or center to open lines. In the French, ...c5 and ...f6 are Black's typical breaks.",
  },
  {
    id: 'pawn-storm',
    term: 'pawn storm',
    forms: ['pawn storm', 'pawn storms', 'pawn avalanche'],
    definition: 'Pushing several pawns together against the castled enemy king to open lines toward it.',
  },
  {
    id: 'promotion',
    term: 'promotion',
    forms: ['promotion', 'promotions', 'promote', 'promotes', 'promoted', 'promoting'],
    definition:
      'When a pawn reaches the last rank, it becomes a queen, rook, bishop or knight, whichever the player chooses (almost always a queen).',
  },
  {
    id: 'en-passant',
    term: 'en passant',
    forms: ['en passant'],
    definition:
      'A special capture: if a pawn moves two squares and lands next to an enemy pawn, that pawn can take it as if it had moved only one. It is allowed only on the very next move.',
  },
  {
    id: 'poisoned-pawn',
    term: 'poisoned pawn',
    forms: ['poisoned pawn', 'poisoned pawns'],
    definition: 'A pawn that looks free, but taking it costs dearly: time, a piece or an attack on the king.',
  },

  // Pieces
  {
    id: 'minor-piece',
    term: 'minor piece',
    forms: ['minor piece', 'minor pieces'],
    definition: 'A bishop or a knight. Each is worth about three pawns.',
  },
  {
    id: 'major-piece',
    term: 'major piece',
    forms: ['major piece', 'major pieces', 'heavy piece', 'heavy pieces'],
    definition: 'A rook or a queen, the most valuable pieces after the king (about five and nine pawns).',
  },
  {
    id: 'good-bishop',
    term: 'good bishop',
    forms: ['good bishop', 'good bishops'],
    definition:
      'A bishop whose central pawns stand on squares of the other color. Its diagonals stay open, with no pawns of its own in the way.',
  },
  {
    id: 'bad-bishop',
    term: 'bad bishop',
    forms: ['bad bishop', 'bad bishops'],
    definition:
      'A bishop hemmed in by its own pawns, fixed on squares of its color. In the French, it is the c8-bishop behind the pawns on e6 and d5.',
  },
  {
    id: 'bishop-pair',
    term: 'bishop pair',
    forms: ['bishop pair', 'pair of bishops', 'two bishops'],
    definition:
      'Having both bishops against bishop and knight or two knights. Together they cover both colors and, in open positions, are usually worth a small edge.',
  },
  {
    id: 'fianchetto',
    term: 'fianchetto',
    forms: ['fianchetto', 'fianchettos', 'fianchettoes', 'fianchettoed', 'fianchettoing'],
    definition:
      'Moving the b- or g-pawn up one square and putting the bishop on b2 or g2 (b7 or g7 for Black). From there the bishop controls the long diagonal.',
  },
  {
    id: 'hanging-piece',
    term: 'hanging piece',
    forms: ['hanging piece', 'hanging pieces', 'loose piece', 'loose pieces'],
    definition: 'A piece that is attacked and undefended, so it can be captured for free.',
  },

  // King and castling
  {
    id: 'castling',
    term: 'castling',
    forms: ['castling', 'castle', 'castles', 'castled'],
    definition:
      'A special move of the king and a rook: the king moves two squares toward the rook, and the rook jumps to its other side. It shelters the king and brings the rook into play.',
  },
  {
    id: 'kingside-castling',
    term: 'kingside castling',
    forms: [
      'kingside castling',
      'castle kingside',
      'castles kingside',
      'castled kingside',
      'castling kingside',
      'castle short',
      'castles short',
      'castled short',
      'castling short',
      'short castling',
    ],
    definition:
      'Castling on the kingside: the king goes to g1 (g8) and the rook to f1 (f8). It is the most common kind and the quickest to prepare.',
  },
  {
    id: 'queenside-castling',
    term: 'queenside castling',
    forms: [
      'queenside castling',
      'castle queenside',
      'castles queenside',
      'castled queenside',
      'castling queenside',
      'castle long',
      'castles long',
      'castled long',
      'castling long',
      'long castling',
    ],
    definition:
      'Castling on the queenside: the king goes to c1 (c8) and the rook to d1 (d8). The rook lands right on the d-file, but the king is usually a bit more exposed.',
  },
  {
    id: 'opposite-castling',
    term: 'opposite-side castling',
    forms: [
      'opposite-side castling',
      'opposite castling',
      'castled on opposite sides',
      'castling on opposite sides',
      'castle on opposite sides',
    ],
    definition:
      'When the kings castle on different wings. It often turns into a race, with each side throwing its pawns at the other king.',
  },
  {
    id: 'king-safety',
    term: 'king safety',
    forms: ['king safety', "king's safety", 'safety of the king'],
    definition:
      'How well the king is protected: pawns in front, pieces nearby and few open lines leading to it. In the opening, castling early is the usual way to get it.',
  },
  {
    id: 'check',
    term: 'check',
    forms: ['check', 'checks'],
    blockers: ['check out', 'checks out', 'keep in check', 'keeps in check', 'held in check'],
    definition:
      'An attack on the king. The side in check must deal with it right away: move the king, block with a piece or capture the checking piece.',
  },
  {
    id: 'checkmate',
    term: 'checkmate',
    forms: ['checkmate', 'checkmates', 'checkmated', 'mate', 'mates', 'mated'],
    definition: 'A check the king cannot escape. The game ends right there.',
  },
  {
    id: 'discovered-check',
    term: 'discovered check',
    forms: ['discovered check', 'discovered checks'],
    definition:
      'A piece moves out of the way and uncovers a check from the piece behind it. Since the king must be dealt with, the piece that moved is free to grab whatever it wants.',
  },
  {
    id: 'double-check',
    term: 'double check',
    forms: ['double check', 'double checks'],
    definition: 'A check from two pieces at once. The only defense is to move the king.',
  },
  {
    id: 'back-rank-mate',
    term: 'back-rank mate',
    forms: ['back-rank mate', 'back-rank mates', 'back-rank checkmate', 'mate on the back rank'],
    definition: 'Mate by a rook or queen on the first (or eighth) rank against a king trapped behind its own pawns.',
  },
  {
    id: 'smothered-mate',
    term: 'smothered mate',
    forms: ['smothered mate', 'smothered mates'],
    definition: 'Mate by a knight against a king that cannot move because it is boxed in by its own pieces.',
  },
  {
    id: 'scholars-mate',
    term: "Scholar's Mate",
    forms: ["scholar's mate", 'scholar’s mate', 'scholars mate'],
    definition:
      'A quick mate with queen and bishop on f7, as in 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6 4.Qxf7#. Defending f7 in time stops the threat.',
  },

  // Tactics
  {
    id: 'tactics',
    term: 'tactics',
    forms: ['tactic', 'tactics', 'tactical', 'tactically'],
    definition:
      'A short, forcing sequence of moves that wins material or gives mate, built on motifs like the fork, the pin and the double attack.',
  },
  {
    id: 'pin',
    term: 'pin',
    forms: ['pin', 'pins', 'pinned', 'pinning'],
    definition:
      'A piece cannot move without exposing a more valuable piece behind it. If the piece behind is the king, the pin is absolute and moving the pinned piece is illegal.',
  },
  {
    id: 'skewer',
    term: 'skewer',
    forms: ['skewer', 'skewers', 'skewered', 'skewering'],
    definition:
      'The reverse of a pin: the more valuable piece is in front, gets attacked and, when it moves away, the piece behind it can be taken.',
  },
  {
    id: 'fork',
    term: 'fork',
    forms: ['fork', 'forks', 'forked', 'forking'],
    definition:
      'One piece attacking two or more enemy pieces at once. The best known is the knight fork, which cannot be blocked.',
  },
  {
    id: 'double-attack',
    term: 'double attack',
    forms: ['double attack', 'double attacks'],
    definition: 'A move that creates two threats at once. The opponent can only answer one of them.',
  },
  {
    id: 'discovered-attack',
    term: 'discovered attack',
    forms: ['discovered attack', 'discovered attacks', 'discovery'],
    definition:
      'A piece moves out of the way and reveals an attack by the piece behind it. It is even stronger when the piece that moves also threatens something.',
  },
  {
    id: 'x-ray',
    term: 'x-ray',
    forms: ['x-ray', 'x-rays'],
    definition:
      'A rook, bishop or queen acting through another piece on the same line, attacking or defending the square behind as soon as the piece in between moves.',
  },
  {
    id: 'overloading',
    term: 'overloading',
    forms: ['overloading', 'overload', 'overloads', 'overloaded'],
    definition: 'A piece with too many defensive jobs. If it is forced to take care of one, it abandons the other.',
  },
  {
    id: 'intermezzo',
    term: 'in-between move',
    forms: ['in-between move', 'in-between moves', 'intermediate move', 'intermediate moves', 'zwischenzug', 'intermezzo'],
    definition:
      'Instead of the expected reply (like recapturing a piece), a move with a stronger threat that the opponent has to deal with first.',
  },
  {
    id: 'sacrifice',
    term: 'sacrifice',
    forms: ['sacrifice', 'sacrifices', 'sacrificed', 'sacrificing', 'sac', 'sacs'],
    definition: 'Giving up material on purpose to get something bigger: an attack on the king, mate or a lasting advantage.',
  },
  {
    id: 'trap',
    term: 'trap',
    forms: ['trap', 'traps'],
    definition:
      "A line where the opponent's natural move is exactly the one that loses material or walks into mate. It only works if they fall for it.",
  },
  {
    id: 'blockade',
    term: 'blockade',
    forms: ['blockade', 'blockades', 'blockaded', 'blockading', 'blockader'],
    definition:
      'Placing a piece, ideally a knight, on the square right in front of an enemy pawn (above all a passed or isolated one) so it cannot advance.',
  },

  // Material
  {
    id: 'material',
    term: 'material',
    forms: ['material', 'material advantage'],
    definition:
      "The total value of each side's pieces: pawn 1, knight and bishop 3, rook 5, queen 9. Whoever has more has a material advantage.",
  },
  {
    id: 'trade',
    term: 'trade',
    forms: ['trade', 'trades', 'exchange', 'exchanges'],
    blockers: ['in exchange'],
    definition:
      'Capturing a piece and having yours captured back, of similar value. The attacking side usually avoids trades; the side ahead in material usually looks for them.',
  },
  {
    id: 'the-exchange',
    term: 'win the exchange',
    forms: [
      'win the exchange',
      'wins the exchange',
      'won the exchange',
      'winning the exchange',
      'lose the exchange',
      'loses the exchange',
      'lost the exchange',
      'give up the exchange',
      'gives up the exchange',
      'exchange sacrifice',
      'exchange sacrifices',
      'sacrifice the exchange',
      'sacrifices the exchange',
      'up the exchange',
      'the exchange up',
      'an exchange up',
    ],
    definition:
      "The difference between a rook and a minor piece. Winning the exchange means taking the opponent's rook while giving up a bishop or knight for it.",
  },
  {
    id: 'simplification',
    term: 'simplify',
    forms: ['simplify', 'simplifies', 'simplified', 'simplifying', 'simplification'],
    definition: 'Trading pieces to make the position simpler, usually when you are ahead and want to reach a won endgame.',
  },

  // Openings
  {
    id: 'gambit',
    term: 'gambit',
    forms: ['gambit', 'gambits'],
    definition: 'An opening where material is given up, almost always a pawn, in return for quick development, the center or an attack.',
  },
  {
    id: 'countergambit',
    term: 'countergambit',
    forms: ['countergambit', 'countergambits', 'counter-gambit', 'counter-gambits'],
    definition:
      'A gambit offered by Black, usually in reply to a gambit by White. One example is the Albin Countergambit, 1.d4 d5 2.c4 e5.',
  },
  {
    id: 'transposition',
    term: 'transposition',
    forms: ['transposition', 'transpositions', 'transpose', 'transposes', 'transposed', 'transposing'],
    definition: 'Reaching a known position through a different move order.',
  },
  {
    id: 'main-line',
    term: 'main line',
    forms: ['main line', 'main lines', 'mainline'],
    definition: 'The most played and most studied continuation from a position.',
  },
  {
    id: 'hypermodern',
    term: 'hypermodern',
    forms: ['hypermodern', 'hypermoderns'],
    definition:
      "A school that controls the center from a distance, with fianchettoed bishops and knights, instead of occupying it with pawns right away, so it can attack it later. Examples: the King's Indian and the Réti.",
  },

  // Strategy and time
  {
    id: 'development',
    term: 'development',
    forms: ['development', 'develop', 'develops', 'developed', 'developing'],
    definition:
      'Bringing the knights and bishops off their starting squares to active posts. In the opening, whoever develops faster usually sets the pace.',
  },
  {
    id: 'tempo',
    term: 'tempo',
    forms: ['tempo', 'tempi', 'tempos'],
    definition:
      'One move, as a unit of advantage in the opening. Gaining a tempo means making a useful move that forces the opponent to spend theirs replying.',
  },
  {
    id: 'initiative',
    term: 'initiative',
    forms: ['initiative'],
    definition: 'Being the one making threats: the opponent spends their moves answering instead of following their own plans.',
  },
  {
    id: 'space',
    term: 'space',
    forms: ['space', 'space advantage'],
    definition:
      "The squares you control, especially in the opponent's half. With more space, your pieces have more room to maneuver.",
  },
  {
    id: 'plan',
    term: 'plan',
    forms: ['plan', 'plans'],
    definition:
      'The medium-term idea that guides your moves: where to attack, which pawn to push, which pieces to trade. In the opening, it is knowing what to do once the memorized moves run out.',
  },
  {
    id: 'compensation',
    term: 'compensation',
    forms: ['compensation'],
    definition: 'What a side gets for the material it gave up: development, attack, initiative or a better structure.',
  },
  {
    id: 'weakness',
    term: 'weakness',
    forms: ['weakness', 'weaknesses'],
    definition: 'A pawn or square that is hard to defend and becomes a target. A position with few weaknesses is called solid.',
  },
  {
    id: 'counterplay',
    term: 'counterplay',
    forms: ['counterplay', 'counter-play'],
    definition: 'Active chances for the side under pressure, which force the opponent to split their attention.',
  },
  {
    id: 'counterattack',
    term: 'counterattack',
    forms: [
      'counterattack',
      'counterattacks',
      'counterattacked',
      'counterattacking',
      'counter-attack',
      'counter-attacks',
    ],
    definition: 'Answering an attack with an attack of your own instead of just defending.',
  },
  {
    id: 'waiting-move',
    term: 'waiting move',
    forms: ['waiting move', 'waiting moves'],
    definition:
      'A useful, noncommittal move made to pass the turn and wait for the opponent to commit or make their own position worse.',
  },
  {
    id: 'zugzwang',
    term: 'zugzwang',
    forms: ['zugzwang'],
    definition:
      'When any move makes things worse for the side to play; if they could pass, they would be better off. It shows up mostly in endgames.',
  },
]
