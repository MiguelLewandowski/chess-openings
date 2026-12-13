import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Flame } from 'lucide-react'
import { isGuestEmail, practiceXp, type ContinueLesson, type OpeningProgress, type UserProfile } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { ARCHETYPES, isStyleArchetype } from '@/lib/archetypes'
import {
  formatMemberSince,
  formatNextReview,
  lessonShortTitle,
  levelTitle,
  percent,
  streakStatus,
  styleTagLabel,
  weekActivity,
  type StreakStatus,
} from '@/lib/profile'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { MoveText } from '@/components/chess/MoveText'
import { NotationToggle } from '@/components/chess/NotationToggle'
import { Card, buttonClasses } from '@/components/ui'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { cn } from '@/lib/cn'
import { lineToLanguage } from '@/lib/notation-words'
import { lessonTitleParts } from '@/lib/lesson-title'
import { courseName } from '@/lib/course-name'

const STREAK_HINT: Record<StreakStatus, { text: string; className: string }> = {
  none: { text: 'Conclua um exercício e a sequência começa.', className: 'text-ink-500' },
  broken: { text: 'A sequência parou. Um exercício hoje recomeça a contagem.', className: 'text-danger' },
  'at-risk': { text: 'Ainda não estudou hoje: um exercício mantém a sequência.', className: 'text-warning-strong' },
  active: { text: 'Hoje já conta.', className: 'text-success' },
}

export const metadata: Metadata = { title: 'Perfil' }

export default async function ProfilePage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/profile'))

  const profile = await apiClient.progress.profile(session.apiToken)
  const displayName = profile.name || profile.email
  const firstName = profile.name?.split(' ')[0] ?? displayName

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle subtitle={agendaLine(profile)}>{firstName}</PageTitle>
        <StreakPill streak={profile.streak} />
      </PageHeader>

      {/* On a phone the study panel comes right after "continue", before the openings list;
          from lg it moves to a side column spanning both rows. */}
      <PageBody className="grid grid-cols-1 gap-x-8 gap-y-10 lg:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_1fr] lg:items-start">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <ContinueCard lesson={profile.continueLesson} />
        </div>

        <aside className="lg:col-start-2 lg:row-start-1 lg:row-span-2 flex flex-col gap-6">
          <StudyPanel profile={profile} />
          <AccountLine profile={profile} displayName={displayName} />
        </aside>

        <div className="min-w-0 lg:col-start-1 lg:row-start-2">
          <OpeningsSection openings={profile.openings} />
        </div>
      </PageBody>
    </div>
  )
}

function agendaLine(profile: UserProfile): string {
  const { due } = profile.reviews
  if (due > 0) return due === 1 ? '1 revisão para hoje' : `${due} revisões para hoje`
  if (!profile.lastStudyDate) return 'Nenhuma lição feita ainda'
  return 'Nada para revisar hoje'
}

function StreakPill({ streak }: { streak: number }) {
  return (
    <div
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-reward-soft text-reward-strong font-bold text-[13px] shrink-0"
      title="Dias seguidos de estudo"
    >
      <Flame className="w-4 h-4" aria-hidden />
      {streak} {streak === 1 ? 'dia' : 'dias'}
    </div>
  )
}

