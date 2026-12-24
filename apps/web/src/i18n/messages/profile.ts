import { defineMessages } from '../define'

// The profile: who the student is and how they study (level, reviews, streak, style). The settings
// have a page of their own (settings.ts). The plan for today and the notebooks live on the dashboard.
export const profile = defineMessages(
  {
    meta: {
      title: 'Perfil',
    },
    streak: {
      inARow: { one: 'dia de estudo', other: 'dias de estudo' },
      hintNone: 'Conclua um exercício e a conta começa.',
      hintBroken: 'Um exercício hoje começa uma conta nova.',
      hintAtRisk: 'Hoje ainda não teve estudo.',
      hintActive: 'Hoje já conta.',
      section: 'Dias de estudo',
      week: 'Dias estudados nesta semana',
      studied: 'estudou',
      future: 'ainda não chegou',
      notStudied: 'não estudou',
      frozen: 'folga',
    },
    level: {
      section: 'Nível',
      word: 'Nível',
      progress: 'Progresso até o próximo nível',
      xpToNext: '{xp} XP para o nível {next}. {total} XP no total.',
    },
    reviews: {
      title: 'Revisões',
      today: 'Para hoje',
      next: 'Próxima',
      noneScheduled: 'nenhuma marcada',
      mastered: 'Dominadas',
      masteredHint: 'Intervalo de revisão de 21 dias ou mais',
      masteredOf: '{mastered} de {scheduled}',
    },
    account: {
      summary: '{done} de {total} lições feitas. Estuda aqui desde {since}.',
    },
    levels: {
      beginner: 'Iniciante',
      apprentice: 'Aprendiz',
      practitioner: 'Praticante',
      strategist: 'Estrategista',
      master: 'Mestre',
    },
    styleTags: {
      Aggressive: 'Agressiva',
      Solid: 'Sólida',
      Positional: 'Posicional',
      Universal: 'Universal',
    },
    archetypes: {
      Aggressive: 'O Atacante',
      Solid: 'O Guardião',
      Positional: 'O Arquiteto',
      Universal: 'O Equilibrista',
    },
  },
  {
    en: {
      meta: {
        title: 'Profile',
      },
      streak: {
        inARow: { one: 'study day', other: 'study days' },
        hintNone: 'Finish an exercise and the count begins.',
        hintBroken: 'One exercise today starts a new count.',
        hintAtRisk: 'No study yet today.',
        hintActive: 'Today already counts.',
        section: 'Study days',
        week: 'Days studied this week',
          studied: 'studied',
        future: 'not here yet',
        notStudied: 'did not study',
        frozen: 'day off',
      },
      level: {
        section: 'Level',
        word: 'Level',
        progress: 'Progress to the next level',
        xpToNext: '{xp} XP to level {next}. {total} XP in total.',
      },
      reviews: {
        title: 'Reviews',
        today: 'For today',
        next: 'Next',
        noneScheduled: 'none scheduled',
        mastered: 'Mastered',
        masteredHint: 'Review interval of 21 days or more',
        masteredOf: '{mastered} of {scheduled}',
      },
      account: {
        summary: '{done} of {total} lessons done. Studying here since {since}.',
      },
      levels: {
        beginner: 'Beginner',
        apprentice: 'Apprentice',
        practitioner: 'Practitioner',
        strategist: 'Strategist',
        master: 'Master',
      },
      styleTags: {
        Aggressive: 'Aggressive',
        Solid: 'Solid',
        Positional: 'Positional',
        Universal: 'Universal',
      },
      archetypes: {
        Aggressive: 'The Attacker',
        Solid: 'The Guardian',
        Positional: 'The Architect',
        Universal: 'The Balancer',
      },
    },
    es: {
      meta: {
        title: 'Perfil',
      },
      streak: {
        inARow: { one: 'día de estudio', other: 'días de estudio' },
        hintNone: 'Completa un ejercicio y la cuenta empieza.',
        hintBroken: 'Un ejercicio hoy empieza una cuenta nueva.',
        hintAtRisk: 'Hoy todavía no hubo estudio.',
        hintActive: 'Hoy ya cuenta.',
        section: 'Días de estudio',
        week: 'Días estudiados esta semana',
          studied: 'estudiaste',
        future: 'todavía no llega',
        notStudied: 'no estudiaste',
        frozen: 'descanso',
      },
      level: {
        section: 'Nivel',
        word: 'Nivel',
        progress: 'Progreso hasta el próximo nivel',
        xpToNext: '{xp} XP para el nivel {next}. {total} XP en total.',
      },
      reviews: {
        title: 'Repasos',
        today: 'Para hoy',
        next: 'Próximo',
        noneScheduled: 'ninguno programado',
        mastered: 'Dominadas',
        masteredHint: 'Intervalo de repaso de 21 días o más',
        masteredOf: '{mastered} de {scheduled}',
      },
      account: {
        summary: '{done} de {total} lecciones hechas. Estudias aquí desde {since}.',
      },
      levels: {
        beginner: 'Principiante',
        apprentice: 'Aprendiz',
        practitioner: 'Practicante',
        strategist: 'Estratega',
        master: 'Maestro',
      },
      styleTags: {
        Aggressive: 'Agresiva',
        Solid: 'Sólida',
        Positional: 'Posicional',
        Universal: 'Universal',
      },
      archetypes: {
        Aggressive: 'El Atacante',
        Solid: 'El Guardián',
        Positional: 'El Arquitecto',
        Universal: 'El Equilibrista',
      },
    },
  },
)
