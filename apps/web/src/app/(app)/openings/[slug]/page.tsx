import type { Metadata } from "next";
import { cache } from "react";
import { getSession } from "@/lib/session";
import { apiClient } from "@/lib/api-client";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  practiceXp,
  type LessonSummary,
  type OpeningDetail,
  type TrackBranch,
  type TrackLesson,
} from "@chess-openings/domain";
import { BookOpen, Check, ChevronRight, Lock, RotateCcw, Swords, Trophy } from "lucide-react";
import { Badge, Card, EmptyState } from "@/components/ui";
import { PageBody } from "@/components/layout/Page";
import { cn } from "@/lib/cn";
import { percent } from "@/lib/profile";
import { lessonTitleParts, type LessonKind } from "@/lib/lesson-title";
import { MoveText } from "@/components/chess/MoveText";
import { openingView } from "@/lib/opening-paths";
import { OpeningHeader } from "./OpeningHeader";
import { PathBar, PathChoice } from "./PathChoice";

// The most a lesson can pay: a perfect practice run. XP depends on how each run goes, so the
// track only promises the ceiling.
const MAX_XP_PER_LESSON = practiceXp(5);

// done: completed · current: the lesson the API suggests (nextLessonId) · open: unlocked but not
// the suggested one (e.g. the first lesson of another branch) · locked: the lesson before it in
// the branch is not done. Unlocking is the domain's rule: the page only maps the API's state.
type StepState = "done" | "current" | "open" | "locked";

const stepStateOf = (lesson: TrackLesson, nextLessonId: string | null): StepState => {
  if (lesson.state === "DONE") return "done";
  if (lesson.state === "LOCKED") return "locked";
  return lesson.id === nextLessonId ? "current" : "open";
};

// The tab title and the page need the same opening: cache() makes it one request. With the
// token, a family comes with the path the student chose.
const findOpening = cache((slug: string, token: string | undefined) => apiClient.openings.findBySlug(slug, token));

interface OpeningPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: OpeningPageProps): Promise<Metadata> {
  const session = await getSession();
  const opening = await findOpening((await params).slug, session?.apiToken);
  return { title: opening?.name ?? "Abertura" };
}

// A family with several paths shows the choice until the student picks one (and again on
// `?trocar`); otherwise, the track of the opening or of the chosen path.
export default async function OpeningPage({ params, searchParams }: OpeningPageProps) {
  const [{ slug }, query, session] = await Promise.all([params, searchParams, getSession()]);

  const opening = await findOpening(slug, session?.apiToken);
  if (!opening) notFound();

  if (openingView(opening, { switching: query.trocar !== undefined }) === "choose") {
    return <PathChoice opening={opening} token={session?.apiToken ?? null} />;
  }
  return <OpeningTrack opening={opening} />;
}

// The trail comes from the API already grouped by branch, with each lesson's state for the
// logged-in student (or nothing done without one).
function OpeningTrack({ opening }: { opening: OpeningDetail }) {
  const { branches, nextLessonId } = opening.track;
  const trackLessons = branches.flatMap((branch) => branch.lessons);

  const total = trackLessons.length;
  const done = trackLessons.filter((lesson) => lesson.state === "DONE").length;
  const allDone = done === total && total > 0;
  // An opening without branches (one null branch) keeps the plain list, with no branch titles.
  const branched = !(branches.length === 1 && branches[0].branch === null);

  const tutorial = opening.isTutorial;

  return (
    <div className="flex-1">
      <OpeningHeader backHref="/openings" backLabel="Voltar à galeria" subtitle={tutorial ? "Tutorial" : "Trilha da abertura"}>
        {opening.name}
      </OpeningHeader>

      <PageBody className="mx-auto w-full max-w-2xl">
        {opening.paths.length > 1 && <PathBar opening={opening} />}

        {total === 0 ? (
          <EmptyState
            icon={<BookOpen className="w-8 h-8" />}
            title="Nenhuma lição por aqui"
            description="Esta abertura ainda não tem lições publicadas."
          />
        ) : (
          <>
            <TrackSummary done={done} total={total} allDone={allDone} tutorial={tutorial} branched={branched} />

            {branched ? (
              <>
                {branches.map((branch) => (
                  <BranchBlock
                    key={branch.branch ?? "main"}
                    branch={branch}
                    nextLessonId={nextLessonId}
                    openingName={opening.name}
                    tutorial={tutorial}
                  />
                ))}
                <ol aria-label="Meta da trilha" className="mt-8">
                  <TrackGoal allDone={allDone} maxXp={total * MAX_XP_PER_LESSON} tutorial={tutorial} />
                </ol>
              </>
            ) : (
              <ol aria-label="Lições" className="mt-8 sm:mt-10">
                {branches[0].lessons.map((lesson, index) => (
                  <TrackStep
                    key={lesson.id}
                    lesson={lesson}
                    openingName={opening.name}
                    number={index + 1}
                    state={stepStateOf(lesson, nextLessonId)}
                    tutorial={tutorial}
                  />
                ))}
                <TrackGoal allDone={allDone} maxXp={total * MAX_XP_PER_LESSON} tutorial={tutorial} />
              </ol>
            )}
          </>
        )}
      </PageBody>
    </div>
  );
}

