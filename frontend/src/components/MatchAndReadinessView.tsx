import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, CheckSquare, Copy, Printer, RotateCcw, Square } from 'lucide-react';
import type { AdopterPreferences, AgeGroup, PetListing, PetSize, Species } from '../types';
import { READINESS_CHECKLIST_ITEMS } from '../data/sampleData';
import { buildMatchRecommendations } from '../utils/matching';
import {
  getChecklistProgress,
  loadStoredChecklist,
  saveStoredChecklist,
  serializeChecklistSummary,
  type CheckedChecklistMap,
} from '../utils/readinessChecklist';
import { PetPhotoFrame } from './SharedUi';

interface MatchAndReadinessViewProps {
  pets: PetListing[];
  initialPreferences?: AdopterPreferences;
  onSavePreferences?: (prefs: AdopterPreferences) => Promise<void>;
  onSelectPet: (pet: PetListing) => void;
  onOpenDirectory: () => void;
  isSignedIn: boolean;
}

const SPECIES_OPTIONS: { value: Species; label: string }[] = [
  { value: 'dog', label: 'Dogs' },
  { value: 'cat', label: 'Cats' },
  { value: 'rabbit', label: 'Rabbits' },
  { value: 'small_animal', label: 'Small animals' },
];

const SIZE_OPTIONS: { value: PetSize; label: string }[] = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
  { value: 'extra_large', label: 'Extra large' },
];

const AGE_OPTIONS: { value: AgeGroup; label: string }[] = [
  { value: 'baby', label: 'Baby' },
  { value: 'young', label: 'Young' },
  { value: 'adult', label: 'Adult' },
  { value: 'senior', label: 'Senior' },
];

const VALID_CHECKLIST_IDS = new Set(READINESS_CHECKLIST_ITEMS.map((item) => item.id));

function getBrowserStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function MatchAndReadinessView({
  pets,
  initialPreferences,
  onSavePreferences,
  onSelectPet,
  onOpenDirectory,
  isSignedIn,
}: MatchAndReadinessViewProps) {
  const [prefs, setPrefs] = useState<AdopterPreferences>({
    postalCode: initialPreferences?.postalCode ?? '',
    housingType: initialPreferences?.housingType ?? 'apartment',
    hasChildren: initialPreferences?.hasChildren ?? false,
    hasDogs: initialPreferences?.hasDogs ?? false,
    hasCats: initialPreferences?.hasCats ?? false,
    experienceLevel: initialPreferences?.experienceLevel ?? 'first_time',
    activityLevel: initialPreferences?.activityLevel ?? 'moderate',
    preferredSpecies: initialPreferences?.preferredSpecies ?? ['dog', 'cat'],
    preferredSizes: initialPreferences?.preferredSizes ?? ['small', 'medium'],
    preferredAges: initialPreferences?.preferredAges ?? ['adult'],
    openToSpecialCare: initialPreferences?.openToSpecialCare ?? false,
  });

  const [checkedItems, setCheckedItems] = useState<CheckedChecklistMap>(() =>
    loadStoredChecklist(getBrowserStorage(), VALID_CHECKLIST_IDS)
  );
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveStoredChecklist(getBrowserStorage(), checkedItems, VALID_CHECKLIST_IDS);
  }, [checkedItems]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const toggleInList = <T,>(arr: T[] | undefined, item: T): T[] => {
    const list = arr ?? [];
    return list.includes(item) ? list.filter((i) => i !== item) : [...list, item];
  };

  const recommendations = useMemo(() => buildMatchRecommendations(pets, prefs), [pets, prefs]);

  const handleSavePrefs = async () => {
    if (!onSavePreferences || !isSignedIn) {
      setSaveMessage('Sign in anytime to save these preferences to your account.');
      return;
    }
    try {
      await onSavePreferences(prefs);
      setSaveMessage('Preferences saved to your profile.');
    } catch {
      setSaveMessage('Could not save preferences right now.');
    }
  };

  const progress = useMemo(
    () => getChecklistProgress(READINESS_CHECKLIST_ITEMS, checkedItems),
    [checkedItems]
  );

  const handleResetChecklist = () => {
    setCheckedItems({});
    saveStoredChecklist(getBrowserStorage(), {}, VALID_CHECKLIST_IDS);
  };

  const handleCopyChecklistSummary = async () => {
    const summaryText = serializeChecklistSummary(READINESS_CHECKLIST_ITEMS, checkedItems);
    let copied = false;

    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(summaryText);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied && typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      try {
        textarea.value = summaryText;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      } finally {
        if (textarea.parentNode) {
          textarea.parentNode.removeChild(textarea);
        }
      }
    }

    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    setCopyStatus(copied ? 'copied' : 'error');
    copyTimerRef.current = window.setTimeout(() => {
      setCopyStatus('idle');
      copyTimerRef.current = null;
    }, 3000);
  };

  const handlePrintChecklist = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 print:max-w-none print:px-0 print:py-2">
      <div className="max-w-2xl print:hidden">
        <h1 className="font-display text-3xl font-semibold text-[#1F2421] sm:text-4xl">
          Find potentially suitable companions
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#586059]">
          This optional questionnaire suggests listings based on what you share and explains why each pet appears. Suggestions are helpful starting points—not guarantees or adoption decisions.
        </p>
      </div>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-12 print:hidden">
        {/* Questionnaire */}
        <section className="rounded-xl border border-[#E5E0D7] bg-white p-6 lg:col-span-5">
          <h2 className="font-display text-xl font-semibold text-[#1F2421]">Your preferences</h2>

          <div className="mt-5 space-y-5 text-sm">
            <div>
              <label htmlFor="match-zip" className="block text-xs font-medium text-[#1F2421]">
                Postal code (optional)
              </label>
              <input
                id="match-zip"
                type="text"
                value={prefs.postalCode ?? ''}
                onChange={(e) => setPrefs((p) => ({ ...p, postalCode: e.target.value.slice(0, 10) }))}
                placeholder="e.g. 97209"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E5E0D7] px-3 tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="match-housing" className="block text-xs font-medium text-[#1F2421]">
                  Housing
                </label>
                <select
                  id="match-housing"
                  value={prefs.housingType}
                  onChange={(e) => setPrefs((p) => ({ ...p, housingType: e.target.value as AdopterPreferences['housingType'] }))}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-2.5"
                >
                  <option value="apartment">Apartment</option>
                  <option value="house">House</option>
                  <option value="townhouse">Townhouse</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="match-activity" className="block text-xs font-medium text-[#1F2421]">
                  Activity level
                </label>
                <select
                  id="match-activity"
                  value={prefs.activityLevel}
                  onChange={(e) => setPrefs((p) => ({ ...p, activityLevel: e.target.value as AdopterPreferences['activityLevel'] }))}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-2.5"
                >
                  <option value="calm">Calm</option>
                  <option value="moderate">Moderate</option>
                  <option value="active">Active</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="match-experience" className="block text-xs font-medium text-[#1F2421]">
                Pet-care experience
              </label>
              <select
                id="match-experience"
                value={prefs.experienceLevel}
                onChange={(e) => setPrefs((p) => ({ ...p, experienceLevel: e.target.value as AdopterPreferences['experienceLevel'] }))}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-2.5"
              >
                <option value="first_time">First-time adopter</option>
                <option value="some_experience">Some prior experience</option>
                <option value="experienced">Experienced caregiver</option>
              </select>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-[#1F2421]">Open to species</legend>
              <div className="flex flex-wrap gap-2">
                {SPECIES_OPTIONS.map((opt) => {
                  const active = (prefs.preferredSpecies ?? []).includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, preferredSpecies: toggleInList(p.preferredSpecies, opt.value) }))}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#1E4D3B] bg-[#1E4D3B] text-white'
                          : 'border-[#E5E0D7] bg-white text-[#3F4640] hover:bg-[#F2EFE9]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-[#1F2421]">Preferred size</legend>
              <div className="flex flex-wrap gap-2">
                {SIZE_OPTIONS.map((opt) => {
                  const active = (prefs.preferredSizes ?? []).includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, preferredSizes: toggleInList(p.preferredSizes, opt.value) }))}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#1E4D3B] bg-[#1E4D3B] text-white'
                          : 'border-[#E5E0D7] bg-white text-[#3F4640] hover:bg-[#F2EFE9]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-[#1F2421]">Preferred age</legend>
              <div className="flex flex-wrap gap-2">
                {AGE_OPTIONS.map((opt) => {
                  const active = (prefs.preferredAges ?? []).includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, preferredAges: toggleInList(p.preferredAges, opt.value) }))}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#1E4D3B] bg-[#1E4D3B] text-white'
                          : 'border-[#E5E0D7] bg-white text-[#3F4640] hover:bg-[#F2EFE9]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="space-y-2 border-t border-[#E5E0D7] pt-4">
              <legend className="text-xs font-medium text-[#1F2421]">Household members</legend>
              <label className="flex items-center gap-2.5 text-[#3F4640]">
                <input type="checkbox" checked={Boolean(prefs.hasChildren)} onChange={(e) => setPrefs((p) => ({ ...p, hasChildren: e.target.checked }))} className="h-4 w-4 accent-[#1E4D3B]" />
                Children in the home
              </label>
              <label className="flex items-center gap-2.5 text-[#3F4640]">
                <input type="checkbox" checked={Boolean(prefs.hasDogs)} onChange={(e) => setPrefs((p) => ({ ...p, hasDogs: e.target.checked }))} className="h-4 w-4 accent-[#1E4D3B]" />
                Resident dog(s)
              </label>
              <label className="flex items-center gap-2.5 text-[#3F4640]">
                <input type="checkbox" checked={Boolean(prefs.hasCats)} onChange={(e) => setPrefs((p) => ({ ...p, hasCats: e.target.checked }))} className="h-4 w-4 accent-[#1E4D3B]" />
                Resident cat(s)
              </label>
              <label className="flex items-center gap-2.5 text-[#3F4640]">
                <input type="checkbox" checked={Boolean(prefs.openToSpecialCare)} onChange={(e) => setPrefs((p) => ({ ...p, openToSpecialCare: e.target.checked }))} className="h-4 w-4 accent-[#1E4D3B]" />
                Open to pets needing special care
              </label>
            </fieldset>

            <button
              type="button"
              onClick={handleSavePrefs}
              className="h-10 w-full rounded-lg bg-[#1E4D3B] px-4 text-sm font-medium text-white hover:bg-[#173D2E]"
            >
              Save preferences
            </button>
            {saveMessage && (
              <p className="text-xs text-[#1E4D3B]" role="status">
                {saveMessage}
              </p>
            )}
          </div>
        </section>

        {/* Suggestions */}
        <section className="space-y-4 lg:col-span-7">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Suggested listings</h2>
            <span className="text-xs text-[#586059]">Updated automatically as you adjust answers</span>
          </div>

          {recommendations.length === 0 ? (
            <div className="rounded-xl border border-[#E5E0D7] bg-white p-8 text-center">
              <p className="text-sm text-[#586059]">No active listings available to suggest right now.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {recommendations.map(({ pet, reasons, considerations }) => (
                <article
                  key={pet.id}
                  className="grid overflow-hidden rounded-xl border border-[#E5E0D7] bg-white sm:grid-cols-[180px_1fr]"
                >
                  <button
                    type="button"
                    onClick={() => onSelectPet(pet)}
                    className="h-44 w-full bg-[#EFECE5] sm:h-full"
                  >
                    <PetPhotoFrame pet={pet} className="h-full w-full" />
                  </button>
                  <div className="flex flex-col p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => onSelectPet(pet)}
                          className="font-display text-xl font-semibold text-[#1F2421] hover:text-[#1E4D3B]"
                        >
                          {pet.name}
                        </button>
                        <p className="text-xs text-[#586059]">
                          {pet.breed}
                          <span aria-hidden="true"> · </span>
                          {pet.city}, {pet.state}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectPet(pet)}
                        className="text-xs font-semibold text-[#1E4D3B] whitespace-nowrap hover:underline underline-offset-4"
                      >
                        View profile
                      </button>
                    </div>

                    <div className="mt-3 space-y-1">
                      <p className="text-xs font-medium text-[#1E4D3B]">Why this may be worth a look:</p>
                      <ul className="list-disc pl-4 text-xs text-[#3F4640] space-y-0.5">
                        {reasons.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </div>

                    {considerations.length > 0 && (
                      <div className="mt-2.5 space-y-1">
                        <p className="text-xs font-medium text-[#8A3E24]">Things to check with the shelter:</p>
                        <ul className="list-disc pl-4 text-xs text-[#586059] space-y-0.5">
                          {considerations.map((c) => (
                            <li key={c}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Adoption Readiness Checklist */}
      <section className="mt-16 border-t border-[#E5E0D7] pt-12 print:mt-0 print:border-t-0 print:pt-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-semibold text-[#1F2421]">
              Adoption readiness checklist
            </h2>
            <p className="mt-1.5 text-sm text-[#586059]">
              A quiet, supportive self-check for your household. This is optional and never blocks you from contacting a shelter.
            </p>
          </div>
          <span className="text-sm font-medium text-[#1E4D3B] tabular-nums">
            {progress.completed} of {progress.total} checked ({progress.percent}%)
          </span>
        </div>

        <div className="mt-4">
          <div
            role="progressbar"
            aria-label="Adoption readiness checklist progress"
            aria-valuenow={progress.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuetext={`${progress.completed} of ${progress.total} checked (${progress.percent}%)`}
            className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFECE5] print:border print:border-[#D8D3C8]"
          >
            <div
              className="h-full rounded-full bg-[#1E4D3B] transition-all duration-200"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5 print:hidden">
          <button
            type="button"
            onClick={handleCopyChecklistSummary}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
              copyStatus === 'copied'
                ? 'border-[#1E4D3B] bg-[#EBF2EE] text-[#1E4D3B]'
                : copyStatus === 'error'
                  ? 'border-[#8A3E24] bg-[#F9EFEA] text-[#8A3E24]'
                  : 'border-[#E5E0D7] bg-white text-[#1F2421] hover:border-[#1E4D3B] hover:text-[#1E4D3B]'
            }`}
          >
            {copyStatus === 'copied' ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Summary copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy summary
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handlePrintChecklist}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E0D7] bg-white px-3 text-xs font-medium text-[#1F2421] transition-colors hover:border-[#1E4D3B] hover:text-[#1E4D3B]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print checklist
          </button>

          <button
            type="button"
            onClick={handleResetChecklist}
            disabled={progress.completed === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E0D7] bg-white px-3 text-xs font-medium text-[#586059] transition-colors hover:border-[#1E4D3B] hover:text-[#1F2421] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset checklist
          </button>

          {copyStatus === 'copied' && (
            <span className="text-xs text-[#1E4D3B]" role="status">
              Checklist summary copied to clipboard.
            </span>
          )}
          {copyStatus === 'error' && (
            <span className="text-xs text-[#8A3E24]" role="status">
              Could not access clipboard automatically. Try printing or selecting the items manually.
            </span>
          )}
        </div>

        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {READINESS_CHECKLIST_ITEMS.map((item) => {
            const done = Boolean(checkedItems[item.id]);
            return (
              <li key={item.id} className="print:break-inside-avoid">
                <button
                  type="button"
                  onClick={() => setCheckedItems((prev) => ({ ...prev, [item.id]: !done }))}
                  aria-pressed={done}
                  className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                    done
                      ? 'border-[#1E4D3B] bg-[#EBF2EE]/60 print:border-[#1F2421] print:bg-white'
                      : 'border-[#E5E0D7] bg-white hover:bg-[#FAF8F4] print:border-[#C9C3B8]'
                  }`}
                >
                  {done ? (
                    <CheckSquare className="mt-0.5 h-5 w-5 shrink-0 text-[#1E4D3B] print:text-[#1F2421]" aria-hidden="true" />
                  ) : (
                    <Square className="mt-0.5 h-5 w-5 shrink-0 text-[#7B827C]" aria-hidden="true" />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-[#1F2421]">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#586059]">{item.detail}</p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          onClick={onOpenDirectory}
          className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-[#1E4D3B] hover:underline underline-offset-4 print:hidden"
        >
          Browse all adoptable pets
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>
    </main>
  );
}
