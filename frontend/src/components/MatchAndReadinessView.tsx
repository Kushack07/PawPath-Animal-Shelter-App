import { useMemo, useState } from 'react';
import { ArrowRight, CheckSquare, Square } from 'lucide-react';
import type { AdopterPreferences, AgeGroup, PetListing, PetSize, Species } from '../types';
import { READINESS_CHECKLIST_ITEMS } from '../data/sampleData';
import { buildMatchRecommendations } from '../utils/matching';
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

  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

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

  const completedCount = READINESS_CHECKLIST_ITEMS.filter((item) => checkedItems[item.id]).length;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="max-w-2xl">
        <h1 className="font-display text-3xl font-semibold text-[#1F2421] sm:text-4xl">
          Find potentially suitable companions
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#586059]">
          This optional questionnaire suggests listings based on what you share and explains why each pet appears. Suggestions are helpful starting points—not guarantees or adoption decisions.
        </p>
      </div>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-12">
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
      <section className="mt-16 border-t border-[#E5E0D7] pt-12">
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
            {completedCount} of {READINESS_CHECKLIST_ITEMS.length} checked
          </span>
        </div>

        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {READINESS_CHECKLIST_ITEMS.map((item) => {
            const done = Boolean(checkedItems[item.id]);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setCheckedItems((prev) => ({ ...prev, [item.id]: !done }))}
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
          className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-[#1E4D3B] hover:underline underline-offset-4"
        >
          Browse all adoptable pets
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>
    </main>
  );
}
