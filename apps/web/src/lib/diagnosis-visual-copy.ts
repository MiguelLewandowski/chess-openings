// Every UI text added by the visual diagnosis (chart, share, strengths, permanent page, card),
// in one place so the translation work can lift it into i18n/messages/diagnosis.ts as is.
// The sentences built from numbers live in diagnosis-visual.ts.
export const VISUAL_COPY = {
  chartTitle: 'Pontos a mais ou a menos do que o rating previa',
  chartHelp:
    'A barra é a diferença em pontos (vitória vale 1, empate meio). A faixa clara atrás dela é a margem de erro: o valor verdadeiro deve estar ali dentro. Em cinza, as aberturas em que a diferença ainda cabe no acaso.',
  chartAxis: 'abaixo · 0 · acima',
  groupWhite: 'Com as brancas',
  groupBlack: 'Com as pretas',
  downloadImage: 'Baixar imagem',
  copyLink: 'Copiar link',
  linkCopied: 'Link copiado',
  copyFailed: 'Não deu para copiar: use o endereço da barra do navegador.',
  publicDataOnly: 'Só dados públicos das partidas.',
  weaknessesTitle: 'Onde você mais perde pontos',
  strengthsTitle: 'Onde você vai bem',
  strengthPoints: (games: number) => `pontos acima do previsto em ${games} partidas.`,
  theFix: 'O conserto',
  youPlay: 'Você joga',
  courseplays: 'O curso joga',
  pageTitle: 'Diagnóstico de aberturas',
  makeYoursTitle: 'Veja as suas aberturas',
  makeYoursText: 'Digite outro usuário: lemos as últimas 200 partidas públicas e comparamos cada abertura com o que o rating previa.',
  metaTitle: (username: string) => `Diagnóstico de aberturas de ${username}`,
  metaDescription: (username: string, platform: string) =>
    `Em quais aberturas ${username} faz menos (e mais) pontos do que o rating previa, com as partidas públicas do ${platform}.`,
  cardFallback: (username: string) => `Em quais aberturas ${username} perde pontos?`,
  cardGames: (games: number) => `${games} partidas analisadas`,
  cardBelow: 'pontos abaixo do previsto',
  cardBand: 'faixa clara: margem de erro',
  cardAbove: 'acima',
  // `opening` comes as "com o Ataque Trompowsky" or "contra a Defesa Francesa".
  cardStrength: (opening: string, points: string) => `Ponto forte: ${opening}, ${points} pontos acima do previsto.`,
} as const
