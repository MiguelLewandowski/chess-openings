import Link from "next/link";
import { redirect } from "next/navigation";
import { MATURE_INTERVAL_DAYS, PRACTICE_PENALTY, practiceQuality, type OpeningSummary, type PracticeAttempt } from "@chess-openings/domain";
import { apiClient } from "@/lib/api-client";
import { getSession } from "@/lib/session";
import { formatDayList, reviewSchedule, reviewsToMaster } from "@/lib/review-schedule";
import { lessonTitleParts } from "@/lib/lesson-title";
import DemoSection from "@/components/chess/DemoSection";
import { BrandLogo, BrandSymbol, buttonClasses } from "@/components/ui";
import { GuestEntryButton } from "@/components/GuestButton";

// Every number on this page comes from the domain's own rules (SM-2 and the practice score),
// and the lesson list comes from the API, so the page cannot promise something the app does
// not do.
const SCORE_EXAMPLES: { label: string; attempt: PracticeAttempt }[] = [
  { label: "Sem erros e sem dicas", attempt: { mistakes: 0, pieceHints: 0, revealedMoves: 0 } },
  { label: "Um erro", attempt: { mistakes: 1, pieceHints: 0, revealedMoves: 0 } },
  { label: "Precisou ver um lance", attempt: { mistakes: 0, pieceHints: 0, revealedMoves: 1 } },
  { label: "Um erro e precisou ver um lance", attempt: { mistakes: 1, pieceHints: 0, revealedMoves: 1 } },
];

const PERFECT = reviewSchedule(5, 4);

// The landing page must render even with the API down: the catalog is a bonus, not the page.
async function publishedOpenings(): Promise<OpeningSummary[]> {
  try {
    return await apiClient.openings.findAll();
  } catch {
    return [];
  }
}

export default async function Home() {
  // The landing page is for visitors; a signed-in user goes straight to the app.
  if (await getSession()) redirect("/profile");

  const openings = await publishedOpenings();

  return (
    <div className="min-h-screen bg-surface-app text-ink-900 font-body">
      <header className="border-b border-border-subtle bg-surface-card/90 backdrop-blur-md sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 no-underline">
            {/* Under 360px the wordmark and both buttons do not fit on one line: the CP alone. */}
            <BrandLogo className="h-8 sm:h-9 max-[359px]:hidden" />
            <BrandSymbol className="h-9 w-9 min-[360px]:hidden" />
          </Link>
          <nav className="flex items-center gap-2">
            <Link href="/login" className={buttonClasses({ variant: "ghost", size: "sm" })}>
              Entrar
            </Link>
            <Link href="/register" className={buttonClasses({ size: "sm" })}>
              Criar conta
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <DemoSection
          intro={
            <>
              <h1 className="font-display italic font-medium text-[38px] sm:text-[50px] leading-[1.02] tracking-[-0.01em] text-ink-900">
                Com <span className="moves">2.Bc4</span>, o bispo já mira f7.
              </h1>
              <p className="mt-4 text-[16px] sm:text-[17px] text-ink-700 leading-relaxed max-w-[34rem]">
                Clique em Próximo lance e veja os primeiros lances da Abertura do Bispo, comentados como numa lição
                daqui. No fim, é a sua vez de jogar a linha de cabeça.
              </p>
            </>
          }
          actions={
            <div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <Link href="/register" className={buttonClasses({ size: "lg" })}>
                  Criar conta grátis
                </Link>
                <GuestEntryButton label="Entrar como visitante" size="lg" />
              </div>
              <p className="mt-2.5 text-[13px] text-ink-500">Como visitante, o progresso fica só neste navegador.</p>
              <p className="mt-5 text-[15px] text-ink-700">
                Joga no Lichess ou no Chess.com?{" "}
                <Link href="/diagnostico" className="font-semibold text-accent hover:underline underline-offset-4">
                  Veja em quais aberturas você perde pontos
                </Link>
              </p>
            </div>
          }
        />

        <ScheduleSection example={firstLine(openings)} />

        {openings.length > 0 && <CatalogSection openings={openings} />}
      </main>

      <footer className="border-t border-border-subtle">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between text-[13px] text-ink-500">
          <BrandLogo className="h-8" />
          <Link href="/login" className="text-ink-600 hover:text-ink-900 transition-colors">
            Entrar
          </Link>
        </div>
      </footer>
    </div>
  );
}

