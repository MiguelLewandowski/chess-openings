import type { Language } from '../chess/notation'

// The same line can be taught to someone who just learned how the pieces move or to a
// 1900 club player. A level changes who the author writes for: vocabulary, length, which
// ideas are worth naming and how many training cards a lesson gets. The moves still come
// only from the dossier; a level never lets the author cite anything the verifier rejects.

export interface LevelProfile {
  name: string
  audience: string
  maxCritical: number
  maxTraps: number
  rules: string[]
}

export const LEVELS: Record<number, LevelProfile> = {
  1: {
    name: 'Nível 1 — Primeiros passos',
    audience: 'quem acabou de aprender como as peças se movem (até uns 800 de rating)',
    maxCritical: 1,
    maxTraps: 0,
    rules: [
      '1 frase curta por lance (no máximo 2 nos lances mais importantes). Frases de até umas 15 palavras.',
      'Palavras do dia a dia. Nada de jargão: não use "estrutura", "corrente de peões", "ruptura", "tempo", "iniciativa", "fianchetto", "profilaxia", "transposição", "desenvolvimento harmônico". Se a ideia for necessária, diga com palavras simples ("empurrar o peão para atacar o peão dele").',
      'Ao citar uma peça, diga o nome dela por extenso junto da casa ("o cavalo de f3", "nossa dama"), não só "o Cf3". Lances numerados podem aparecer ("4...Cc6"), porque o app pode mostrá-los por extenso.',
      'Todo comentário responde a uma pergunta simples: "o que esse lance quer?". Use só três ideias: ocupar o centro, tirar as peças de casa, proteger o rei. Mais a ideia número 1 da abertura (a do primeiro tema da lista), repetida com as mesmas palavras ao longo da lição.',
      'Nada de avaliações finas: no máximo "a posição está boa para nós". Sem planos longos.',
      'O "plan" tem 2 frases simples: o que fazer a seguir, em linguagem de criança esperta.',
    ],
  },
  2: {
    name: 'Nível 2 — Iniciante',
    audience: 'iniciante que já joga partidas inteiras (uns 800 a 1200 de rating)',
    maxCritical: 1,
    maxTraps: 1,
    rules: [
      '1 a 2 frases por lance, curtas e diretas.',
      'Pode usar até 3 termos de xadrez na lição inteira, e cada um é explicado com palavras simples na primeira vez em que aparece (ex.: "a corrente de peões, a fila de peões presos uns aos outros na diagonal").',
      'Foque nas 2 ou 3 ideias típicas principais da abertura (as primeiras da lista de temas) e mostre-as acontecendo no tabuleiro. Ameaças sempre explícitas: que peça está atacada e o que acontece se ninguém defender.',
      'Armadilhas: explique o erro do adversário como uma história curta (o que ele quis, por que falhou, o que ganhamos).',
      'O "plan" tem 2 a 3 frases: o próximo objetivo concreto e onde as peças devem ir.',
    ],
  },
  3: {
    name: 'Nível 3 — Intermediário',
    audience: 'jogador de clube em evolução (uns 1200 a 1500 de rating)',
    maxCritical: 2,
    maxTraps: 1,
    rules: [
      '1 a 3 frases por lance, tom de professor.',
      'Use os nomes dos temas típicos (corrente de peões, base da corrente, bispo ruim, ruptura, casa forte) sem precisar explicá-los do zero, mas ligue cada um ao que está no tabuleiro.',
      'Cada lance importante deve ligar-se a um tema da lista ("este é o ataque à base da corrente de que falamos"). Explique o porquê do lance, não a mecânica.',
      'O "plan" tem 2 a 4 frases: plano dos dois lados, qual ruptura buscar e que peça melhorar.',
    ],
  },
  4: {
    name: 'Nível 4 — Avançado',
    audience: 'jogador de torneio (uns 1500 a 1800 de rating)',
    maxCritical: 2,
    maxTraps: 2,
    rules: [
      '1 a 3 frases por lance, densas e precisas. Lance óbvio: meia frase basta.',
      'Vocabulário técnico à vontade. Aponte as nuances de ordem de lances que aparecem nas linhas do dossiê, as casas-chave e a troca de peças boas por ruins.',
      'Relacione os temas entre si (ex.: a pressão no d4 e o que ela impede o adversário de fazer).',
      'O "plan" tem 3 a 4 frases: planos dos dois lados, a estrutura de peões e o que muda se as damas saírem.',
    ],
  },
  5: {
    name: 'Nível 5 — Especialista',
    audience: 'jogador forte (1800 de rating ou mais)',
    maxCritical: 2,
    maxTraps: 2,
    rules: [
      'Comentários curtos e de alta densidade, como numa revista de xadrez: cada frase traz uma informação que o aluno forte ainda não sabe.',
      'Use todos os temas da lista quando a posição pedir: profilaxia, troca do bispo ruim, rupturas alternativas, casas fracas que ficam para o final.',
      'Não explique o óbvio (desenvolver, rocar). Concentre-se no que separa este lance das alternativas que aparecem nas linhas do dossiê, sem comentar variantes que o curso não joga.',
      'Estatística (porcentagem de partidas, quantos mestres jogam) no máximo uma vez por lição, e só quando ensina algo (ex.: "um erro comum na faixa de clube"). Nunca abra um comentário com número: o espaço é das ideias.',
      'O "plan" tem 3 a 4 frases: planos concretos dos dois lados e as consequências de longo prazo da estrutura.',
    ],
  },
}

