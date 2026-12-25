import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { apiClient, type DueReview } from "@/lib/api-client";
import { openingView } from "@/lib/opening-paths";
import { DEFAULT_BOT_LEVEL, botLevel, opponentKey } from "@/lib/sparring-bot";
import { courseName } from "@/lib/course-name";
import { courseScreen } from "@/lib/course-language";
import { getI18n } from "@/i18n/server";
import { CourseScreenFrame } from "@/components/chess/CourseScreenFrame";
import { PreviewStrip } from "@/components/course/PreviewStrip";
import { PathChoice } from "./PathChoice";
import { CourseNotebook } from "./CourseNotebook";

// The tab title and the page need the same opening: cache() makes it one request. With the
// token, a family comes with the path the student chose.
const findOpening = cache((slug: string, token: string | undefined) => apiClient.openings.findBySlug(slug, token));

interface OpeningPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: OpeningPageProps): Promise<Metadata> {
  const [session, { t }] = await Promise.all([getSession(), getI18n()]);
  const opening = await findOpening((await params).slug, session?.apiToken);
  return { title: opening ? courseName(opening.name) : t.openings.meta.openingFallback };
}

// A family with several paths shows the choice until the student picks one (and again on
// `?trocar`); otherwise, the course's notebook: cover, index and notes.
export default async function OpeningPage({ params, searchParams }: OpeningPageProps) {
  const [{ slug }, query, session] = await Promise.all([params, searchParams, getSession()]);

  const opening = await findOpening(slug, session?.apiToken);
  if (!opening) notFound();

  // The whole screen speaks the course language; the menu and the way back keep the interface one.
  const screen = courseScreen((await getI18n()).locale, opening.language);
  const { t, locale } = screen;
  const strip = opening.access.status === "DRAFT" && (
    <PreviewStrip>
      <span lang={screen.interfaceLocale}>{screen.nav.courses.preview.strip}</span>
    </PreviewStrip>
  );

  if (openingView(opening, { switching: query.trocar !== undefined }) === "choose") {
    return (
      <CourseScreenFrame screen={screen} strip={strip}>
        <PathChoice opening={opening} token={session?.apiToken ?? null} locale={locale} t={t.openings} nav={screen.nav.openings} />
      </CourseScreenFrame>
    );
  }

  // The due reviews pick the main action: not worth failing the page for.
  const dueReviews: Promise<DueReview[]> = session ? apiClient.progress.dueReviews(session.apiToken).catch(() => []) : Promise.resolve([]);
  // Playing the opening is an offer for who has finished a lesson of it.
  const studied = opening.track.branches.some((branch) => branch.lessons.some((lesson) => lesson.state === "DONE"));
  const suggested =
    session && studied && !opening.isTutorial
      ? apiClient.sparring.opponent(session.apiToken).then((o) => opponentKey(botLevel(o.level).key)).catch(() => DEFAULT_BOT_LEVEL)
      : null;
  const [due, opponent] = await Promise.all([dueReviews, suggested]);

  return (
    <CourseScreenFrame screen={screen} strip={strip}>
      <CourseNotebook
        opening={opening}
        due={due}
        opponent={opponent}
        interfaceLocale={screen.interfaceLocale}
        locale={locale}
        messages={t}
        nav={screen.nav}
      />
    </CourseScreenFrame>
  );
}
