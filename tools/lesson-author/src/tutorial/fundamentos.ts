import type { Tutorial } from './pgn'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

// "Fundamentals": the course after "Primeiros passos", for someone who knows how the pieces
// move and wants to reach the point of studying an opening. The order follows what the best
// beginner curricula share (Lichess Learn and Practice, ChessKid, the Steps Method, the FIDE
// Chess in Education units): material, check and its three answers, the basic mates, the
// opening principles with the quick mates they prevent, the tactics, the first pawn endings
// and, last, how an opening course of this app works.
//
// Every move is played in chess.js, every `proof` is checked on the board and every practice
// step is judged by Stockfish (check.ts and its test), so a lesson cannot teach a wrong move.
export const FUNDAMENTOS: Tutorial = {
  studyName: 'Fundamentos: do primeiro lance à primeira abertura',
  lessons: [
    {
      title: 'Quanto vale cada peça',
      demo: {
        fen: '4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1',
        moves: [
          {
            san: 'Nxd5',
            comment:
              'Cada peça tem um valor em pontos: peão 1, cavalo 3, bispo 3, torre 5 e dama 9. Aqui um cavalo, que vale 3, capturou uma dama, que vale 9.',
            arrows: ['Gc3d5'],
          },
          {
            san: 'Kd7',
            comment: 'O rei não tem preço: perder o rei é perder a partida. Por isso ele fica fora da conta.',
          },
        ],
      },
      practice: {
        title: 'capture a peça que vale mais',
        fen: '7k/8/8/3n4/r7/8/8/3Q2K1 w - - 0 1',
        intro: 'Sua dama pode capturar a torre ou o cavalo, e nenhum dos dois está defendido. Fique com a peça que vale mais.',
        steps: [
          {
            accept: ['Qxa4'],
            comment: 'Isso! A torre vale 5, o cavalo vale 3.',
            engine: 'best',
            reply: { san: 'Nb4', comment: 'O cavalo saiu de d5, mas parou numa casa que ninguém defende. Capture-o também.' },
          },
          { accept: ['Qxb4'], comment: 'Perfeito: peça sem defesa é ponto de graça.' },
        ],
      },
    },
    {
      title: 'Trocas boas e trocas ruins',
      demo: {
        fen: '4k3/8/3p4/4n3/8/8/8/4R1K1 w - - 0 1',
        moves: [
          {
            san: 'Rxe5+',
            comment: 'Antes de capturar, olhe quem defende a peça. Este cavalo tem a proteção do peão de d6.',
            arrows: ['Ge1e5', 'Rd6e5'],
          },
          {
            san: 'dxe5',
            comment: 'Você entregou a torre (5) e levou o cavalo (3): perdeu 2 pontos. Isso é uma troca ruim.',
          },
        ],
      },
      practice: {
        title: 'troque para cima',
        fen: '6k1/5pp1/1p3r1p/2n5/3B4/8/5PPP/2R3K1 w - - 0 1',
        intro:
          'A torre de f6 e o cavalo de c5 estão defendidos por peões. Uma troca boa é dar uma peça barata por uma cara. Qual captura ganha mais pontos?',
        steps: [
          {
            accept: ['Bxf6'],
            comment: 'Isso! O bispo (3) levou a torre (5). Mesmo que o peão recapture, você ganhou 2 pontos.',
            engine: 'best',
          },
        ],
      },
    },
    {
      title: 'Xeque: fugir, bloquear ou capturar',
      demo: {
        fen: '2b1k3/8/8/8/8/3B4/8/R3K3 w - - 0 1',
        moves: [
          { san: 'Bb5+', comment: 'Xeque! O rei atacado precisa se salvar já. Existem só três saídas.', arrows: ['Gd3b5', 'Rb5e8'], proof: { check: true } },
          { san: 'Bd7', comment: 'Primeira saída: bloquear. O bispo preto entrou no caminho do ataque.', arrows: ['Gc8d7'] },
          { san: 'Bxd7+', comment: 'O bispo branco capturou o bloqueio e deu xeque de novo.', proof: { check: true } },
          { san: 'Kxd7', comment: 'Segunda saída: capturar a peça que dá xeque. Aqui o próprio rei capturou.', arrows: ['Ge8d7'] },
          { san: 'Ra7+', comment: 'Mais um xeque, agora da torre.', arrows: ['Ga1a7'], proof: { check: true } },
          { san: 'Kc6', comment: 'Terceira saída: fugir para uma casa que ninguém ataca.', arrows: ['Gd7c6'] },
        ],
      },
      practice: {
        title: 'saia dos três xeques',
        fen: 'r1bq1rk1/pp3ppp/3b4/4n3/8/8/PPP2PPP/RNBQKBNR b KQ - 0 1',
        intro: 'As pretas vão atacar o seu rei. Responda a cada xeque do jeito que o comentário pedir.',
        opening: { san: 'Nd3+', comment: 'Xeque do cavalo! Capture quem está dando xeque com o bispo de f1.', arrows: ['Rd3e1'] },
        steps: [
          {
            accept: ['Bxd3'],
            comment: 'Isso! Capturar a peça atacante resolve o xeque e ainda ganha material.',
            reply: { san: 'Re8+', comment: 'Agora a torre dá xeque pela coluna e. Bloqueie o caminho levando o bispo para e2.', arrows: ['Re8e1'] },
          },
          {
            accept: ['Be2'],
            comment: 'Bloqueio feito: o bispo ficou entre a torre e o rei.',
            reply: { san: 'Qa5+', comment: 'Xeque da dama pela diagonal. Desta vez, fuja com o rei para a única casa segura.', arrows: ['Ra5e1'] },
          },
          {
            accept: ['Kf1'],
            comment: 'Muito bem: você usou as três saídas do xeque. Fugir, bloquear e capturar.',
          },
        ],
      },
    },
    {
      title: 'O mate do corredor',
      demo: {
        fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
        moves: [
          {
            san: 'Rd8#',
            comment:
              'Xeque-mate! O rei preto está preso atrás dos próprios peões, como num corredor sem saída. A torre ataca a última fileira e ele não tem para onde ir.',
            arrows: ['Gd1d8'],
            proof: { mate: true },
          },
        ],
      },
      practice: {
        title: 'abra caminho e dê o mate',
        fen: '2r3k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1',
        intro: 'A torre de c8 defende a última fileira. Com duas torres na coluna e, você consegue vencê-la.',
        steps: [
          {
            accept: ['Re8+'],
            comment: 'Isso! Xeque, e a torre preta é obrigada a capturar.',
            proof: { check: true },
            reply: { san: 'Rxe8', comment: 'A defensora saiu do lugar. Agora a segunda torre entra pela coluna livre.' },
          },
          {
            accept: ['Rxe8#'],
            comment: 'Mate do corredor! Para se proteger dele, abra uma janela para o rei, como h3 ou h6.',
            proof: { mate: true },
          },
        ],
      },
    },
    {
      title: 'A escada: mate com duas torres',
      demo: {
        fen: '8/8/4k3/8/8/8/R7/1R4K1 w - - 0 1',
        moves: [
          { san: 'Ra5', comment: 'A torre fecha a quinta fileira: o rei preto não pode mais descer.', arrows: ['Ga2a5'] },
          { san: 'Kd6', comment: 'O rei preto procura uma saída.' },
          { san: 'Rb6+', comment: 'A outra torre dá xeque uma fileira acima. Uma prende, a outra empurra: é o degrau da escada.', arrows: ['Gb1b6'], proof: { check: true } },
          { san: 'Kc7', comment: 'O rei sobe e ataca a torre de b6.' },
          { san: 'Rh6', comment: 'Quando o rei chega perto, a torre foge para o outro lado do tabuleiro e continua fechando a fileira.', arrows: ['Gb6h6'] },
          { san: 'Kd7', comment: 'O rei preto já está preso nas duas últimas fileiras.' },
          { san: 'Ra7+', comment: 'Mais um degrau.', arrows: ['Ga5a7'], proof: { check: true } },
          { san: 'Ke8', comment: 'Só sobrou a última fileira.' },
          { san: 'Rh8#', comment: 'Xeque-mate: uma torre vigia a sétima fileira e a outra ataca a oitava.', arrows: ['Gh6h8'], proof: { mate: true } },
        ],
      },
      practice: {
        title: 'suba a escada',
        fen: '8/8/3k4/R7/8/8/8/1R4K1 w - - 0 1',
        intro: 'A torre de a5 já prende o rei preto acima da quinta fileira. Dê xeque com a outra torre em b6.',
        steps: [
          {
            accept: ['Rb6+'],
            comment: 'Isso! O rei preto precisa subir.',
            proof: { check: true },
            reply: { san: 'Ke7', comment: 'Agora a torre de a5 dá o próximo xeque, na sétima fileira.' },
          },
          {
            accept: ['Ra7+'],
            comment: 'Mais um degrau. Sobrou só a última fileira para o rei.',
            proof: { check: true },
            reply: { san: 'Kd8', comment: 'Termine a escada: leve a torre de b6 até a última fileira.' },
          },
          { accept: ['Rb8#'], comment: 'Xeque-mate com duas torres!', proof: { mate: true } },
        ],
      },
    },
    {
      title: 'Dama e rei: o mate sem afogar',
      demo: {
        fen: 'k7/8/8/8/8/2K5/8/1Q6 w - - 0 1',
        moves: [
          {
            san: 'Qb6',
            comment:
              'Cuidado! O rei preto não está em xeque e não tem nenhuma casa livre. Isso é afogamento, e afogamento é empate. Com uma dama a mais, você jogou fora a vitória.',
            arrows: ['Gb1b6'],
            proof: { stalemate: true },
          },
        ],
      },
      practice: {
        title: 'traga o rei e dê mate',
        fen: 'k7/8/8/2K5/8/8/8/1Q6 w - - 0 1',
        intro: 'A dama sozinha não dá mate: ela precisa da ajuda do rei. Leve o seu rei para c6.',
        steps: [
          {
            accept: ['Kc6'],
            comment: 'Isso! O rei preto ainda tem a casa a7, então não é afogamento.',
            reply: { san: 'Ka7', comment: 'Agora a dama dá mate numa casa protegida pelo seu rei.' },
          },
          {
            accept: ['Qb7#'],
            comment: 'Xeque-mate! O rei preto não pode capturar a dama porque o seu rei a defende.',
            proof: { mate: true },
          },
        ],
      },
    },
    {
      title: 'O mate do pastor e como se defender',
      orientation: 'black',
      demo: {
        fen: START,
        moves: [
          { san: 'e4', comment: 'O mate do pastor é a armadilha mais famosa de quem está começando.' },
          { san: 'e5' },
          { san: 'Bc4', comment: 'O bispo mira f7, a casa mais fraca das pretas: só o rei a defende.', arrows: ['Gc4f7'] },
          { san: 'Nc6' },
          { san: 'Qh5', comment: 'A dama também mira f7. São duas peças contra uma casa defendida só pelo rei.', arrows: ['Gh5f7', 'Gc4f7'] },
          { san: 'Nf6', comment: 'As pretas atacaram a dama, mas esqueceram de f7.' },
          { san: 'Qxf7#', comment: 'Xeque-mate em quatro lances. O rei não pode recapturar porque o bispo protege a dama.', proof: { mate: true } },
        ],
      },
      practice: {
        title: 'defenda-se com as pretas',
        fen: START,
        intro: 'Agora você joga de pretas e as brancas tentam o mate do pastor. Comece respondendo com o peão do rei.',
        opening: { san: 'e4', comment: 'As brancas abriram com 1.e4. Responda com e5.' },
        steps: [
          {
            accept: ['e5'],
            comment: 'Isso! Você também disputa o centro.',
            reply: { san: 'Qh5', comment: 'A dama ataca e5 e f7. Defenda o peão de e5 desenvolvendo o cavalo para c6.', arrows: ['Rh5e5', 'Rh5f7'] },
          },
          {
            accept: ['Nc6'],
            comment: 'Bom: o peão está defendido e o cavalo saiu para o jogo.',
            reply: { san: 'Bc4', comment: 'Agora a ameaça é Dxf7, mate! Bloqueie a diagonal da dama com o peão g6.', arrows: ['Rh5f7', 'Rc4f7'] },
          },
          {
            accept: ['g6'],
            comment: 'Isso! A dama precisa sair, e não há mais mate em f7.',
            reply: { san: 'Qf3', comment: 'A dama voltou a mirar f7 por outro caminho. Defenda desenvolvendo o cavalo de g8 para f6, que fecha a coluna f.', arrows: ['Rf3f7'] },
          },
          {
            accept: ['Nf6'],
            comment: 'Defesa completa, e com uma peça nova no jogo! Quem traz a dama cedo só perde tempo quando a defesa está atenta.',
          },
        ],
      },
    },
    {
      title: 'O garfo do cavalo',
      demo: {
        fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
        moves: [
          {
            san: 'Nc7+',
            comment: 'Garfo: um lance que ataca duas peças ao mesmo tempo. O cavalo dá xeque no rei e ataca a torre de a8.',
            arrows: ['Gc7e8', 'Gc7a8'],
            proof: { check: true, attacks: ['c7>e8', 'c7>a8'] },
          },
          { san: 'Kd7', comment: 'O rei precisa sair do xeque, e a torre fica sozinha.' },
          { san: 'Nxa8', comment: 'O cavalo leva a torre. O garfo funciona melhor quando uma das peças atacadas é o rei.', arrows: ['Gc7a8'] },
        ],
      },
      practice: {
        title: 'garfo no rei e na dama',
        fen: '6k1/5ppp/2N5/3q4/8/8/5PPP/6K1 w - - 0 1',
        intro: 'Procure uma casa de onde o seu cavalo ataque o rei e a dama ao mesmo tempo.',
        steps: [
          {
            accept: ['Ne7+'],
            comment: 'Garfo! Xeque no rei e ataque à dama.',
            engine: 'best',
            proof: { check: true, attacks: ['e7>g8', 'e7>d5'] },
            reply: { san: 'Kf8', comment: 'O rei saiu do xeque. Agora colha o fruto do garfo.' },
          },
          { accept: ['Nxd5'], comment: 'Um cavalo de 3 pontos ganhou uma dama de 9.', engine: 'best' },
        ],
      },
    },
    {
      title: 'Ataque duplo da dama',
      demo: {
        fen: 'r3k3/ppp5/8/8/7b/8/5P2/3QK3 w - - 0 1',
        moves: [
          {
            san: 'Qa4+',
            comment: 'A dama anda em todas as direções, por isso ataca duas coisas com facilidade: o rei pela diagonal e o bispo solto pela fileira.',
            arrows: ['Ga4e8', 'Ga4h4'],
            proof: { check: true, attacks: ['a4>e8', 'a4>h4'] },
          },
          { san: 'c6', comment: 'As pretas bloqueiam o xeque com o peão.' },
          { san: 'Qxh4', comment: 'E o bispo sem defesa cai. Peça solta é o alvo preferido do ataque duplo.', arrows: ['Ga4h4'] },
        ],
      },
      practice: {
        title: 'xeque e ataque',
        fen: 'r3k2r/ppp2ppp/8/8/7b/2P5/PP3PPP/R2Q2K1 w - - 0 1',
        intro: 'O bispo de h4 está sem defesa. Encontre um xeque da dama que também o ataque.',
        steps: [
          {
            accept: ['Qa4+'],
            comment: 'Isso! Xeque pela diagonal e ataque ao bispo pela fileira.',
            engine: 'best',
            proof: { check: true, attacks: ['a4>e8', 'a4>h4'] },
            reply: { san: 'c6', comment: 'O peão bloqueou o xeque. O bispo continua solto.' },
          },
          { accept: ['Qxh4'], comment: 'Peça ganha com um único lance que fazia duas ameaças.' },
        ],
      },
    },
    {
      title: 'A cravada',
      demo: {
        fen: '4k3/7p/2n5/8/3P4/8/8/4KB2 w - - 0 1',
        moves: [
          {
            san: 'Bb5',
            comment: 'Cravada: o cavalo não pode sair de c6, porque o rei atrás dele ficaria em xeque. Está preso no lugar.',
            arrows: ['Gb5e8'],
            proof: { through: ['b5>c6>e8'] },
          },
          { san: 'h6' },
          { san: 'd5', comment: 'Uma peça cravada é um alvo parado. O peão ataca o cavalo, que não pode fugir.', arrows: ['Gd5c6'], proof: { attacks: ['d5>c6'] } },
          { san: 'h5' },
          { san: 'dxc6', comment: 'O cavalo cai por um peão.' },
        ],
      },
      practice: {
        title: 'ataque a peça cravada',
        fen: 'r3k2r/pp3ppp/2n5/1B6/3P4/8/PPP2PPP/R3K2R w KQkq - 0 1',
        intro: 'O seu bispo já crava o cavalo de c6 contra o rei. Ataque o cavalo com um peão.',
        steps: [
          {
            accept: ['d5'],
            comment: 'Isso! O cavalo não pode sair, porque deixaria o rei em xeque.',
            proof: { attacks: ['d5>c6'], through: ['b5>c6>e8'] },
            reply: { san: 'h6', comment: 'As pretas não conseguem salvar o cavalo. Capture-o com o peão.' },
          },
          { accept: ['dxc6'], comment: 'Peça ganha! A cravada transforma uma peça em alvo fixo.' },
        ],
      },
    },
    {
      title: 'O espeto',
      demo: {
        fen: 'q7/8/8/3k4/8/7B/8/4K3 w - - 0 1',
        moves: [
          {
            san: 'Bg2+',
            comment: 'Espeto: o contrário da cravada. A peça da frente é a mais valiosa. O rei leva xeque e precisa sair da diagonal...',
            arrows: ['Gg2a8'],
            proof: { check: true, through: ['g2>d5>a8'] },
          },
          { san: 'Kc5', comment: 'O rei saiu da frente.' },
          { san: 'Bxa8', comment: '...e a dama que estava atrás dele fica desprotegida.', arrows: ['Gg2a8'] },
        ],
      },
      practice: {
        title: 'espete o rei e a torre',
        fen: '8/8/8/8/r2k4/8/8/4K2R w - - 0 1',
        intro: 'O rei e a torre pretos estão na mesma fileira. Dê um xeque que atravesse os dois.',
        steps: [
          {
            accept: ['Rh4+'],
            comment: 'Espeto! O rei tem que sair da quarta fileira.',
            engine: 'best',
            proof: { check: true, through: ['h4>d4>a4'] },
            reply: { san: 'Kc5', comment: 'O rei fugiu e deixou a torre para trás.' },
          },
          { accept: ['Rxa4'], comment: 'A torre caiu. Peças na mesma linha do rei são alvo de espeto.', engine: 'best' },
        ],
      },
    },
    {
      title: 'O ataque descoberto',
      demo: {
        fen: '4k3/8/q7/8/4N3/8/8/4R1K1 w - - 0 1',
        moves: [
          {
            san: 'Nc5+',
            comment:
              'Ataque descoberto: uma peça sai da frente e revela o ataque da que estava atrás. O cavalo saiu, a torre dá xeque e o cavalo ainda ataca a dama.',
            arrows: ['Ge1e8', 'Gc5a6'],
            proof: { check: true, attacks: ['e1>e8', 'c5>a6'] },
          },
          { san: 'Kf7', comment: 'O rei resolve o xeque, mas não dá para salvar a dama no mesmo lance.' },
          { san: 'Nxa6', comment: 'Dois ataques, uma resposta só: a dama cai.' },
        ],
      },
      practice: {
        title: 'descubra a torre',
        fen: '3q2k1/pp3ppp/8/8/8/3B4/PP3PPP/3R2K1 w - - 0 1',
        intro: 'O seu bispo está na frente da torre, que mira a dama preta. Tire o bispo dando xeque.',
        steps: [
          {
            accept: ['Bxh7+'],
            comment: 'Isso! O bispo dá xeque e a torre passa a atacar a dama.',
            engine: 'best',
            proof: { check: true, attacks: ['d1>d8'] },
            reply: { san: 'Kxh7', comment: 'O rei capturou o bispo. Agora capture a dama.' },
          },
          { accept: ['Rxd8'], comment: 'Você deu um bispo e ganhou a dama.', engine: 'best' },
        ],
      },
    },
    {
      title: 'Abertura: ocupe o centro',
      demo: {
        fen: START,
        moves: [
          { san: 'e4', comment: 'As quatro casas do meio (d4, e4, d5, e5) são o centro. Uma peça no centro alcança mais casas do que na borda.', arrows: ['Ge2e4'] },
          { san: 'e5', comment: 'As pretas também querem a sua parte do centro.' },
          { san: 'Nf3', comment: 'O cavalo sai atacando e5 e ajuda a controlar o centro.', arrows: ['Gf3e5'] },
          { san: 'Nc6', comment: 'O cavalo preto defende e5.' },
          { san: 'd4', comment: 'O segundo peão central desafia e5. Quem manda no centro tem mais espaço para as peças.', arrows: ['Gd2d4'] },
          { san: 'exd4' },
          { san: 'Nxd4', comment: 'O cavalo recaptura e fica no meio do tabuleiro, forte e ativo.' },
        ],
      },
      practice: {
        title: 'conquiste o centro',
        fen: START,
        intro: 'Comece pelo centro: avance o peão do rei duas casas.',
        steps: [
          {
            accept: ['e4'],
            comment: 'Isso! O peão ocupa e4 e abre caminho para o bispo e a dama.',
            reply: { san: 'e5', comment: 'Agora desenvolva o cavalo de g1 para f3, atacando e5.' },
          },
          {
            accept: ['Nf3'],
            comment: 'Ótimo: o cavalo saiu e já pressiona o centro.',
            reply: { san: 'Nc6', comment: 'O peão de e5 está defendido. Desafie-o com o peão da dama: d4.' },
          },
          { accept: ['d4'], comment: 'Dois peões disputando o centro. É assim que começa uma boa partida.' },
        ],
      },
    },
    {
      title: 'Abertura: desenvolva e faça o roque',
      demo: {
        fen: START,
        moves: [
          { san: 'e4' },
          { san: 'e5' },
          { san: 'Nf3', comment: 'Desenvolver é tirar as peças da casa inicial. Cavalos costumam sair antes dos bispos.' },
          { san: 'Nc6' },
          { san: 'Bc4', comment: 'O bispo sai para uma diagonal aberta, mirando f7.', arrows: ['Gc4f7'] },
          { san: 'Bc5' },
          { san: 'O-O', comment: 'Roque cedo: o rei sai do centro, onde as colunas vão se abrir, e a torre entra no jogo.', arrows: ['Ge1g1', 'Gh1f1'] },
          { san: 'Nf6', comment: 'Em quatro lances, cada lado já desenvolveu peças. Ninguém mexeu a mesma peça duas vezes.' },
        ],
      },
      practice: {
        title: 'desenvolva até rocar',
        fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
        intro: 'Os dois lados já tiraram um cavalo e um bispo. Ainda falta o seu cavalo de b1: leve-o para c3.',
        steps: [
          {
            accept: ['Nc3'],
            comment: 'Isso! Mais uma peça no jogo, vigiando d5 e e4.',
            reply: { san: 'Nf6', comment: 'Agora abra a diagonal do bispo de c1 com o peão d3, que também defende e4.' },
          },
          {
            accept: ['d3'],
            comment: 'Bom: o bispo de c1 já pode sair e e4 está seguro.',
            reply: { san: 'd6', comment: 'Hora de proteger o rei. Faça o roque.' },
          },
          { accept: ['O-O'], comment: 'Peças desenvolvidas e rei seguro: a abertura cumpriu o seu papel.' },
        ],
      },
    },
    {
      title: 'Abertura: não tire a dama cedo',
      demo: {
        fen: START,
        moves: [
          { san: 'e4' },
          { san: 'd5' },
          { san: 'exd5' },
          { san: 'Qxd5', comment: 'A dama preta saiu logo no segundo lance. Ela é valiosa demais para ficar exposta.' },
          { san: 'Nc3', comment: 'O cavalo se desenvolve e ataca a dama ao mesmo tempo. Ela precisa se mexer de novo.', arrows: ['Gc3d5'], proof: { attacks: ['c3>d5'] } },
          { san: 'Qa5', comment: 'Segundo lance da mesma peça. Enquanto isso, as brancas tiram peças novas.' },
          { san: 'd4', comment: 'Cada ataque à dama é um lance a mais para quem ataca. Na abertura, tempo vale tanto quanto material.' },
        ],
      },
      practice: {
        title: 'ganhe tempo na dama',
        fen: 'rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3',
        intro: 'A dama preta está no centro cedo demais. Desenvolva uma peça atacando-a.',
        steps: [
          {
            accept: ['Nc3'],
            comment: 'Isso! Peça nova no jogo e a dama tem que fugir.',
            proof: { attacks: ['c3>d5'] },
            reply: { san: 'Qe6+', comment: 'A dama deu xeque. Bloqueie com uma peça que ainda não saiu: o bispo de f1 vai para e2.' },
          },
          {
            accept: ['Be2'],
            comment: 'Bloqueio com desenvolvimento. Repare: a dama preta já jogou duas vezes, e as suas peças saíram de casa.',
            reply: { san: 'Nc6', comment: 'Agora ocupe o centro com o peão d4. Ele ameaça ir a d5 e atacar a dama e o cavalo de uma vez.' },
          },
          { accept: ['d4'], comment: 'Centro e peças no jogo, contra uma dama que andou sozinha.' },
        ],
      },
    },
    {
      title: 'O mate do louco',
      orientation: 'black',
      demo: {
        fen: START,
        moves: [
          { san: 'f3', comment: 'Um lance fraco: abre a diagonal que leva ao rei branco.', arrows: ['Re1h4'] },
          { san: 'e5', comment: 'As pretas abrem caminho para a dama.' },
          { san: 'g4', comment: 'Outro peão sai da frente do rei. A diagonal h4-e1 ficou escancarada.' },
          { san: 'Qh4#', comment: 'Mate do louco: o mais rápido que existe, em dois lances. Não abra os peões da frente do rei sem motivo.', arrows: ['Gh4e1'], proof: { mate: true } },
        ],
      },
      practice: {
        title: 'puna os peões abertos',
        fen: START,
        intro: 'Você está de pretas. As brancas vão enfraquecer o próprio rei.',
        opening: { san: 'g4', comment: 'As brancas avançaram o peão g. Responda com e5, abrindo a diagonal da sua dama.' },
        steps: [
          {
            accept: ['e5'],
            comment: 'Isso! Centro ocupado e dama livre para sair.',
            reply: { san: 'f4', comment: 'Agora o peão f também saiu. Encontre o mate em um lance.' },
          },
          { accept: ['Qh4#'], comment: 'Mate do louco! A diagonal até o rei branco estava vazia.', proof: { mate: true } },
        ],
      },
    },
    {
      title: 'A armadilha de Légal',
      demo: {
        fen: 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5',
        moves: [
          {
            san: 'Nxe5',
            comment: 'O cavalo pega o peão e deixa a dama para o bispo de g4. Parece um erro, mas é uma armadilha.',
            arrows: ['Gf3e5', 'Rg4d1'],
          },
          { san: 'dxe5', comment: 'As pretas desconfiaram e capturaram o cavalo.' },
          { san: 'Qxg4', comment: 'Então a dama leva o bispo. As brancas ganharam um peão sem risco.', arrows: ['Gd1g4'] },
        ],
      },
      practice: {
        title: 'arme o mate de Légal',
        fen: 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5',
        intro: 'O bispo preto crava o seu cavalo de f3 contra a dama. Mesmo assim, capture o peão de e5 com esse cavalo.',
        steps: [
          {
            accept: ['Nxe5'],
            comment: 'Corajoso! Se as pretas pegarem a dama, há mate.',
            reply: { san: 'Bxd1', comment: 'As pretas caíram: capturaram a dama. Dê xeque em f7 com o bispo.' },
          },
          {
            accept: ['Bxf7+'],
            comment: 'Xeque! O rei só tem uma casa.',
            engine: 'best',
            proof: { check: true },
            reply: { san: 'Ke7', comment: 'Feche a rede com o outro cavalo.' },
          },
          { accept: ['Nd5#'], comment: 'Mate de Légal! Três peças menores venceram sem a dama.', proof: { mate: true } },
        ],
      },
    },
    {
      title: 'Rei e peão: a oposição',
      demo: {
        fen: '8/8/4k3/8/4K3/8/4P3/8 w - - 0 1',
        moves: [
          {
            san: 'e3',
            comment:
              'Os reis estão frente a frente, com uma casa entre eles: isso é oposição. Quem precisa mover perde terreno. O peão gasta um lance e passa a vez ao preto.',
            arrows: ['Ge2e3'],
          },
          { san: 'Kd6', comment: 'O rei preto é obrigado a ceder um lado.' },
          { san: 'Kf5', comment: 'O rei branco avança pelo lado livre e vai na frente do peão abrir caminho.', arrows: ['Ge4f5'] },
        ],
      },
      practice: {
        title: 'tome a oposição',
        fen: '8/8/3k4/8/8/2K5/4P3/8 w - - 0 1',
        intro:
          'Para o peão chegar à dama, o seu rei precisa ir na frente dele. Comece tomando a oposição: coloque o rei frente a frente com o rei preto, com uma casa entre os dois.',
        steps: [
          {
            accept: ['Kd4'],
            comment: 'Isso! Reis frente a frente e a vez é das pretas: elas precisam ceder.',
            engine: 'best',
            reply: { san: 'Ke6', comment: 'O rei preto foi para a direita. Tome a oposição de novo.' },
          },
          {
            accept: ['Ke4'],
            comment: 'Oposição outra vez! Sempre que o rei preto ceder, o seu avança pelo lado livre, à frente do peão. Assim o final está ganho.',
            engine: 'best',
          },
        ],
      },
    },
    {
      title: 'A regra do quadrado',
      demo: {
        fen: '7K/8/8/P7/8/8/8/6k1 w - - 0 1',
        moves: [
          {
            san: 'a6',
            comment:
              'Para saber se o rei alcança um peão, imagine um quadrado da casa do peão até a de promoção. Se o rei entra nele, alcança o peão. Este rei preto está fora.',
            arrows: ['Ga5a8'],
          },
          { san: 'Kf2', comment: 'O rei preto corre, mas está longe demais.' },
          { san: 'a7' },
          { san: 'Ke3' },
          { san: 'a8=Q', comment: 'O peão virou dama. O rei estava fora do quadrado e nunca chegaria a tempo.' },
        ],
      },
      practice: {
        title: 'entre no quadrado',
        fen: '7k/8/5K2/p7/8/8/8/8 w - - 0 1',
        intro: 'O peão preto de a5 corre para a1. O quadrado dele vai de a5 até e1. Só uma casa leva o seu rei para dentro dele.',
        steps: [
          {
            accept: ['Ke5'],
            comment: 'Dentro do quadrado! Agora o rei alcança o peão.',
            engine: 'best',
            reply: { san: 'a4', comment: 'O quadrado encolheu: agora vai de a4 até d1. Continue dentro dele.' },
          },
          {
            accept: ['Kd4'],
            comment: 'Isso, sempre na diagonal, rumo à casa de promoção.',
            engine: 'best',
            reply: { san: 'a3', comment: 'Mais um passo.' },
          },
          {
            accept: ['Kc3'],
            comment: 'Quase lá.',
            engine: 'best',
            reply: { san: 'a2', comment: 'Fique na frente da casa de promoção.' },
          },
          {
            accept: ['Kb2'],
            comment: 'O peão não tem como passar.',
            engine: 'best',
            reply: { san: 'a1=Q+', comment: 'O peão virou dama, mas o seu rei está do lado. Capture-a!' },
          },
          { accept: ['Kxa1'], comment: 'Peão alcançado: dentro do quadrado, o rei sempre chega a tempo.' },
        ],
      },
    },
    {
      title: 'Como estudar uma abertura aqui',
      demo: {
        fen: START,
        moves: [
          {
            san: 'e4',
            comment:
              'Agora você está pronto para uma abertura. Cada livro da estante ensina uma, lição por lição. Primeiro você joga a linha seguindo a seta, um lance por vez.',
          },
          { san: 'e5', comment: 'Depois joga a mesma linha de memória, e o tabuleiro avisa quando errar.' },
          {
            san: 'Bc4',
            comment:
              'Esta é a Abertura do Bispo, um bom primeiro livro: o bispo mira f7, como você viu no mate do pastor. Dias depois, a lição volta como revisão, bem quando ia cair da memória.',
            arrows: ['Gc4f7'],
          },
        ],
      },
      practice: {
        title: 'os primeiros lances do bispo',
        fen: START,
        intro: 'Jogue os primeiros lances da Abertura do Bispo. Comece pelo centro.',
        steps: [
          {
            accept: ['e4'],
            comment: 'Isso! O peão abre a diagonal do bispo.',
            reply: { san: 'e5', comment: 'Agora coloque o bispo em c4, mirando f7.' },
          },
          {
            accept: ['Bc4'],
            comment: 'A Abertura do Bispo está no tabuleiro.',
            reply: { san: 'Nf6', comment: 'O cavalo preto ataca e4. Defenda-o com o peão d3.' },
          },
          { accept: ['d3'], comment: 'Fim dos fundamentos! Escolha um livro de abertura na estante e continue de onde parou aqui.' },
        ],
      },
    },
  ],
}
