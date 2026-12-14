import Link from "next/link";
import { Check } from "lucide-react";
import type { OpeningPathSummary, OpeningSummary } from "@chess-openings/domain";
import { apiClient } from "@/lib/api-client";
import { format, formatNumber, plural } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import type { Messages } from "@/i18n/messages";
import { buttonClasses, Card } from "@/components/ui";
import { PageBody } from "@/components/layout/Page";
import { cn } from "@/lib/cn";
import { OpeningHeader } from "./OpeningHeader";
import { ChoosePathButton } from "./ChoosePathButton";
import { courseName } from "@/lib/course-name";

const cardClasses =
  "group flex h-full w-full flex-col text-left rounded-[14px] bg-surface-card border p-5 sm:p-6 transition-[box-shadow,border-color,transform] duration-150 ease-(--ease-out) motion-safe:active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-(--focus-ring)";

type T = Messages["openings"];

// Where the student picks how to play a family: the same first moves, a different choice of
// our own moves. Every path keeps its progress, so the screen shows how far each one went.
// `t` and `locale` are the course's: the screen speaks the language of the course. `nav` is the
// interface's, for the way back, which belongs to the app.
export async function PathChoice({ opening, token, locale, t, nav }: { opening: OpeningSummary; token: string | null; locale: Locale; t: T; nav: T }) {
  const family = opening.family ?? opening.slug;
  const current = opening.chosenStyle;
  const trackHref = `/openings/${encodeURIComponent(family)}`;

  const completed = token
    ? await Promise.all(opening.paths.map((path) => apiClient.progress.completedLessons(path.id, token)))
    : opening.paths.map(() => []);

  return (
    <div className="flex-1">
      <OpeningHeader
        backHref={current ? trackHref : "/openings"}
        backLabel={current ? nav.track.backToTrack : nav.track.backToCatalog}
        subtitle={current ? t.paths.switchSubtitle : t.paths.chooseSubtitle}
        language={opening.language}
      >
        {courseName(opening.name)}
      </OpeningHeader>

      <PageBody className="mx-auto w-full max-w-4xl">
        <div className="max-w-2xl">
          <h2 className="font-display font-semibold text-[24px] sm:text-[26px] text-ink-900 leading-tight">
            {current ? t.paths.switchTitle : t.paths.chooseTitle}
          </h2>
          <p className="mt-2 text-[14px] sm:text-[15px] text-ink-500 leading-relaxed">
            {current ? t.paths.switchText : format(t.paths.chooseText, { count: formatNumber(locale, opening.paths.length) })}
          </p>
        </div>

        <ul aria-label={t.paths.list} className="mt-6 sm:mt-8 grid grid-cols-1 @3xl:grid-cols-3 gap-4">
          {opening.paths.map((path, index) => (
            <li key={path.id}>
              {path.style === current ? (
                <Link href={trackHref} className={cn(cardClasses, "border-accent/50 shadow-md hover:border-accent")}>
                  <PathCardBody path={path} done={completed[index].length} isCurrent locale={locale} t={t} />
                </Link>
              ) : (
                <ChoosePathButton
                  family={family}
                  style={path.style}
                  // The switch screen (`?trocar`) leaves for the track; the first choice stays put.
                  goTo={current ? trackHref : null}
                  className={cn(cardClasses, "border-border-subtle shadow-sm hover:border-accent/50 hover:shadow-md cursor-pointer")}
                >
                  <PathCardBody path={path} done={completed[index].length} isCurrent={false} locale={locale} t={t} />
                </ChoosePathButton>
              )}
            </li>
          ))}
        </ul>
      </PageBody>
    </div>
  );
}

function PathCardBody({
  path,
  done,
  isCurrent,
  locale,
  t,
}: {
  path: OpeningPathSummary;
  done: number;
  isCurrent: boolean;
  locale: Locale;
  t: T;
}) {
  const total = path.lessons.length;
  return (
    <>
      <span className="flex items-center justify-between gap-3">
        <span className="font-display font-semibold text-[21px] text-ink-900">{t.styles[path.style].label}</span>
        {isCurrent && (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border bg-accent-soft text-accent border-accent/20">
            <Check className="w-3 h-3" strokeWidth={3} aria-hidden />
            {t.paths.current}
          </span>
        )}
      </span>
      <span className="mt-2 block flex-1 text-[14px] text-ink-500 leading-relaxed">{t.styles[path.style].pitch}</span>
      <span className="mt-4 block text-[13px] text-ink-600">
        {plural(locale, total, t.card.lessons)}
        {done > 0 && `, ${plural(locale, done, t.paths.lessonsDone)}`}
      </span>
      <span className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-accent group-hover:underline underline-offset-4">
        {isCurrent ? t.paths.continueHere : t.paths.follow}
      </span>
    </>
  );
}

// Above the track of a family path: which path it is and the way to switch. A path opened by
// its own slug may not be the one the student follows, so it offers to make it theirs.
export function PathBar({ opening, t }: { opening: OpeningSummary; t: T }) {
  const family = opening.family;
  const style = opening.style;
  if (!family || !style) return null;

  const isActive = opening.chosenStyle === style;
  const isFamilyEntry = opening.slug === family;

  return (
    <Card elevation="flat" className="mb-4 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <div className="min-w-0">
          <p className="font-display font-semibold text-[20px] text-ink-900">
            {format(isActive || isFamilyEntry ? t.paths.yourPath : t.paths.path, { style: t.styles[style].label.toLowerCase() })}
          </p>
          <p className="text-[13px] text-ink-500 leading-relaxed">
            {isActive || isFamilyEntry
              ? t.styles[style].pitch
              : opening.chosenStyle
                ? format(t.paths.otherChosen, { style: t.styles[opening.chosenStyle].label })
                : t.paths.noneChosen}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 sm:shrink-0">
        {!isActive && !isFamilyEntry && (
          <ChoosePathButton family={family} style={style} goTo={null} className={buttonClasses({ variant: "primary", size: "sm" })}>
            {t.paths.follow}
          </ChoosePathButton>
        )}
        <Link href={`/openings/${encodeURIComponent(family)}?trocar=1`} className={buttonClasses({ variant: "secondary", size: "sm" })}>
          {t.paths.switch}
        </Link>
      </div>
    </Card>
  );
}
