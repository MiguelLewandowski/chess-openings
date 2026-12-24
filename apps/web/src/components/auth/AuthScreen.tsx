import Link from 'next/link';
import { PublicHeader, publicHeaderLink } from '@/components/layout/PublicHeader';
import { getI18n } from '@/i18n/server';

// Cloth spines along the foot of the welcome panel: plain books, no titles. The heights vary
// the way a real shelf does.
const SPINES = [
  { cloth: 'bg-cloth-green', h: 140, w: 38 },
  { cloth: 'bg-cloth-navy', h: 128, w: 34 },
  { cloth: 'bg-cloth-wine', h: 146, w: 38 },
  { cloth: 'bg-cloth-plum', h: 134, w: 36 },
  { cloth: 'bg-cloth-ochre', h: 118, w: 32 },
  { cloth: 'bg-cloth-slate', h: 138, w: 30 },
];

// The frame shared by log in, sign up and the two password pages (identity 6): the walnut bar on
// top, then a split screen. On the left, from 900px up, the shop's welcome on walnut with a row
// of books; on the right, the form on a sheet of paper. On a phone only the form shows, so the
// fields are on the first screen.
// `book`: the course the visitor was opening stands on the shelf, in the place of the welcome.
// `other`: the way to the other form (log in or create an account), beside the title.
export async function AuthScreen({ title, lead, book, other, children }: {
  title: string;
  lead?: string;
  book?: React.ReactNode;
  other?: { question: string; label: string; href: string };
  children: React.ReactNode;
}) {
  const { t } = await getI18n();
  const hero = t.home.hero;
  const [before, after] = hero.title.split('{play}');
  return (
    <div className="flex min-h-screen flex-col bg-surface-app">
      <PublicHeader homeLabel={t.home.header.home}>
        <Link href="/" className={`${publicHeaderLink} max-sm:hidden`}>
          {t.home.header.home}
        </Link>
      </PublicHeader>

      <div className="grid flex-1 min-[900px]:grid-cols-2">
        <div
          aria-hidden={book ? undefined : true}
          className={`wood-side relative hidden flex-col justify-between overflow-hidden px-12 min-[900px]:flex ${book ? 'pt-8' : 'gap-10 pt-14'}`}
        >
          {book ?? (
          <div className="max-w-[26em]">
            <p className="font-display text-display font-semibold leading-[1.05] tracking-[-0.01em] text-on-wood">
              {before}
              <em className="font-medium text-brass-light">{hero.play}</em>
              {after}
            </p>
            <p className="mt-4 text-body leading-relaxed text-on-wood-muted">{hero.lead}</p>
          </div>
          )}
          <div>
            {!book && <div className="flex items-end gap-1 px-1.5">
              {SPINES.map((spine, index) => (
                <span
                  key={index}
                  className={`${spine.cloth} block rounded-t-[3px] shadow-[inset_0_10px_0_-7px_rgba(217,184,108,.7),inset_0_-14px_0_-11px_rgba(217,184,108,.7),2px_0_3px_rgba(0,0,0,.3)]`}
                  style={{ height: spine.h, width: spine.w }}
                />
              ))}
            </div>}
            <div className="-mx-12 h-3.5 bg-wood-deep shadow-[inset_0_2px_0_rgba(195,154,74,.35)]" />
          </div>
        </div>

        <div className="flex items-start justify-center px-4 pt-8 pb-12 sm:items-center sm:py-4">
          <main className="w-full max-w-[440px] rounded-[2px] bg-paper-live px-5 pt-5 pb-6 shadow-(--shadow-stack) sm:px-7">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-ribbon pb-2.5">
              <h1 className="font-display text-title font-semibold leading-[1.05] text-ink-900">{title}</h1>
              {other && (
                <p className="text-caption text-ink-600">
                  {other.question} <Link href={other.href} className="link-pen">{other.label}</Link>
                </p>
              )}
            </div>
            {lead && <p className="mb-4 text-body leading-snug text-ink-600">{lead}</p>}
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
