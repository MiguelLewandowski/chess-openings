import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { isGuestEmail } from "@chess-openings/domain";
import { getSession } from "@/lib/session";
import { apiClient, type DueReview } from "@/lib/api-client";
import { openingView } from "@/lib/opening-paths";
import { courseName } from "@/lib/course-name";
import { courseScreen } from "@/lib/course-language";
import { shelfCover } from "@/lib/bookshelf";
import { getI18n } from "@/i18n/server";
import { CourseScreenFrame } from "@/components/chess/CourseScreenFrame";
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

  if (openingView(opening, { switching: query.trocar !== undefined }) === "choose") {
    return (
      <CourseScreenFrame screen={screen}>
        <PathChoice opening={opening} token={session?.apiToken ?? null} locale={locale} t={t.openings} nav={screen.nav.openings} />
      </CourseScreenFrame>
    );
  }

  // The cover is the shelf's (public); the due reviews pick the main action. Neither is worth
  // failing the page for.
  const [covers, due] = await Promise.all([
    apiClient.openings.covers().catch(() => []),
    session ? apiClient.progress.dueReviews(session.apiToken).catch((): DueReview[] => []) : Promise.resolve<DueReview[]>([]),
  ]);

  return (
    <CourseScreenFrame screen={screen}>
      <CourseNotebook
        opening={opening}
        cover={opening.isTutorial ? null : shelfCover(covers.find((c) => c.openingId === opening.id))}
        due={due}
        canRedeem={Boolean(session) && !isGuestEmail(session?.email ?? "")}
        interfaceLocale={screen.interfaceLocale}
        locale={locale}
        messages={t}
        nav={screen.nav}
      />
    </CourseScreenFrame>
  );
}
