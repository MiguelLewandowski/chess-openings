import type { Metadata } from "next";
import { cache } from "react";
import { getSession } from "@/lib/session";
import { apiClient } from "@/lib/api-client";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  isGuestEmail,
  practiceXp,
  type LessonSummary,
  type OpeningDetail,
  type TrackBranch,
  type TrackLesson,
} from "@chess-openings/domain";
import { Check, ChevronRight, Lock, RotateCcw } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { PageBody } from "@/components/layout/Page";
import { cn } from "@/lib/cn";
import { percent } from "@/lib/profile";
import { lessonTitleParts } from "@/lib/lesson-title";
import { MoveText } from "@/components/chess/MoveText";
import { openingView } from "@/lib/opening-paths";
import { OpeningHeader } from "./OpeningHeader";
import { PathBar, PathChoice } from "./PathChoice";
import { UnlockCourse } from "@/components/UnlockCourse";
import { paywalledLessonIds } from "@/lib/course-access";
import { COURSE_ACCESS_COPY } from "@/lib/course-access-copy";
import { courseName } from "@/lib/course-name";

// The most a lesson can pay: a perfect practice run. XP depends on how each run goes, so the
// track only promises the ceiling.
const MAX_XP_PER_LESSON = practiceXp(5);

// done: completed · current: the lesson the API suggests (nextLessonId) · open: unlocked but not
// the suggested one (e.g. the first lesson of another branch) · locked: the lesson before it in
// the branch is not done · paywalled: past the free sample of a paid course the student does not
// have. Unlocking is the domain's rule: the page only maps the API's state.
type StepState = "done" | "current" | "open" | "locked" | "paywalled";

const stepStateOf = (lesson: TrackLesson, nextLessonId: string | null, paywalled: Set<string>): StepState => {
  if (paywalled.has(lesson.id)) return "paywalled";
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
  return { title: opening ? courseName(opening.name) : "Abertura" };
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
  return <OpeningTrack opening={opening} canRedeem={Boolean(session) && !isGuestEmail(session?.email ?? "")} />;
}