const LANGUAGE_NAMES: Record<Language, string> = { pt: 'português do Brasil', en: 'inglês', es: 'espanhol' }

// The themes file has one "## Title (nível N)" section per idea; a level gets the ideas
// up to its number, so a beginner is not drowned in concepts meant for strong players.
export function themesForLevel(text: string, level: number): string {
  const sections = text.split(/^(?=## )/m)
  return sections
    .filter((section) => section.startsWith('## '))
    .filter((section) => {
      const m = section.match(/^## .*\(n[ií]vel (\d)\)/)
      return !m || Number(m[1]) <= level
    })
    // One level deeper than the instructions' own "##" sections.
    .map((section) => `#${section.replace(/\s*\(n[ií]vel \d\)/, '').trim()}`)
    .join('\n\n')
}

export interface TeachingOptions {
  level: number | undefined
  language: Language
  themesText: string
}

// The section appended to the author's and the reviewer's instructions. It overrides the
// generic "Como escrever" rules (audience, length), never the verifier's rules.
export function renderTeaching({ level, language, themesText }: TeachingOptions): string {
  const parts: string[] = []
  const profile = level ? LEVELS[level] : undefined

  if (profile) {
    parts.push(
      `## ${profile.name}`,
      '',
      `Esta lição é para ${profile.audience}. As regras abaixo valem ACIMA das de "Como escrever" sobre público, tamanho e vocabulário (as regras do verificador continuam valendo):`,
      '',
      ...profile.rules.map((rule) => `- ${rule}`),
      '',
    )
  }

  const themes = themesText.trim() ? themesForLevel(themesText, level ?? 5) : ''
  if (themes) {
    parts.push(
      '## Ideias típicas da abertura (o conhecimento do professor)',
      '',
      'Estes são os temas e padrões que se repetem nesta abertura. Use-os para explicar o PORQUÊ dos lances: quando um lance da linha realiza um tema, diga qual e mostre-o no tabuleiro (setas e casas). Ensine os temas como padrões que o aluno vai reencontrar em outras partidas. Mas só cite lances que estão no dossiê, e não afirme que um tema acontece se o tabuleiro do dossiê não mostrar isso.',
      '',
      themes,
      '',
    )
  }

  if (language !== 'pt') {
    parts.push(
      `## Idioma: ${LANGUAGE_NAMES[language]}`,
      '',
      `Escreva os comentários, as perguntas dos cartões e o plano em ${LANGUAGE_NAMES[language]}, com o mesmo tom e as mesmas regras. Os LANCES continuam em notação portuguesa (R, D, T, B, C, como "4...Cc6" e "o Dd8"), e as "claims" também: o verificador lê essa notação, e o programa troca as letras para a notação de ${LANGUAGE_NAMES[language]} quando grava o PGN. Não traduza as letras você mesmo.`,
      '',
    )
  }

  return parts.join('\n').trim()
}