function TrackSummary({
  done,
  total,
  allDone,
  tutorial,
  branched,
}: {
  done: number;
  total: number;
  allDone: boolean;
  tutorial: boolean;
  branched: boolean;
}) {
  const left = total - done;
  const headline = allDone
    ? tutorial ? "Tutorial concluído" : "Abertura dominada"
    : done === 0
      ? "Sua trilha começa aqui"
      : `Falta${left === 1 ? "" : "m"} ${left} ${left === 1 ? "lição" : "lições"}`;
  const detail = allDone
    ? tutorial
      ? "Você já sabe como todas as peças se movem. Hora de escolher uma abertura!"
      : "Continue revisando para manter as linhas frescas na memória."
    : branched
      ? "Escolha um ramo. Dentro de cada um, uma lição destrava a próxima."
      : "Conclua as lições em ordem: cada uma destrava a próxima.";

  return (
    <Card className="p-5 sm:p-6 flex items-center gap-5">
      <ProgressRing value={percent(done, total)} done={done} total={total} allDone={allDone} />
      <div className="min-w-0">
        <p className="font-display font-semibold text-[22px] sm:text-[24px] text-ink-900 leading-tight">
          {headline}
        </p>
        <p className="text-[14px] text-ink-500 leading-relaxed mt-1">{detail}</p>
      </div>
    </Card>
  );
}

function ProgressRing({ value, done, total, allDone }: { value: number; done: number; total: number; allDone: boolean }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  return (
    <div
      className="relative w-16 h-16 shrink-0"
      role="progressbar"
      aria-label="Progresso na trilha"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg viewBox="0 0 64 64" className="w-full h-full -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r={radius} fill="none" strokeWidth="6" className="stroke-surface-sunken" />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          className={cn("transition-[stroke-dashoffset] duration-700", allDone ? "stroke-reward" : "stroke-success")}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display font-semibold text-[17px] text-ink-900">
        {done}/{total}
      </span>
    </div>
  );
}

const nodeStyles: Record<StepState, string> = {
  done: "bg-success text-on-accent",
  current: "bg-accent text-on-accent ring-[6px] ring-accent-soft",
  open: "bg-surface-card text-accent border-2 border-accent",
  locked: "bg-surface-card text-ink-300 border-2 border-border-default",
};

// One branch of the trail: the opponent's reply as the title, its lessons in sequence.
function BranchBlock({
  branch,
  nextLessonId,
  openingName,
  tutorial,
}: {
  branch: TrackBranch;
  nextLessonId: string | null;
  openingName: string;
  tutorial: boolean;
}) {
  const doneInBranch = branch.lessons.filter((lesson) => lesson.state === "DONE").length;
  const title = branch.branch ? `Contra ${branch.branch}` : "Linha principal";
  const complete = doneInBranch === branch.lessons.length;

  return (
    <section aria-label={title} className="mt-8 sm:mt-10">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="font-display font-semibold text-[19px] sm:text-[20px] text-ink-900">
          <MoveText text={title} />
        </h2>
        <Badge tone={complete ? "success" : "neutral"}>
          {doneInBranch}/{branch.lessons.length}
        </Badge>
      </div>
      <ol aria-label={`Lições: ${title}`}>
        {branch.lessons.map((lesson, index) => (
          <TrackStep
            key={lesson.id}
            lesson={lesson}
            openingName={openingName}
            number={index + 1}
            state={stepStateOf(lesson, nextLessonId)}
            tutorial={tutorial}
            last={index === branch.lessons.length - 1}
          />
        ))}
      </ol>
    </section>
  );
}

function KindIcon({ kind, className }: { kind: LessonKind; className?: string }) {
  return kind === "trap" ? <Swords className={className} /> : <BookOpen className={className} />;
}