// How the grade of a practice run becomes the next review date, with the real SM-2 numbers.
function ScheduleSection({ example }: { example: string | null }) {
  return (
    <section className="border-t border-border-subtle bg-surface-card">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-x-12 gap-y-8">
        <div className="lg:col-span-5">
          <h2 className="font-display font-semibold text-[30px] sm:text-[38px] leading-[1.08] text-ink-900">
            Quanto melhor você joga a linha, mais tarde ela volta
          </h2>
          <p className="mt-5 text-[16px] text-ink-700 leading-relaxed">
            Jogou {example ? <>a lição {example}</> : "uma linha"} sem errar? Ela volta amanhã, depois daqui a{" "}
            {formatDayList(PERFECT.slice(1))}. Errou três lances? Volta amanhã, e todo dia, até você acertar.
          </p>
          <p className="mt-4 text-[15px] text-ink-500 leading-relaxed">
            A agenda é o SM-2, o algoritmo do SuperMemo em que o Anki se baseou. Passando de {MATURE_INTERVAL_DAYS} dias
            de intervalo, a linha conta como dominada: sem erros, na {reviewsToMaster(5)}ª revisão.
          </p>
        </div>

        <div className="lg:col-span-7 lg:pt-2">
          <table className="w-full text-left text-[15px]">
            <caption className="sr-only">Nota da prática e as próximas revisões que ela marca</caption>
            <thead className="text-[13px] text-ink-500 border-b border-ink-900">
              <tr>
                <th scope="col" className="py-2.5 pr-3 font-semibold">Como foi a prática</th>
                <th scope="col" className="py-2.5 px-3 font-semibold">Nota</th>
                <th scope="col" className="py-2.5 pl-3 font-semibold">Volta em</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {SCORE_EXAMPLES.map(({ label, attempt }) => {
                const quality = practiceQuality(attempt);
                return (
                  <tr key={label} className="align-baseline">
                    <td className="py-4 pr-3 text-ink-900">{label}</td>
                    <td className="py-4 px-3 font-display text-[24px] leading-none text-ink-900 oldstyle-nums">{quality}</td>
                    <td className="py-4 pl-3 text-ink-700">
                      {quality >= 3 ? (
                        <span className="moves">{formatDayList(reviewSchedule(quality, 4))}</span>
                      ) : (
                        "amanhã, até você acertar"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-4 text-[13px] text-ink-500 leading-relaxed">
            Cada erro tira {PRACTICE_PENALTY.mistake} ponto da nota; cada dica de peça, {PRACTICE_PENALTY.pieceHint}; cada lance
            revelado, {PRACTICE_PENALTY.revealedMove}. Os intervalos repetem a mesma nota a cada revisão.
          </p>
        </div>
      </div>
    </section>
  );
}

// The lessons published today, set like a book's table of contents: one opening per block,
// its lessons grouped by the opponent's reply.
function CatalogSection({ openings }: { openings: OpeningSummary[] }) {
  return (
    <section className="border-t border-border-subtle">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 sm:pt-20 pb-20 sm:pb-28">
        <h2 className="font-display font-semibold text-[30px] sm:text-[38px] leading-[1.08] text-ink-900 max-w-2xl">
          O que já dá para estudar
        </h2>
        <p className="mt-4 text-[16px] text-ink-700 leading-relaxed max-w-2xl">
          Dentro de cada ramo, uma lição abre a próxima. Muitas trazem cartões de treino para as posições críticas, e
          qualquer posição de uma lição vira partida contra o Stockfish, no navegador.
        </p>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-x-12 gap-y-14">
          {/* Courses first; the tutorial is for whoever still needs it. */}
          {[...openings.filter((o) => !o.isTutorial), ...openings.filter((o) => o.isTutorial)].map((opening) => (
            <OpeningContents key={opening.id} opening={opening} />
          ))}
        </div>

        <div className="mt-16 pt-8 border-t border-border-default flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8">
          <p className="font-display italic text-[22px] sm:text-[24px] leading-snug text-ink-900 flex-1">
            {startHint(openings)}
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Link href="/register" className={buttonClasses({ size: "lg" })}>
              Criar conta grátis
            </Link>
            <Link href="/login" className={buttonClasses({ variant: "secondary", size: "lg" })}>
              Entrar
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

type LessonGroup = { branch: string | null; names: { id: string; name: string; moves: string | null; isMoves: boolean }[] };

// The first lesson of the first opening (not the tutorial), named the way the track names it:
// "Variante da Troca", or the moves when the chapter has no name.
function firstLesson(openings: OpeningSummary[]): { opening: OpeningSummary; name: string } | null {
  const opening = openings.find((o) => !o.isTutorial && o.lessons.length > 0);
  if (!opening) return null;
  const lesson = [...opening.lessons].sort((a, b) => a.order - b.order)[0];
  return { opening, name: lessonTitleParts(lesson.title, opening.name).name };
}

function firstLine(openings: OpeningSummary[]): string | null {
  const first = firstLesson(openings);
  return first ? first.name : null;
}

function startHint(openings: OpeningSummary[]): string {
  const first = firstLesson(openings);
  const tutorial = openings.find((o) => o.isTutorial);
  if (first && tutorial) return `Comece pela lição ${first.name}, ou pelo tutorial ${tutorial.name.split(":")[0]} se as peças ainda são novidade.`;
  if (first) return `Comece pela lição ${first.name}.`;
  return "Comece pela primeira lição.";
}

function groupByBranch(opening: OpeningSummary): LessonGroup[] {
  const groups: LessonGroup[] = [];
  for (const lesson of [...opening.lessons].sort((a, b) => a.order - b.order)) {
    const { name, moves } = lessonTitleParts(lesson.title, opening.name);
    let group = groups.find((g) => g.branch === lesson.branch);
    if (!group) {
      group = { branch: lesson.branch, names: [] };
      groups.push(group);
    }
    group.names.push({ id: lesson.id, name, moves, isMoves: !moves && /^\d/.test(name) });
  }
  return groups;
}

function OpeningContents({ opening }: { opening: OpeningSummary }) {
  const groups = groupByBranch(opening);
  const total = opening.lessons.length;
  const branched = groups.some((g) => g.branch !== null);

  return (
    <article className={branched ? "lg:col-span-8" : "lg:col-span-4"}>
      <h3 className="font-display font-semibold text-[24px] leading-tight text-ink-900">{opening.name}</h3>
      <p className="text-[14px] text-ink-500 mt-0.5">
        {total} {total === 1 ? "lição" : "lições"}
        {opening.isTutorial ? ", para quem está aprendendo como as peças se movem" : ""}
      </p>
      <div className={branched ? "mt-5 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-6" : "mt-5"}>
        {groups.map((group) => (
          <div key={group.branch ?? "all"}>
            {group.branch && (
              <h4 className="text-[17px] font-semibold text-ink-900 mb-1">
                Contra <span className="moves">{group.branch}</span>
              </h4>
            )}
            <ol className="text-[15px] text-ink-700 leading-[1.7]">
              {group.names.map((lesson) => (
                <li key={lesson.id}>
                  {lesson.isMoves ? <span className="moves">{lesson.name}</span> : lesson.name}
                  {lesson.moves && (
                    <span className="moves italic text-ink-500"> {lesson.moves}</span>
                  )}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </article>
  );
}
