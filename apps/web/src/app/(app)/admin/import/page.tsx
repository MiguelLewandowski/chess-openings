'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Download, Loader2, Info, ShieldAlert } from 'lucide-react';
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page';
import { importStudyAction } from '@/app/actions/ingest.actions';
import { useI18n } from '@/i18n/client';
import type { Messages } from '@/i18n/messages';

function validateUrl(val: string, t: Messages['admin']['import']) {
  if (!val) return t.urlRequired;
  if (!val.startsWith('https://lichess.org/study/')) {
    return t.urlInvalid;
  }
  return '';
}

const inputClass = "w-full bg-surface-app border border-border-default rounded-[8px] px-4 py-2.5 text-caption text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-[background-color,border-color,box-shadow] duration-150";
const selectClass = "w-full bg-surface-app border border-border-default rounded-[8px] px-4 py-2.5 text-caption text-ink-900 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-[background-color,border-color,box-shadow] duration-150";

export default function ImportPage() {
  const { t: messages } = useI18n();
  const t = messages.admin.import;
  const [url, setUrl] = useState('');
  const [openingName, setOpeningName] = useState('');
  const [specificChapter, setSpecificChapter] = useState('');
  const [chapterLimit, setChapterLimit] = useState('');
  const [styleTag, setStyleTag] = useState('');
  // On by default: the reviewed-study flow. Off, the AI coach rewrites every comment.
  const [useAuthorComments, setUseAuthorComments] = useState(true);
  const [authored, setAuthored] = useState(false);
  const [loading, setLoading] = useState(false);
  const [urlError, setUrlError] = useState('');
  const [result, setResult] = useState<{ success?: boolean; message?: string; error?: string } | null>(null);

  const handleUrlBlur = () => {
    setUrlError(validateUrl(url, t));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateUrl(url, t);
    if (err) {
      setUrlError(err);
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      const data = await importStudyAction({
        url,
        openingName: openingName || undefined,
        specificChapter: specificChapter ? Number(specificChapter) : undefined,
        chapterLimit: chapterLimit ? Number(chapterLimit) : undefined,
        styleTags: styleTag ? [styleTag] : [],
        useAuthorComments,
        authored,
      });

      if (!data.success) {
        throw new Error(data.error || t.failed);
      }

      setResult({ success: true, message: data.message });
      setUrl('');
      setOpeningName('');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t.unexpected;
      setResult({ success: false, error: message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle subtitle={t.subtitle}>{t.title}</PageTitle>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-warning-soft border border-warning/20 rounded-lg text-caption font-bold text-warning shrink-0">
          <ShieldAlert className="w-3.5 h-3.5" />
          {t.badge}
        </span>
      </PageHeader>

      <PageBody>
        <div className="@container bg-surface-card border border-border-default rounded-[16px] p-5 sm:p-8 shadow-md">

          <div className="flex items-start gap-4 mb-8">
            <div className="bg-accent-soft p-3 rounded-[10px] text-accent shrink-0">
              <Download className="w-6 h-6" />
            </div>
            <p className="text-ink-500 text-caption leading-relaxed max-w-2xl">
              {t.intro}
            </p>
          </div>

          {/* Fields reflow with the space: one column on a phone, two, then four on wide screens. */}
          <form onSubmit={handleSubmit} className="grid grid-cols-1 @2xl:grid-cols-2 @6xl:grid-cols-4 gap-5">
            <div className="@2xl:col-span-2">
              <label htmlFor="import-url" className="block text-caption font-semibold text-ink-700 mb-1.5">
                {t.urlLabel}
              </label>
              <input
                id="import-url"
                type="url"
                required
                placeholder="https://lichess.org/study/xxxxxx"
                className={`${inputClass} ${urlError ? 'border-danger ring-2 ring-danger/20' : ''}`}
                value={url}
                onChange={e => {
                  setUrl(e.target.value);
                  if (urlError) setUrlError(validateUrl(e.target.value, t));
                }}
                onBlur={handleUrlBlur}
              />
              {urlError ? (
                <p className="mt-1.5 text-caption text-danger font-medium">{urlError}</p>
              ) : (
                <div className="flex items-center gap-1.5 mt-2 text-caption text-ink-400">
                  <Info className="w-3.5 h-3.5" />
                  <p>{t.urlHint}</p>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="import-name" className="block text-caption font-semibold text-ink-700 mb-1.5">
                {t.nameLabel} <span className="text-ink-400 font-normal">{t.optional}</span>
              </label>
              <input
                id="import-name"
                type="text"
                placeholder={t.namePlaceholder}
                className={inputClass}
                value={openingName}
                onChange={e => setOpeningName(e.target.value)}
              />
              <div className="flex items-center gap-1.5 mt-2 text-caption text-ink-400">
                <Info className="w-3.5 h-3.5" />
                <p>{t.nameHint}</p>
              </div>
            </div>

            <div>
              <label htmlFor="import-style" className="block text-caption font-semibold text-ink-700 mb-1.5">
                {t.styleLabel} <span className="text-ink-400 font-normal">{t.optional}</span>
              </label>
              <select
                id="import-style"
                className={selectClass}
                value={styleTag}
                onChange={e => setStyleTag(e.target.value)}
              >
                <option value="">{t.stylePlaceholder}</option>
                <option value="Aggressive">{t.styleAggressive}</option>
                <option value="Solid">{t.styleSolid}</option>
                <option value="Positional">{t.stylePositional}</option>
                <option value="Universal">{t.styleUniversal}</option>
              </select>
            </div>

            <div>
              <label htmlFor="import-chapter" className="block text-caption font-semibold text-ink-700 mb-1.5">
                {t.chapterLabel} <span className="text-ink-400 font-normal">{t.optional}</span>
              </label>
              <input
                id="import-chapter"
                type="number"
                min="1"
                placeholder={t.chapterPlaceholder}
                className={inputClass}
                value={specificChapter}
                onChange={e => setSpecificChapter(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="import-limit" className="block text-caption font-semibold text-ink-700 mb-1.5">
                {t.limitLabel} <span className="text-ink-400 font-normal">{t.optional}</span>
              </label>
              <input
                id="import-limit"
                type="number"
                min="1"
                placeholder={t.limitPlaceholder}
                className={inputClass}
                value={chapterLimit}
                onChange={e => setChapterLimit(e.target.value)}
              />
            </div>

            <label className="col-span-full flex items-start gap-3 rounded-[10px] border border-border-default bg-surface-app p-4 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-accent"
                checked={useAuthorComments}
                onChange={e => setUseAuthorComments(e.target.checked)}
              />
              <span>
                <span className="block text-caption font-semibold text-ink-900">{t.authorComments}</span>
                <span className="block text-caption text-ink-500 mt-0.5 leading-relaxed">
                  {t.authorCommentsBefore} <code className="font-mono">[REVISAR</code> {t.authorCommentsAfter}
                </span>
              </span>
            </label>

            <label className="col-span-full flex items-start gap-3 rounded-[10px] border border-border-default bg-surface-app p-4 cursor-pointer">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-accent" checked={authored} onChange={e => setAuthored(e.target.checked)} />
              <span>
                <span className="block text-caption font-semibold text-ink-900">{t.authored}</span>
                <span className="block text-caption text-ink-500 mt-0.5 leading-relaxed">{t.authoredNote}</span>
              </span>
            </label>

            <p className="col-span-full flex items-start gap-1.5 text-caption text-ink-500">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              {t.reimportWarning}
            </p>

            <div className="col-span-full flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="w-full @2xl:w-auto @2xl:px-8 py-3.5 rounded-[8px] font-semibold text-caption transition-[background-color,border-color,box-shadow] duration-150 flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-on-accent shadow-sm active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    {t.submitting}
                  </>
                ) : (
                  t.submit
                )}
              </button>
            </div>
          </form>

          {result && (
            <div className={`mt-8 p-5 rounded-[10px] border animate-in fade-in slide-in-from-bottom-2 ${
              result.success
                ? 'bg-success-soft border-success/20 text-success'
                : 'bg-danger-soft border-danger/20 text-danger'
            }`}>
              <p className="font-bold text-caption">
                {result.success ? t.success : t.error}
              </p>
              <p className="mt-2 text-ink-700 text-caption">{result.message || result.error}</p>
              {result.success && (
                <div className="mt-4">
                  <Link href="/openings" className="text-caption font-semibold text-accent hover:underline underline-offset-4">
                    &larr; {t.backToCatalog}
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </PageBody>
    </div>
  );
}