function TrackStep({
  lesson,
  openingName,
  number,
  state,
  tutorial,
  last = false,
}: {
  lesson: LessonSummary;
  openingName: string;
  number: number;
  state: StepState;
  // A tutorial lesson is not a line or a trap: it only carries its number.
  tutorial: boolean;
  // The last lesson of a branch has no segment below it: the branch ends there.
  last?: boolean;
}) {
  const { kind, name, moves } = lessonTitleParts(lesson.title, openingName);
  const href = `/lessons/${lesson.id}`;

  const eyebrow = (
    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-ink-400">
      <span>Lição {number}</span>
      {!tutorial && (
        <>
          <span aria-hidden>·</span>
          <span className={cn("inline-flex items-center gap-1", kind === "trap" && state !== "locked" && "text-warning-strong")}>
            <KindIcon kind={kind} className="w-3 h-3" />
            {kind === "trap" ? "Armadilha" : "Linha"}
          </span>
        </>
      )}
    </p>
  );

  const body = (
    <div className="min-w-0 flex-1">
      {eyebrow}
      <p
        className={cn(
          "mt-1 font-display font-semibold leading-snug",
          state === "current" ? "text-[18px] sm:text-[19px] text-ink-900" : "text-[16px]",
          state === "locked" ? "text-ink-500" : "text-ink-900",
        )}
      >
        {name}
      </p>
      {moves && (
        <p className={cn("mt-1 text-[13px] leading-relaxed break-words tabular-nums", state === "locked" ? "text-ink-400" : "text-ink-500")}>
          <MoveText text={moves} />
        </p>
      )}
    </div>
  );

  return (
    <li className="relative grid grid-cols-[48px_minmax(0,1fr)] gap-4 sm:gap-5 pb-5">
      {/* Track segment down to the next node, "walked" once this lesson is done. */}
      {!last && (
        <span
          aria-hidden
          className={cn("absolute left-[23px] top-12 bottom-0 w-0.5 rounded-full", state === "done" ? "bg-success" : "bg-border-default")}
        />
      )}

      <div
        className={cn(
          "relative z-10 w-12 h-12 rounded-full flex items-center justify-center",
          state === "current" ? "mt-4" : "mt-2",
          nodeStyles[state],
        )}
      >
        {state === "done" ? (
          <Check className="w-6 h-6" strokeWidth={3} />
        ) : state === "locked" ? (
          <Lock className="w-5 h-5" />
        ) : (
          <KindIcon kind={kind} className="w-5 h-5" />
        )}
      </div>

      {state === "current" ? (
        <Link
          href={href}
          className="group block rounded-[14px] bg-surface-card border border-accent/30 shadow-md p-4 sm:p-5 transition-[box-shadow,border-color,transform] duration-150 ease-(--ease-out) motion-safe:active:scale-[0.99] hover:shadow-lg hover:border-accent/60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-(--focus-ring)"
        >
          {body}
          <span className="mt-4 inline-flex items-center gap-2 h-10 px-5 rounded-[8px] bg-accent text-on-accent font-semibold text-[14px] shadow-sm transition-colors group-hover:bg-accent-hover">
            Começar lição
            <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      ) : state === "locked" ? (
        <div aria-disabled className="flex items-start gap-3 rounded-[12px] border border-dashed border-border-default px-4 py-3.5">
          {body}
        </div>
      ) : (
        <Link
          href={href}
          className="group flex items-start gap-3 rounded-[12px] bg-surface-card border border-border-subtle px-4 py-3.5 transition-[border-color,transform] duration-150 ease-(--ease-out) hover:border-border-strong motion-safe:active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-(--focus-ring)"
        >
          {body}
          <span className="shrink-0 self-center inline-flex items-center gap-1 text-[13px] font-semibold text-ink-500 group-hover:text-ink-900 transition-colors">
            {state === "done" ? (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                Revisar
              </>
            ) : (
              <>
                Abrir
                <ChevronRight className="w-4 h-4" />
              </>
            )}
          </span>
        </Link>
      )}
    </li>
  );
}

function TrackGoal({ allDone, maxXp, tutorial }: { allDone: boolean; maxXp: number; tutorial: boolean }) {
  return (
    <li className="grid grid-cols-[48px_minmax(0,1fr)] gap-4 sm:gap-5 items-center">
      <div
        className={cn(
          "w-12 h-12 rounded-full flex items-center justify-center",
          allDone ? "bg-reward text-on-reward ring-[6px] ring-reward-soft" : "bg-surface-sunken text-ink-300",
        )}
      >
        <Trophy className="w-5 h-5" />
      </div>
      <div>
        <p className={cn("font-display font-semibold text-[18px]", allDone ? "text-reward-strong" : "text-ink-400")}>
          {allDone ? (tutorial ? "Tutorial concluído!" : "Abertura dominada!") : tutorial ? "Conclua o tutorial" : "Domine a abertura"}
        </p>
        <p className="text-[13px] text-ink-400">{allDone
            ? tutorial
              ? "Agora escolha uma abertura no catálogo."
              : "Continue revisando para manter as linhas frescas."
            : `Até ${maxXp} XP ao concluir a trilha sem erros`}</p>
      </div>
    </li>
  );
}