// The trail comes from the API already grouped by branch, with each lesson's state for the
// logged-in student (or nothing done without one).
function OpeningTrack({ opening, canRedeem }: { opening: OpeningDetail; canRedeem: boolean }) {
  const { branches, nextLessonId } = opening.track;
  const paywalled = paywalledLessonIds(opening);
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
        {courseName(opening.name)}
      </OpeningHeader>

      <PageBody className="mx-auto w-full max-w-2xl">
        {opening.paths.length > 1 && <PathBar opening={opening} />}

        {total === 0 ? (
          <EmptyState
            title="Nenhuma lição por aqui"
            description="Esta abertura ainda não tem lições publicadas."
          />
        ) : (
          <>
            <TrackSummary
              done={done}
              total={total}
              allDone={allDone}
              tutorial={tutorial}
              branched={branched}
              branchCount={branches.length}
            />

            {paywalled.size > 0 && (
              <UnlockCourse
                className="mt-6"
                description={COURSE_ACCESS_COPY.unlock.sample(total - paywalled.size, total)}
                canRedeem={canRedeem}
              />
            )}

            {branched ? (
              <>
                {branches.map((branch) => (
                  <BranchBlock
                    key={branch.branch ?? "main"}
                    branch={branch}
                    nextLessonId={nextLessonId}
                    paywalled={paywalled}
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
                    state={stepStateOf(lesson, nextLessonId, paywalled)}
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
  branchCount,
}: {
  done: number;
  total: number;
  allDone: boolean;
  tutorial: boolean;
  branched: boolean;
  branchCount: number;
}) {
  const lessons = `${total} ${total === 1 ? "lição" : "lições"}`;
  const text = allDone
    ? tutorial
      ? "Tutorial feito: você já sabe como todas as peças se movem. Agora escolha uma abertura."
      : `As ${lessons} estão feitas. Daqui em diante são as revisões que mantêm as linhas na memória.`
    : branched
      ? `${lessons} em ${branchCount} ramos, um para cada resposta do adversário. Dentro de um ramo, cada lição abre a próxima.`
      : `${lessons}, em ordem: cada uma abre a próxima.`;

  return (
    <div className="pb-2">
      <p className="text-[16px] text-ink-700 leading-relaxed">{text}</p>
      {done > 0 && !allDone && (
        <div className="mt-4 flex items-center gap-3">
          <div
            className="h-1.5 flex-1 max-w-xs rounded-full bg-surface-sunken overflow-hidden"
            role="progressbar"
            aria-label="Progresso na trilha"
            aria-valuenow={percent(done, total)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full rounded-full bg-success" style={{ width: `${percent(done, total)}%` }} />
          </div>
          <span className="text-[13px] text-ink-600">
            {done} de {total} feitas
          </span>
        </div>
      )}
    </div>
  );
}

const nodeStyles: Record<StepState, string> = {
  done: "bg-success text-on-accent",
  current: "bg-accent text-on-accent ring-[6px] ring-accent-soft",
  open: "bg-surface-card text-accent border-2 border-accent",
  locked: "bg-surface-card text-ink-300 border-2 border-border-default",
  paywalled: "bg-surface-sunken text-ink-500 border-2 border-border-default",
};

// One branch of the trail: the opponent's reply as the title, its lessons in sequence.
function BranchBlock({
  branch,
  nextLessonId,
  paywalled,
  openingName,
  tutorial,
}: {
  branch: TrackBranch;
  nextLessonId: string | null;
  paywalled: Set<string>;
  openingName: string;
  tutorial: boolean;
}) {
  const doneInBranch = branch.lessons.filter((lesson) => lesson.state === "DONE").length;
  const title = branch.branch ? `Contra ${branch.branch}` : "Linha principal";
  const complete = doneInBranch === branch.lessons.length;

  return (
    <section aria-label={title} className="mt-8 sm:mt-10">
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <h2 className="font-display font-semibold text-[24px] sm:text-[26px] text-ink-900">
          {branch.branch ? (
            <>
              Contra{" "}
              <span className="moves">
                <MoveText text={branch.branch} />
              </span>
            </>
          ) : (
            title
          )}
        </h2>
        <span className={cn("text-[13px]", complete ? "text-success font-semibold" : "text-ink-500")}>
          {doneInBranch} de {branch.lessons.length}
        </span>
      </div>
      <ol aria-label={`Lições: ${title}`}>
        {branch.lessons.map((lesson, index) => (
          <TrackStep
            key={lesson.id}
            lesson={lesson}
            openingName={openingName}
            number={index + 1}
            state={stepStateOf(lesson, nextLessonId, paywalled)}
            tutorial={tutorial}
            last={index === branch.lessons.length - 1}
          />
        ))}
      </ol>
    </section>
  );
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

  // A trap is the one kind worth naming: it reads differently from a repertoire line.
  const isTrap = !tutorial && kind === "trap";
  const nameIsMoves = !moves && /^\d/.test(name);

  const body = (
    <div className="min-w-0 flex-1">
      <p
        className={cn(
          "font-display font-semibold leading-snug",
          state === "current" ? "text-[22px] sm:text-[24px]" : "text-[19px]",
          state === "locked" || state === "paywalled" ? "text-ink-500" : "text-ink-900",
        )}
      >
        <span className="sr-only">Lição {number}: </span>
        {nameIsMoves ? (
          <span className="moves">
            <MoveText text={name} />
          </span>
        ) : (
          name
        )}
        {isTrap && <span className={cn("ml-2 font-body font-semibold text-[13px]", state === "locked" || state === "paywalled" ? "text-ink-500" : "text-warning-strong")}>armadilha</span>}
      </p>
      {moves && (
        <p className={cn("moves italic mt-0.5 text-[16px] leading-relaxed break-words", state === "locked" || state === "paywalled" ? "text-ink-500" : "text-ink-600")}>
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
        aria-hidden
        className={cn(
          "relative z-10 w-12 h-12 rounded-full flex items-center justify-center font-display font-semibold text-[21px] oldstyle-nums",
          state === "current" ? "mt-4" : "mt-1",
          nodeStyles[state],
        )}
      >
        {state === "done" ? <Check className="w-5 h-5" strokeWidth={3} /> : state === "locked" || state === "paywalled" ? <Lock className="w-4 h-4" /> : number}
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
      ) : state === "locked" || state === "paywalled" ? (
        <div aria-disabled className="flex items-start gap-3 px-1 py-3">
          {body}
          <span className="sr-only">
            {state === "paywalled" ? COURSE_ACCESS_COPY.lockedLesson.srLocked : "bloqueada até a lição anterior"}
          </span>
        </div>
      ) : (
        <Link
          href={href}
          className="group flex items-start gap-3 rounded-[12px] px-1 py-3 transition-[background-color,transform] duration-150 ease-(--ease-out) hover:bg-surface-card motion-safe:active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-(--focus-ring)"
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
  if (allDone) return null;
  return (
    <li className="pl-16 sm:pl-[68px] pt-2 text-[14px] text-ink-600">
      {tutorial
        ? `O tutorial inteiro, sem erros, vale até ${maxXp} XP.`
        : `A trilha inteira, sem erros, vale até ${maxXp} XP.`}
    </li>
  );
}
