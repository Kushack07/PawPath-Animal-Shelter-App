import { useState } from 'react';
import { ArrowLeft, CheckSquare, Info, Square } from 'lucide-react';
import type { CareGuide } from '../types';
import { CATEGORY_LABELS, POST_ADOPTION_CHECKLIST_ITEMS } from '../data/sampleData';
import { formatShortDate } from '../utils/freshness';

interface CareGuidesViewProps {
  guides: CareGuide[];
  initialGuideId?: string | null;
}

const CATEGORIES = [
  'all',
  'getting_started',
  'adoption_preparation',
  'nutrition',
  'training',
  'health',
  'post_adoption',
] as const;

export function CareGuidesView({ guides, initialGuideId = null }: CareGuidesViewProps) {
  const [category, setCategory] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(initialGuideId);
  const [postChecked, setPostChecked] = useState<Record<string, boolean>>({});

  const publishedGuides = guides.filter((g) => g.status === 'published');
  const selected = selectedId ? publishedGuides.find((g) => g.id === selectedId) : null;

  const filtered =
    category === 'all'
      ? publishedGuides
      : publishedGuides.filter((g) => g.category === category);

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="max-w-2xl">
        <h1 className="font-display text-3xl font-semibold text-[#1F2421] sm:text-4xl">
          Care guides &amp; resources
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#586059]">
          Practical preparation and everyday care guidance written and reviewed by rescue partners.
        </p>
      </div>

      {/* Prominent non-veterinary educational notice */}
      <div className="mt-6 flex items-start gap-3 rounded-xl border border-[#D8E1DA] bg-[#F2F6F3] p-4 text-sm text-[#2C4035]">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#1E4D3B]" aria-hidden="true" />
        <p>
          <strong className="font-semibold">Educational notice:</strong> These guides share general pet-care information and are not a substitute for advice, diagnosis, or emergency care from a licensed veterinarian. If you have a health concern or emergency, contact a veterinarian or local emergency clinic directly.
        </p>
      </div>

      {selected ? (
        <article className="mt-8 max-w-3xl">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#586059] hover:text-[#1E4D3B]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All care guides
          </button>

          <p className="mt-6 text-xs text-[#586059]">
            <span>{CATEGORY_LABELS[selected.category] ?? selected.category}</span>
            <span aria-hidden="true"> · </span>
            <span>Reviewed {formatShortDate(selected.lastReviewedAt)}</span>
            {selected.readTimeMinutes && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">{selected.readTimeMinutes} min read</span>
              </>
            )}
            {selected.isSampleData && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-[#8C5A1E]">Sample content</span>
              </>
            )}
          </p>

          <h2 className="mt-2 font-display text-3xl font-semibold text-[#1F2421]">
            {selected.title}
          </h2>
          <p className="mt-2 text-sm text-[#586059]">
            Author / reviewing organization: <strong className="font-medium text-[#1F2421]">{selected.authorOrOrg}</strong>
          </p>
          <p className="mt-4 text-base leading-relaxed text-[#3F4640]">{selected.summary}</p>

          <div className="mt-8 space-y-6 border-t border-[#E5E0D7] pt-6">
            {(selected.sections ?? []).map((sec) => (
              <section key={sec.heading}>
                <h3 className="font-display text-xl font-semibold text-[#1F2421]">{sec.heading}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#3F4640]">{sec.body}</p>
              </section>
            ))}
          </div>
        </article>
      ) : (
        <>
          <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="Guide categories">
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#1E4D3B] text-white'
                      : 'border border-[#E5E0D7] bg-white text-[#4F5851] hover:bg-[#F2EFE9]'
                  }`}
                >
                  {cat === 'all' ? 'All topics' : CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>

          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((guide) => (
              <article
                key={guide.id}
                className="flex flex-col rounded-xl border border-[#E5E0D7] bg-white p-6"
              >
                <p className="text-xs text-[#586059]">
                  <span>{CATEGORY_LABELS[guide.category] ?? guide.category}</span>
                  {guide.readTimeMinutes && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">{guide.readTimeMinutes} min read</span>
                    </>
                  )}
                </p>
                <h2 className="mt-2 font-display text-xl font-semibold leading-snug text-[#1F2421]">
                  <button
                    type="button"
                    onClick={() => setSelectedId(guide.id)}
                    className="text-left hover:text-[#1E4D3B]"
                  >
                    {guide.title}
                  </button>
                </h2>
                <p className="mt-2.5 flex-1 text-sm leading-relaxed text-[#586059]">
                  {guide.summary}
                </p>
                <div className="mt-5 border-t border-[#F0ECE4] pt-3.5 text-xs text-[#586059]">
                  <p className="font-medium text-[#1F2421]">{guide.authorOrOrg}</p>
                  <p className="mt-0.5 tabular-nums">
                    Reviewed {formatShortDate(guide.lastReviewedAt)}
                    {guide.isSampleData && ' · Sample guide'}
                  </p>
                </div>
              </article>
            ))}
          </div>

          {/* Post-adoption checklist */}
          <section className="mt-16 border-t border-[#E5E0D7] pt-12">
            <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
              Post-adoption first-week checklist
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-[#586059]">
              Optional reminders for welcoming a newly adopted companion home.
            </p>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {POST_ADOPTION_CHECKLIST_ITEMS.map((item) => {
                const done = Boolean(postChecked[item.id]);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setPostChecked((p) => ({ ...p, [item.id]: !done }))}
                      aria-pressed={done}
                      className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                        done ? 'border-[#1E4D3B] bg-[#EBF2EE]/60' : 'border-[#E5E0D7] bg-white hover:bg-[#FAF8F4]'
                      }`}
                    >
                      {done ? (
                        <CheckSquare className="mt-0.5 h-5 w-5 shrink-0 text-[#1E4D3B]" aria-hidden="true" />
                      ) : (
                        <Square className="mt-0.5 h-5 w-5 shrink-0 text-[#7B827C]" aria-hidden="true" />
                      )}
                      <div>
                        <p className="text-sm font-semibold text-[#1F2421]">{item.title}</p>
                        <p className="mt-0.5 text-xs text-[#586059]">{item.detail}</p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}