function ContinueCard({ lesson }: { lesson: ContinueLesson | null }) {
  if (!lesson) {
    return (
      <div className="py-6">
        <p className="font-display font-semibold text-[24px] text-ink-900">Ainda não há aberturas publicadas</p>
        <p className="text-[15px] text-ink-600 mt-1">Quando houver lições, a próxima aparece aqui.</p>
      </div>
    )
  }

  const title = lessonShortTitle(lesson.lessonTitle, lesson.openingName)
  const parts = lessonTitleParts(lesson.lessonTitle, lesson.openingName)
  const href = `/lessons/${lesson.lessonId}`
  const left = lesson.remainingLessons

  return (
    <Card elevation="raised" className="@container p-5 sm:p-7">
      <div className="flex flex-col @lg:flex-row gap-5 @lg:gap-8 @lg:items-center">
        <MiniBoard
          fen={lesson.fen}
          label={`Posição final da lição ${title}`}
          className="w-full max-w-60 mx-auto @lg:mx-0 @lg:w-48 @3xl:w-60 shrink-0"
        />

        <div className="min-w-0 flex-1">
          <h2 className="font-display font-semibold text-[30px] @3xl:text-[38px] leading-[1.05] text-ink-900">{parts.name}</h2>
          <p className="text-[15px] text-ink-600 mt-1.5">
            {courseName(lesson.openingName)}
            {parts.moves && (
              <>
                {', '}
                <span className="moves">
                  <MoveText text={parts.moves} />
                </span>
              </>
            )}
          </p>
          <p className="text-[15px] text-ink-600 leading-relaxed mt-3 max-w-md">
            {left > 0
              ? `${left === 1 ? 'Falta 1 lição' : `Faltam ${left} lições`} em ${courseName(lesson.openingName)}. Cada uma vale até ${practiceXp(5)} XP.`
              : `Você fez todas as lições de ${courseName(lesson.openingName)}. Agora são as revisões que fixam as linhas.`}
          </p>

          <Link href={href} className={buttonClasses({ size: 'lg', className: 'mt-6 w-full @sm:w-auto' })}>
            {lesson.hasProgress ? 'Continuar esta lição' : 'Começar esta lição'}
          </Link>
        </div>
      </div>
    </Card>
  )
}

function OpeningsSection({ openings }: { openings: OpeningProgress[] }) {
  return (
    <section>
      <div className="flex items-baseline justify-between mb-4">
        <h2 className="font-display font-semibold text-[26px] text-ink-900">Suas aberturas</h2>
        <Link href="/openings" className="text-[14px] font-semibold text-accent hover:underline underline-offset-4">
          Ver todas
        </Link>
      </div>

      {openings.length === 0 ? (
        <p className="text-[15px] text-ink-600">Ainda não há aberturas publicadas.</p>
      ) : (
        <ul className="divide-y divide-border-subtle border-y border-border-subtle">
          {openings.map((opening) => (
            <OpeningRow key={opening.id} opening={opening} />
          ))}
        </ul>
      )}
    </section>
  )
}

// One opening per row, like a contents page: name and first moves, then how far the student went.
function OpeningRow({ opening }: { opening: OpeningProgress }) {
  const value = percent(opening.completedLessons, opening.totalLessons)
  const done = opening.totalLessons > 0 && opening.completedLessons === opening.totalLessons
  const tag = opening.styleTags[0]

  return (
    <li>
      <Link
        href={`/openings/${opening.slug}`}
        className="group grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_200px] gap-x-6 gap-y-2 py-4 sm:items-center"
      >
        <span className="min-w-0">
          <span className="block font-display font-semibold text-[20px] text-ink-900 truncate group-hover:text-accent transition-colors">
            {courseName(opening.name)}
          </span>
          {opening.firstMoves && (
            <span className="block moves italic text-[16px] text-ink-600 truncate">
              <MoveText text={lineToLanguage(opening.firstMoves, 'pt')} />
            </span>
          )}
          {tag && <span className="block text-[13px] text-ink-500 mt-0.5">{styleTagLabel(tag)}</span>}
        </span>
        <span className="block">
          <ProgressBar value={value} barClassName={done ? 'bg-reward' : 'bg-accent'} label={`Progresso em ${courseName(opening.name)}`} />
          <span className="block mt-1.5 text-[13px] text-ink-600">
            {done
              ? 'Todas as lições feitas'
              : `${opening.completedLessons} de ${opening.totalLessons} ${opening.totalLessons === 1 ? 'lição' : 'lições'}`}
          </span>
        </span>
      </Link>
    </li>
  )
}

