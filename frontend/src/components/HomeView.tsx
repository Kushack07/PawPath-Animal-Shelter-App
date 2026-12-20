import { useState } from 'react';
import { ArrowRight, Heart, Search } from 'lucide-react';
import type { CareGuide, FreshnessConfig, PetListing, Shelter } from '../types';
import { CARE_IMAGE, CATEGORY_LABELS, HERO_IMAGE } from '../data/sampleData';
import { evaluateListingReliability, formatShortDate } from '../utils/freshness';
import { FreshnessLabel, PetPhotoFrame, VerificationLabel } from './SharedUi';
import type { AppRoute } from './Header';

interface HomeViewProps {
  pets: PetListing[];
  shelters: Shelter[];
  guides: CareGuide[];
  freshnessConfig: FreshnessConfig;
  savedPetIds: Set<string>;
  onToggleSave: (pet: PetListing) => void;
  onSelectPet: (pet: PetListing) => void;
  onSearchDirectory: (query: string, species: string) => void;
  onNavigate: (route: AppRoute) => void;
  onSelectShelter: (shelterId: string) => void;
  onSelectGuide: (guideId: string) => void;
}

export function HomeView({
  pets,
  shelters,
  guides,
  freshnessConfig,
  savedPetIds,
  onToggleSave,
  onSelectPet,
  onSearchDirectory,
  onNavigate,
  onSelectShelter,
  onSelectGuide,
}: HomeViewProps) {
  const [searchText, setSearchText] = useState('');
  const [species, setSpecies] = useState('all');

  const activePets = pets.filter((p) => {
    if (p.publicationState !== 'published') return false;
    const rel = evaluateListingReliability(p, freshnessConfig);
    return rel.state !== 'expired_archived';
  });

  const featuredPets = activePets.filter((p) => p.photos.length > 0).slice(0, 3);
  const recentlyUpdated = [...activePets]
    .sort((a, b) => new Date(b.lastConfirmedAt).getTime() - new Date(a.lastConfirmedAt).getTime())
    .slice(0, 3);

  const shelterById = new Map(shelters.map((s) => [s.id, s]));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchDirectory(searchText.trim(), species);
  };

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6">
      {/* Hero section */}
      <section className="grid items-stretch gap-8 py-12 lg:grid-cols-12 lg:py-16">
        <div className="flex flex-col justify-center lg:col-span-6">
          <p className="text-xs font-medium text-[#1E4D3B]">
            Trusted shelter discovery · Sample catalog included
          </p>
          <h1 className="headline-balance mt-3 font-display text-[clamp(2.4rem,4.4vw,3.75rem)] font-semibold leading-[1.08] tracking-tight text-[#1F2421]">
            Find your new best friend
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#586059]">
            Browse adoptable pets with clear last-confirmed dates, connect directly with local rescues, and prepare calmly for bringing a companion home.
          </p>

          <form
            onSubmit={handleSubmit}
            className="mt-8 rounded-xl border border-[#E5E0D7] bg-white p-3"
            aria-label="Search adoptable pets"
          >
            <div className="grid gap-3 sm:grid-cols-[1fr_140px_auto]">
              <div>
                <label htmlFor="hero-search-query" className="sr-only">
                  City, postal code, or breed
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#586059]"
                    aria-hidden="true"
                  />
                  <input
                    id="hero-search-query"
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="City, ZIP, or breed"
                    className="h-11 w-full rounded-lg border border-[#E5E0D7] bg-[#FAF8F4] pl-9 pr-3 text-sm text-[#1F2421] placeholder:text-[#6E766F] focus:border-[#1E4D3B] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="hero-search-species" className="sr-only">
                  Species
                </label>
                <select
                  id="hero-search-species"
                  value={species}
                  onChange={(e) => setSpecies(e.target.value)}
                  className="h-11 w-full rounded-lg border border-[#E5E0D7] bg-[#FAF8F4] px-3 text-sm text-[#1F2421] focus:border-[#1E4D3B] focus:bg-white focus:outline-none"
                >
                  <option value="all">All pets</option>
                  <option value="dog">Dogs</option>
                  <option value="cat">Cats</option>
                  <option value="rabbit">Rabbits</option>
                  <option value="small_animal">Small animals</option>
                </select>
              </div>

              <button
                type="submit"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#1E4D3B] px-5 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#173D2E]"
              >
                Search pets
              </button>
            </div>
          </form>

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <button
              type="button"
              onClick={() => onNavigate('match')}
              className="font-medium text-[#1E4D3B] underline-offset-4 hover:underline"
            >
              Try preference matcher
            </button>
            <button
              type="button"
              onClick={() => onNavigate('guides')}
              className="font-medium text-[#586059] underline-offset-4 hover:text-[#1E4D3B] hover:underline"
            >
              Adoption readiness checklist
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="h-full overflow-hidden rounded-2xl border border-[#E5E0D7] bg-[#EFECE5]">
            <img
              src={HERO_IMAGE}
              alt="Adopter sitting happily beside a calm golden-tan rescue dog in a sunlit home"
              className="h-72 w-full object-cover sm:h-96 lg:h-full"
              referrerPolicy="no-referrer"
            />
          </div>
        </div>
      </section>

      {/* Featured pets */}
      <section className="border-t border-[#E5E0D7] py-14">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#1F2421]">
              Featured companions
            </h2>
            <p className="mt-1.5 text-sm text-[#586059]">
              Every profile shows when the shelter last confirmed the listing.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSearchDirectory('', 'all')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E4D3B] whitespace-nowrap shrink-0 hover:underline underline-offset-4"
          >
            View all pets
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-8 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
          {featuredPets.map((pet) => {
            const shelter = shelterById.get(pet.shelterId);
            const isSaved = savedPetIds.has(pet.id);
            return (
              <article
                key={pet.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#E5E0D7] bg-white transition-transform duration-150 hover:-translate-y-0.5"
              >
                <button
                  type="button"
                  onClick={() => onSelectPet(pet)}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-[#EFECE5] text-left"
                >
                  <PetPhotoFrame pet={pet} className="h-full w-full transition-transform duration-200 group-hover:scale-[1.02]" />
                </button>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <button
                        type="button"
                        onClick={() => onSelectPet(pet)}
                        className="font-display text-xl font-semibold text-[#1F2421] hover:text-[#1E4D3B]"
                      >
                        {pet.name}
                      </button>
                      <p className="mt-0.5 text-sm text-[#586059]">{pet.breed}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleSave(pet)}
                      aria-label={isSaved ? `Remove ${pet.name} from saved pets` : `Save ${pet.name}`}
                      aria-pressed={isSaved}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                        isSaved
                          ? 'border-[#1E4D3B] bg-[#EBF2EE] text-[#1E4D3B]'
                          : 'border-[#E5E0D7] text-[#586059] hover:border-[#1E4D3B] hover:text-[#1E4D3B]'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
                    </button>
                  </div>

                  <p className="mt-3 text-xs text-[#586059]">
                    <span className="capitalize">{pet.ageGroup}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="capitalize">{pet.size.replace('_', ' ')}</span>
                    <span aria-hidden="true"> · </span>
                    <span>
                      {pet.city}, {pet.state}
                    </span>
                    {pet.isSampleData && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="text-[#8C5A1E]">Sample data</span>
                      </>
                    )}
                  </p>

                  <div className="mt-auto pt-4">
                    <div className="border-t border-[#F0ECE4] pt-3.5 flex flex-col gap-1.5">
                      <FreshnessLabel pet={pet} config={freshnessConfig} />
                      {shelter && (
                        <div className="flex flex-col gap-0.5 text-xs text-[#586059]">
                          <span className="truncate font-medium text-[#3F4640]">{shelter.name}</span>
                          <VerificationLabel status={shelter.verificationStatus} />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Recently updated & Participating shelters */}
      <section className="grid gap-12 border-t border-[#E5E0D7] py-14 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
            Recently confirmed
          </h2>
          <p className="mt-1.5 text-sm text-[#586059]">
            Listings checked by shelters within the last few days.
          </p>
          <ul className="mt-6 divide-y divide-[#E5E0D7] border-t border-b border-[#E5E0D7]">
            {recentlyUpdated.map((pet) => (
              <li key={pet.id} className="flex items-center justify-between gap-4 py-4">
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectPet(pet)}
                    className="font-display text-lg font-medium text-[#1F2421] hover:text-[#1E4D3B]"
                  >
                    {pet.name}
                  </button>
                  <p className="text-xs text-[#586059]">
                    {pet.breed}
                    <span aria-hidden="true"> · </span>
                    {pet.city}, {pet.state}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <FreshnessLabel pet={pet} config={freshnessConfig} />
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
                Participating shelters
              </h2>
              <p className="mt-1.5 text-sm text-[#586059]">
                Verification status is always shown clearly before you reach out.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('shelters')}
              className="text-sm font-medium text-[#1E4D3B] whitespace-nowrap shrink-0 hover:underline underline-offset-4"
            >
              All shelters
            </button>
          </div>
          <ul className="mt-6 divide-y divide-[#E5E0D7] border-t border-b border-[#E5E0D7]">
            {shelters.slice(0, 3).map((shelter) => (
              <li key={shelter.id} className="flex items-start justify-between gap-4 py-4">
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectShelter(shelter.id)}
                    className="font-display text-lg font-medium text-[#1F2421] hover:text-[#1E4D3B]"
                  >
                    {shelter.name}
                  </button>
                  <p className="text-xs text-[#586059]">
                    {shelter.city}, {shelter.state}
                    {shelter.isSampleData && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>Sample org</span>
                      </>
                    )}
                  </p>
                </div>
                <VerificationLabel status={shelter.verificationStatus} className="shrink-0 pt-1" />
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Care Resources */}
      <section className="grid items-stretch gap-8 border-t border-[#E5E0D7] py-14 lg:grid-cols-12">
        <div className="overflow-hidden rounded-2xl border border-[#E5E0D7] bg-[#EFECE5] lg:col-span-5">
          <img
            src={CARE_IMAGE}
            alt="Folded sage blanket, ceramic water bowl, rope toy, leather leash, and notebook prepared for a newly adopted pet"
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-64 w-full object-cover lg:h-full"
          />
        </div>
        <div className="flex flex-col justify-center lg:col-span-7">
          <h2 className="font-display text-3xl font-semibold text-[#1F2421]">
            Practical care guidance
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#586059]">
            Reviewed articles covering decompression, routines, food transitions, and preparing your home. Educational information only — not a substitute for advice from a licensed veterinarian.
          </p>

          <ul className="mt-6 divide-y divide-[#E5E0D7] border-t border-[#E5E0D7]">
            {guides.slice(0, 3).map((guide) => (
              <li key={guide.id} className="py-3.5">
                <button
                  type="button"
                  onClick={() => onSelectGuide(guide.id)}
                  className="text-left font-medium text-[#1F2421] hover:text-[#1E4D3B] hover:underline underline-offset-4"
                >
                  {guide.title}
                </button>
                <p className="mt-0.5 text-xs text-[#586059]">
                  {CATEGORY_LABELS[guide.category] ?? guide.category}
                  <span aria-hidden="true"> · </span>
                  Reviewed {formatShortDate(guide.lastReviewedAt)}
                  <span aria-hidden="true"> · </span>
                  {guide.authorOrOrg}
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-6">
            <button
              type="button"
              onClick={() => onNavigate('guides')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#1E4D3B] px-5 py-2.5 text-sm font-medium text-[#1E4D3B] transition-colors hover:bg-[#EBF2EE]"
            >
              Browse care guides
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
