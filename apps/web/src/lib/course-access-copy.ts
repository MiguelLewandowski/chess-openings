// Every text of the paid-course feature in one place, so the move to translated dictionaries
// (feat/app-em-tres-idiomas) is a single extraction.
export const COURSE_ACCESS_COPY = {
  unlock: {
    title: 'Desbloqueie o curso completo',
    sample: (free: number, total: number) =>
      free === 0
        ? 'As lições deste curso abrem com o curso completo.'
        : free === 1
        ? `A primeira lição é grátis. As outras ${total - 1} abrem com o curso completo.`
        : `As ${free} primeiras lições são grátis. As outras ${total - free} abrem com o curso completo.`,
    codeLabel: 'Tenho um código',
    codePlaceholder: 'XXXX-XXXX-XXXX',
    submit: 'Usar código',
    guestHint: 'Para usar um código, crie uma conta: assim o curso fica salvo com você.',
    guestCta: 'Criar conta e usar o código',
    done: (course: string) => `Pronto: ${course} está liberado.`,
  },
  lockedLesson: {
    title: 'Esta lição faz parte do curso completo',
    back: 'Voltar à trilha',
    srLocked: 'trancada: faz parte do curso completo',
  },
  redeem: {
    pageTitle: 'Usar código',
    intro: 'Digite o código que você recebeu ao comprar o curso.',
    working: 'Liberando o curso...',
    goToCourse: 'Ir para o curso',
    tryAgain: 'Tentar outro código',
    registerHint: 'Crie sua conta para liberar o curso que você comprou. Depois voltamos para cá com o código.',
  },
  errors: {
    ACCESS_CODE_INVALID: 'Código não encontrado. Confira se digitou igual ao que recebeu.',
    ACCESS_CODE_EXPIRED: 'Este código venceu. Fale com quem vendeu o curso.',
    ACCESS_CODE_EXHAUSTED: 'Este código já foi usado. Fale com quem vendeu o curso.',
    GUEST_CANNOT_REDEEM: 'Crie uma conta para usar o código: assim o curso fica salvo com você.',
    TOO_MANY: 'Muitas tentativas seguidas. Espere um minuto e tente de novo.',
    EMPTY: 'Digite o código.',
    UNKNOWN: 'Não foi possível usar o código agora. Tente de novo.',
  },
  admin: {
    nav: 'Códigos de acesso',
    title: 'Códigos de acesso',
    intro: 'Cursos pagos abrem só a amostra. Gere códigos para o criador entregar a quem comprou no checkout dele.',
    course: 'Curso',
    free: 'Livre',
    paid: 'Pago',
    sampleLessons: 'Lições grátis',
    saveMode: 'Salvar',
    generateTitle: 'Gerar códigos',
    count: 'Quantidade',
    maxUses: 'Usos por código',
    validDays: 'Validade em dias (vazio = sem validade)',
    note: 'Nota (ex.: lote Gumroad do criador X)',
    generate: 'Gerar',
    generated: (n: number) => `${n} ${n === 1 ? 'código gerado' : 'códigos gerados'}.`,
    downloadCsv: 'Baixar CSV',
    listTitle: 'Códigos do curso',
    empty: 'Nenhum código gerado para este curso.',
    used: (used: number, max: number) => `${used} de ${max}`,
    expires: 'Vence',
    never: 'sem validade',
    grantTitle: 'Dar ou tirar acesso',
    email: 'E-mail da conta',
    grant: 'Dar acesso',
    revoke: 'Tirar acesso',
    granted: 'Acesso dado.',
    revoked: 'Acesso retirado.',
    saved: 'Salvo.',
    failed: 'Não deu certo. Confira os campos e tente de novo.',
    userNotFound: 'Nenhuma conta com esse e-mail.',
  },
} as const