// Level, streak and reviews in one panel: three readings of the same study, not three products.
function StudyPanel({ profile }: { profile: UserProfile }) {
  const { level, xpIntoLevel, xpForNextLevel } = profile.level
  const hint = STREAK_HINT[streakStatus(profile.streak, profile.lastStudyDate)]
  const week = weekActivity(profile.lastStudyDate, profile.lastRunLength)
  const { reviews } = profile

  return (
    <Card className="p-5 sm:p-6 divide-y divide-border-subtle [&>*]:py-5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
      <section aria-label="Nível">
        <p className="font-display font-semibold text-[22px] text-ink-900">
          Nível <span className="oldstyle-nums">{level}</span>, {levelTitle(level).toLowerCase()}
        </p>
        <ProgressBar
          value={percent(xpIntoLevel, xpForNextLevel)}
          barClassName="bg-reward"
          label="Progresso até o próximo nível"
          className="mt-3"
        />
        <p className="mt-2 text-[13px] text-ink-600">
          {xpForNextLevel - xpIntoLevel} XP para o nível {level + 1}. {profile.xp} XP no total.
        </p>
      </section>

      <section aria-label="Revisões">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-display font-semibold text-[22px] text-ink-900">Revisões</p>
          {reviews.due > 0 ? (
            <Link href="/openings" className={buttonClasses({ size: 'sm' })}>
              Revisar {reviews.due}
            </Link>
          ) : (
            <span className="text-[13px] font-semibold text-success">Em dia</span>
          )}
        </div>
        <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5 text-[14px]">
          <dt className="text-ink-600">Para hoje</dt>
          <dd className="text-ink-900 font-semibold text-right">{reviews.due}</dd>
          <dt className="text-ink-600">Próxima</dt>
          <dd className="text-ink-900 font-semibold text-right">{reviews.nextReview ? formatNextReview(reviews.nextReview) : 'nenhuma marcada'}</dd>
          <dt className="text-ink-600" title="Intervalo de revisão de 21 dias ou mais">
            Dominadas
          </dt>
          <dd className="text-ink-900 font-semibold text-right">
            {reviews.mastered} de {reviews.scheduled}
          </dd>
        </dl>
      </section>

      <section aria-label="Sequência">
        <p className="font-display font-semibold text-[22px] text-ink-900">
          <span className="oldstyle-nums">{profile.streak}</span> {profile.streak === 1 ? 'dia seguido' : 'dias seguidos'}
        </p>
        <ol className="grid grid-cols-7 gap-1 mt-3" aria-label="Dias estudados nesta semana">
          {week.map((day) => (
            <li key={day.name} className="flex flex-col items-center gap-1">
              <span
                aria-label={`${day.name}: ${day.studied ? 'estudou' : day.isFuture ? 'ainda não chegou' : 'não estudou'}`}
                className={cn(
                  'w-7 h-7 rounded-full',
                  day.studied && 'bg-reward',
                  !day.studied && day.isToday && 'border-2 border-reward',
                  !day.studied && !day.isToday && 'bg-surface-sunken',
                )}
              />
              <span className={cn('text-[12px]', day.isToday ? 'font-semibold text-ink-900' : 'text-ink-500')}>{day.label}</span>
            </li>
          ))}
        </ol>
        <p className={cn('text-[13px] leading-snug mt-3', hint.className)}>{hint.text}</p>
      </section>

      <section aria-label="Notação">
        <p className="text-[14px] text-ink-700">
          Lances em notação (<span className="moves">Cf3</span>) ou por extenso (cavalo para f3)
        </p>
        <NotationToggle className="mt-3" />
      </section>
    </Card>
  )
}

function AccountLine({ profile, displayName }: { profile: UserProfile; displayName: string }) {
  const archetype = isStyleArchetype(profile.styleArchetype) ? ARCHETYPES[profile.styleArchetype] : null

  return (
    <div className="px-1 text-[13px] text-ink-600 leading-relaxed">
      <p className="font-semibold text-ink-900 text-[14px]">{displayName}</p>
      {profile.name && !isGuestEmail(profile.email) && <p>{profile.email}</p>}
      <p>
        {profile.lessonsCompleted} de {profile.totalLessons} lições feitas. Estuda aqui desde{' '}
        {formatMemberSince(profile.memberSince).toLowerCase()}.
      </p>
      {archetype && <p>Estilo: {archetype.name}</p>}
    </div>
  )
}
function ProgressBar({
  value,
  barClassName,
  label,
  className,
}: {
  value: number
  barClassName: string
  label: string
  className?: string
}) {
  return (
    <div
      className={cn('h-2 w-full rounded-full bg-surface-sunken overflow-hidden', className)}
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={cn('h-full rounded-full', barClassName)} style={{ width: `${value}%` }} />
    </div>
  )
}
