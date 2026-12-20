import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  GitCompare,
  Heart,
  Link2,
  List,
  MapPin,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import type { FreshnessConfig, IntegrationStatus, PetListing, Shelter } from '../types';
import { isPublicSafeShelterAddress } from '../utils/emailAlerts';
import { evaluateListingReliability, daysSince } from '../utils/freshness';
import {
  buildDirectoryUrl,
  DEFAULT_DIRECTORY_STATE,
  isValidSpeciesFilter,
  parseDirectoryState,
  sanitizePostalPrefix,
  SORT_OPTIONS,
  sortPets,
  type DirectoryAgeFilter,
  type DirectoryFilterState,
  type DirectorySexFilter,
  type DirectorySizeFilter,
  type DirectorySortOption,
  type DirectorySpeciesFilter,
  type DirectoryViewMode,
} from '../utils/directoryQuery';
import { FreshnessLabel, PetPhotoFrame, VerificationLabel } from './SharedUi';

interface DirectoryViewProps {
  pets: PetListing[];
  shelters: Shelter[];
  freshnessConfig: FreshnessConfig;
  integrationStatus: IntegrationStatus;
  initialQuery?: string;
  initialSpecies?: string;
  savedPetIds: Set<string>;
  comparePetIds: string[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onToggleSave: (pet: PetListing) => void;
  onToggleCompare: (pet: PetListing) => void;
  onOpenCompare: () => void;
  onSelectPet: (pet: PetListing) => void;
  onSaveSearch: (criteria: {
    label: string;
    species: string;
    size: string;
    ageGroup: string;
    postalCode: string;
    notifyEnabled: boolean;
  }) => Promise<void>;
  isSignedIn: boolean;
  onPromptSignIn: () => void;
}

const PAGE_SIZE = 6;

export function DirectoryView({
  pets,
  shelters,
  freshnessConfig,
  integrationStatus,
  initialQuery = '',
  initialSpecies = 'all',
  savedPetIds,
  comparePetIds,
  loading,
  error,
  onRetry,
  onToggleSave,
  onToggleCompare,
  onOpenCompare,
  onSelectPet,
  onSaveSearch,
  isSignedIn,
  onPromptSignIn,
}: DirectoryViewProps) {
  const getInitialDirectoryState = (): DirectoryFilterState => {
    const fallbackSpecies: DirectorySpeciesFilter = isValidSpeciesFilter(initialSpecies)
      ? initialSpecies
      : DEFAULT_DIRECTORY_STATE.species;

    if (typeof window === 'undefined') {
      return {
        ...DEFAULT_DIRECTORY_STATE,
        q: initialQuery,
        species: fallbackSpecies,
      };
    }

    const params = new URLSearchParams(window.location.search);
    const parsed = parseDirectoryState(window.location.search);
    return {
      ...parsed,
      q: params.has('q') ? parsed.q : initialQuery,
      species: params.has('species') ? parsed.species : fallbackSpecies,
    };
  };

  const [initialState] = useState<DirectoryFilterState>(getInitialDirectoryState);
  const [query, setQuery] = useState(initialState.q);
  const [species, setSpecies] = useState<DirectorySpeciesFilter>(initialState.species);
  const [ageGroup, setAgeGroup] = useState<DirectoryAgeFilter>(initialState.age);
  const [size, setSize] = useState<DirectorySizeFilter>(initialState.size);
  const [sex, setSex] = useState<DirectorySexFilter>(initialState.sex);
  const [postalPrefix, setPostalPrefix] = useState(initialState.zip);
  const [goodChildren, setGoodChildren] = useState(initialState.children);
  const [goodDogs, setGoodDogs] = useState(initialState.dogs);
  const [goodCats, setGoodCats] = useState(initialState.cats);
  const [specialCareOnly, setSpecialCareOnly] = useState(initialState.specialCare);
  const [experiencedOnly, setExperiencedOnly] = useState(initialState.experienced);
  const [recentlyUpdatedOnly, setRecentlyUpdatedOnly] = useState(initialState.recent);
  const [includeArchived, setIncludeArchived] = useState(initialState.archived);
  const [sort, setSort] = useState<DirectorySortOption>(initialState.sort);
  const [viewMode, setViewMode] = useState<DirectoryViewMode>(initialState.view);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const [page, setPage] = useState(initialState.page);
  const [savingSearch, setSavingSearch] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const copyTimerRef = useRef<number | null>(null);

  const shelterById = useMemo(() => new Map(shelters.map((s) => [s.id, s])), [shelters]);

  const applyDirectoryState = (next: DirectoryFilterState) => {
    setQuery(next.q);
    setSpecies(next.species);
    setAgeGroup(next.age);
    setSize(next.size);
    setSex(next.sex);
    setPostalPrefix(next.zip);
    setGoodChildren(next.children);
    setGoodDogs(next.dogs);
    setGoodCats(next.cats);
    setSpecialCareOnly(next.specialCare);
    setExperiencedOnly(next.experienced);
    setRecentlyUpdatedOnly(next.recent);
    setIncludeArchived(next.archived);
    setSort(next.sort);
    setViewMode(next.view);
    setPage(next.page);
  };

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      applyDirectoryState(parseDirectoryState(window.location.search));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const zip = postalPrefix.trim();

    return pets.filter((pet) => {
      if (pet.publicationState === 'draft' || pet.publicationState === 'flagged') return false;
      const rel = evaluateListingReliability(pet, freshnessConfig);
      if (!includeArchived && (pet.publicationState === 'archived' || rel.state === 'expired_archived')) {
        return false;
      }
      if (species !== 'all' && pet.species !== species) return false;
      if (ageGroup !== 'all' && pet.ageGroup !== ageGroup) return false;
      if (size !== 'all' && pet.size !== size) return false;
      if (sex !== 'all' && pet.sex !== sex) return false;
      if (goodChildren && pet.goodWithChildren !== 'yes') return false;
      if (goodDogs && pet.goodWithDogs !== 'yes') return false;
      if (goodCats && pet.goodWithCats !== 'yes') return false;
      if (specialCareOnly && !pet.specialCareNeeded) return false;
      if (experiencedOnly && !pet.experiencedAdopterPreferred) return false;
      if (recentlyUpdatedOnly && daysSince(pet.lastConfirmedAt) > 7) return false;
      if (zip && !pet.postalCode.startsWith(zip)) return false;

      if (q) {
        const hay = `${pet.name} ${pet.breed} ${pet.species} ${pet.city} ${pet.state} ${pet.postalCode} ${pet.shelterName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    pets,
    query,
    species,
    ageGroup,
    size,
    sex,
    postalPrefix,
    goodChildren,
    goodDogs,
    goodCats,
    specialCareOnly,
    experiencedOnly,
    recentlyUpdatedOnly,
    includeArchived,
    freshnessConfig,
  ]);

  const sorted = useMemo(() => sortPets(filtered, sort), [filtered, sort]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const directoryState: DirectoryFilterState = useMemo(
    () => ({
      q: query,
      species,
      age: ageGroup,
      size,
      sex,
      zip: postalPrefix,
      children: goodChildren,
      dogs: goodDogs,
      cats: goodCats,
      specialCare: specialCareOnly,
      experienced: experiencedOnly,
      recent: recentlyUpdatedOnly,
      archived: includeArchived,
      sort,
      view: viewMode,
      page: loading ? page : safePage,
    }),
    [
      query,
      species,
      ageGroup,
      size,
      sex,
      postalPrefix,
      goodChildren,
      goodDogs,
      goodCats,
      specialCareOnly,
      experiencedOnly,
      recentlyUpdatedOnly,
      includeArchived,
      sort,
      viewMode,
      loading,
      page,
      safePage,
    ]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextUrl = buildDirectoryUrl(window.location, directoryState);
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [directoryState]);

  const resetFilters = () => {
    applyDirectoryState({ ...DEFAULT_DIRECTORY_STATE });
  };

  const handleCopyLink = async () => {
    if (typeof window === 'undefined') return;
    const shareUrl = `${window.location.origin}${buildDirectoryUrl(window.location, directoryState)}`;
    let copied = false;

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied && typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      try {
        textarea.value = shareUrl;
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
    setCopyState(copied ? 'copied' : 'error');
    copyTimerRef.current = window.setTimeout(() => {
      setCopyState('idle');
      copyTimerRef.current = null;
    }, 3000);
  };

  const handleSaveCurrentSearch = async () => {
    if (!isSignedIn) {
      onPromptSignIn();
      return;
    }
    setSavingSearch(true);
    setSavedFeedback(null);
    const labelParts = [
      species === 'all' ? 'All pets' : `${species}s`,
      size !== 'all' ? size : '',
      ageGroup !== 'all' ? ageGroup : '',
      postalPrefix ? `ZIP ${postalPrefix}` : query ? `"${query}"` : '',
    ].filter(Boolean);

    try {
      await onSaveSearch({
        label: labelParts.join(' · ').slice(0, 90) || 'Custom search',
        species,
        size,
        ageGroup,
        postalCode: postalPrefix,
        notifyEnabled: true,
      });
      setSavedFeedback('Search saved. Note: email delivery requires configuring an email provider.');
    } catch {
      setSavedFeedback('Could not save this search. Please try again.');
    } finally {
      setSavingSearch(false);
    }
  };

  const filterForm = (
    <div className="space-y-5">
      <div>
        <label htmlFor="dir-species" className="block text-xs font-medium text-[#1F2421]">
          Species
        </label>
        <select
          id="dir-species"
          value={species}
          onChange={(e) => { setSpecies(e.target.value as DirectorySpeciesFilter); setPage(1); }}
          className="mt-1.5 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-3 text-sm"
        >
          <option value="all">All species</option>
          <option value="dog">Dogs</option>
          <option value="cat">Cats</option>
          <option value="rabbit">Rabbits</option>
          <option value="small_animal">Small animals</option>
          <option value="bird">Birds</option>
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="dir-age" className="block text-xs font-medium text-[#1F2421]">
            Age
          </label>
          <select
            id="dir-age"
            value={ageGroup}
            onChange={(e) => { setAgeGroup(e.target.value as DirectoryAgeFilter); setPage(1); }}
            className="mt-1.5 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-2.5 text-sm"
          >
            <option value="all">Any</option>
            <option value="baby">Baby</option>
            <option value="young">Young</option>
            <option value="adult">Adult</option>
            <option value="senior">Senior</option>
          </select>
        </div>

        <div>
          <label htmlFor="dir-size" className="block text-xs font-medium text-[#1F2421]">
            Size
          </label>
          <select
            id="dir-size"
            value={size}
            onChange={(e) => { setSize(e.target.value as DirectorySizeFilter); setPage(1); }}
            className="mt-1.5 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-2.5 text-sm"
          >
            <option value="all">Any</option>
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
            <option value="extra_large">Extra large</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="dir-sex" className="block text-xs font-medium text-[#1F2421]">
            Sex
          </label>
          <select
            id="dir-sex"
            value={sex}
            onChange={(e) => { setSex(e.target.value as DirectorySexFilter); setPage(1); }}
            className="mt-1.5 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-2.5 text-sm"
          >
            <option value="all">Any</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="unknown">Unknown</option>
          </select>
        </div>

        <div>
          <label htmlFor="dir-zip" className="block text-xs font-medium text-[#1F2421]">
            Postal prefix
          </label>
          <input
            id="dir-zip"
            type="text"
            inputMode="numeric"
            value={postalPrefix}
            onChange={(e) => { setPostalPrefix(sanitizePostalPrefix(e.target.value)); setPage(1); }}
            placeholder="e.g. 972"
            className="mt-1.5 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-3 text-sm tabular-nums"
          />
        </div>
      </div>

      <fieldset className="space-y-2.5 border-t border-[#E5E0D7] pt-4">
        <legend className="text-xs font-medium text-[#1F2421]">Good with</legend>
        <label className="flex items-center gap-2.5 text-sm text-[#3F4640]">
          <input type="checkbox" checked={goodChildren} onChange={(e) => { setGoodChildren(e.target.checked); setPage(1); }} className="h-4 w-4 accent-[#1E4D3B]" />
          Children
        </label>
        <label className="flex items-center gap-2.5 text-sm text-[#3F4640]">
          <input type="checkbox" checked={goodDogs} onChange={(e) => { setGoodDogs(e.target.checked); setPage(1); }} className="h-4 w-4 accent-[#1E4D3B]" />
          Dogs
        </label>
        <label className="flex items-center gap-2.5 text-sm text-[#3F4640]">
          <input type="checkbox" checked={goodCats} onChange={(e) => { setGoodCats(e.target.checked); setPage(1); }} className="h-4 w-4 accent-[#1E4D3B]" />
          Cats
        </label>
      </fieldset>

      <fieldset className="space-y-2.5 border-t border-[#E5E0D7] pt-4">
        <legend className="text-xs font-medium text-[#1F2421]">Care &amp; freshness</legend>
        <label className="flex items-center gap-2.5 text-sm text-[#3F4640]">
          <input type="checkbox" checked={recentlyUpdatedOnly} onChange={(e) => { setRecentlyUpdatedOnly(e.target.checked); setPage(1); }} className="h-4 w-4 accent-[#1E4D3B]" />
          Confirmed in last 7 days
        </label>
        <label className="flex items-center gap-2.5 text-sm text-[#3F4640]">
          <input type="checkbox" checked={specialCareOnly} onChange={(e) => { setSpecialCareOnly(e.target.checked); setPage(1); }} className="h-4 w-4 accent-[#1E4D3B]" />
          Needs special care
        </label>
        <label className="flex items-center gap-2.5 text-sm text-[#3F4640]">
          <input type="checkbox" checked={experiencedOnly} onChange={(e) => { setExperiencedOnly(e.target.checked); setPage(1); }} className="h-4 w-4 accent-[#1E4D3B]" />
          Experienced adopter preferred
        </label>
        <label className="flex items-center gap-2.5 text-sm text-[#3F4640]">
          <input type="checkbox" checked={includeArchived} onChange={(e) => { setIncludeArchived(e.target.checked); setPage(1); }} className="h-4 w-4 accent-[#1E4D3B]" />
          Include archived / unconfirmed
        </label>
      </fieldset>

      <div className="flex flex-col gap-2 pt-2">
        <button
          type="button"
          onClick={handleSaveCurrentSearch}
          disabled={savingSearch}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#1E4D3B] bg-white px-4 text-sm font-medium text-[#1E4D3B] transition-colors hover:bg-[#EBF2EE] disabled:opacity-60"
        >
          <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
          {savingSearch ? 'Saving…' : 'Save this search'}
        </button>
        <button
          type="button"
          onClick={resetFilters}
          className="h-9 text-sm text-[#586059] hover:text-[#1F2421] hover:underline underline-offset-4"
        >
          Clear all filters
        </button>
        {savedFeedback && (
          <p className="text-xs text-[#1E4D3B]" role="status">
            {savedFeedback}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-4 border-b border-[#E5E0D7] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1F2421] sm:text-4xl">
            Adoption directory
          </h1>
          <p className="mt-1.5 text-sm text-[#586059]">
            <span className="tabular-nums">{sorted.length}</span> {sorted.length === 1 ? 'listing' : 'listings'} shown · Archived listings older than{' '}
            <span className="tabular-nums">{freshnessConfig.archiveAfterDays}</span> days are hidden by default.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {comparePetIds.length > 0 && (
            <button
              type="button"
              onClick={onOpenCompare}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E4D3B] px-4 text-sm font-medium text-white whitespace-nowrap shrink-0 hover:bg-[#173D2E]"
            >
              <GitCompare className="h-4 w-4" aria-hidden="true" />
              Compare ({comparePetIds.length})
            </button>
          )}

          <div className="inline-flex rounded-lg border border-[#E5E0D7] bg-[#F2EFE9] p-1" role="tablist" aria-label="Results view">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                viewMode === 'list' ? 'bg-white text-[#1F2421] shadow-sm' : 'text-[#586059] hover:text-[#1F2421]'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              List view
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'map'}
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                viewMode === 'map' ? 'bg-white text-[#1F2421] shadow-sm' : 'text-[#586059] hover:text-[#1F2421]'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              Map view
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            aria-live="polite"
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              copyState === 'copied'
                ? 'border-[#1E4D3B] bg-[#EBF2EE] text-[#1E4D3B]'
                : copyState === 'error'
                  ? 'border-[#8A3E24] bg-[#F9EFEA] text-[#8A3E24]'
                  : 'border-[#E5E0D7] bg-white text-[#1F2421] hover:border-[#1E4D3B] hover:text-[#1E4D3B]'
            }`}
          >
            {copyState === 'copied' ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Link copied
              </>
            ) : copyState === 'error' ? (
              <>
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                Copy failed
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                Copy link
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowFiltersMobile((p) => !p)}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E5E0D7] bg-white px-3.5 text-sm font-medium text-[#1F2421] lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filters
          </button>
        </div>
      </div>

      {copyState === 'error' && (
        <p className="mt-3 text-xs text-[#8A3E24]" role="status">
          Could not copy link automatically. Copy the URL directly from your browser address bar.
        </p>
      )}

      {/* Search and sort bar */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex-1 max-w-xl">
          <label htmlFor="directory-search" className="sr-only">
            Search by name, breed, city, postal code, or shelter
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#586059]" aria-hidden="true" />
            <input
              id="directory-search"
              type="text"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }}
              placeholder="Search by name, breed, city, postal code, or shelter…"
              className="h-11 w-full rounded-lg border border-[#E5E0D7] bg-white pl-10 pr-4 text-sm text-[#1F2421] placeholder:text-[#6E766F]"
            />
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:shrink-0">
          <label htmlFor="directory-sort" className="text-xs font-medium text-[#586059] whitespace-nowrap">
            Sort by
          </label>
          <select
            id="directory-sort"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as DirectorySortOption);
              setPage(1);
            }}
            className="h-11 rounded-lg border border-[#E5E0D7] bg-white px-3 pr-8 text-sm text-[#1F2421]"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <aside className={`${showFiltersMobile ? 'block' : 'hidden'} lg:col-span-3 lg:block`}>
          <div className="rounded-xl border border-[#E5E0D7] bg-white p-5">
            <h2 className="mb-4 text-sm font-semibold text-[#1F2421]">Filter listings</h2>
            {filterForm}
          </div>
        </aside>

        <section className="lg:col-span-9">
          {viewMode === 'map' && (
            <DirectoryMapPanel
              shelters={shelters}
              pets={sorted}
              mapsConfigured={integrationStatus.mapsConfigured || Boolean(import.meta.env.VITE_MAPS_API_KEY)}
              onReturnToList={() => setViewMode('list')}
              onFilterPostal={(zip) => {
                setPostalPrefix(zip);
                setPage(1);
                setViewMode('list');
              }}
            />
          )}

          {loading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading pet listings">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="overflow-hidden rounded-xl border border-[#E5E0D7] bg-white">
                  <div className="aspect-[4/3] animate-pulse bg-[#EFECE5]" />
                  <div className="space-y-2.5 p-4">
                    <div className="h-5 w-1/2 animate-pulse rounded bg-[#EFECE5]" />
                    <div className="h-3.5 w-3/4 animate-pulse rounded bg-[#EFECE5]" />
                    <div className="h-3.5 w-2/3 animate-pulse rounded bg-[#EFECE5]" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-[#E5E0D7] bg-white p-10 text-center">
              <h2 className="font-display text-xl font-semibold text-[#1F2421]">Could not load listings</h2>
              <p className="mt-2 text-sm text-[#586059]">{error}</p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-5 rounded-lg bg-[#1E4D3B] px-4 py-2 text-sm font-medium text-white hover:bg-[#173D2E]"
              >
                Retry
              </button>
            </div>
          ) : sorted.length === 0 ? (
            <div className="rounded-xl border border-[#E5E0D7] bg-white p-10 text-center">
              <h2 className="font-display text-xl font-semibold text-[#1F2421]">No pets match those filters</h2>
              <p className="mt-2 text-sm text-[#586059]">
                Try broadening your postal code, age, or compatibility filters—or include archived listings to check older entries.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 rounded-lg bg-[#1E4D3B] px-4 py-2 text-sm font-medium text-white hover:bg-[#173D2E]"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {pageItems.map((pet) => {
                  const shelter = shelterById.get(pet.shelterId);
                  const isSaved = savedPetIds.has(pet.id);
                  const isCompared = comparePetIds.includes(pet.id);
                  const rel = evaluateListingReliability(pet, freshnessConfig);

                  return (
                    <article
                      key={pet.id}
                      className="flex flex-col overflow-hidden rounded-xl border border-[#E5E0D7] bg-white transition-transform duration-150 hover:-translate-y-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectPet(pet)}
                        className="aspect-[4/3] w-full overflow-hidden bg-[#EFECE5] text-left"
                      >
                        <PetPhotoFrame pet={pet} className="h-full w-full" />
                      </button>

                      <div className="flex flex-1 flex-col p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() => onSelectPet(pet)}
                              className="font-display text-xl font-semibold text-[#1F2421] hover:text-[#1E4D3B]"
                            >
                              {pet.name}
                            </button>
                            <p className="text-xs text-[#586059]">{pet.breed}</p>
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

                        <p className="mt-2.5 text-xs text-[#586059]">
                          <span className="capitalize">{pet.ageGroup}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="capitalize">{pet.size.replace('_', ' ')}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="capitalize">{pet.sex}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{pet.city}, {pet.state}</span>
                        </p>

                        {(pet.specialCareNeeded || pet.experiencedAdopterPreferred || pet.isSampleData) && (
                          <p className="mt-1.5 text-xs text-[#586059]">
                            {pet.specialCareNeeded && <span>Special care</span>}
                            {pet.specialCareNeeded && pet.experiencedAdopterPreferred && <span aria-hidden="true"> · </span>}
                            {pet.experiencedAdopterPreferred && <span>Experienced adopter</span>}
                            {(pet.specialCareNeeded || pet.experiencedAdopterPreferred) && pet.isSampleData && <span aria-hidden="true"> · </span>}
                            {pet.isSampleData && <span className="text-[#8C5A1E]">Sample data</span>}
                          </p>
                        )}

                        {rel.caution && (
                          <p className="mt-2.5 rounded-md bg-[#F9EFEA] px-2.5 py-1.5 text-xs text-[#8A3E24]">
                            {rel.caution}
                          </p>
                        )}

                        <div className="mt-auto pt-4">
                          <div className="space-y-2 border-t border-[#F0ECE4] pt-3">
                            <FreshnessLabel pet={pet} config={freshnessConfig} />
                            {shelter && (
                              <div className="flex flex-col gap-0.5 text-xs text-[#586059]">
                                <span className="truncate font-medium text-[#3F4640]">{shelter.name}</span>
                                <VerificationLabel status={shelter.verificationStatus} />
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => onSelectPet(pet)}
                                className="text-xs font-semibold text-[#1E4D3B] hover:underline underline-offset-4"
                              >
                                View profile
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleCompare(pet)}
                                disabled={!isCompared && comparePetIds.length >= 3}
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#586059] hover:text-[#1E4D3B] disabled:opacity-45"
                              >
                                {isCompared ? <Check className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" /> : <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />}
                                {isCompared ? 'Selected' : 'Compare'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <nav
                  aria-label="Pagination"
                  className="mt-8 flex items-center justify-between border-t border-[#E5E0D7] pt-5 text-sm"
                >
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                    className="rounded-lg border border-[#E5E0D7] bg-white px-4 py-2 font-medium text-[#1F2421] disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="text-[#586059] tabular-nums">
                    Page {safePage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage === totalPages}
                    className="rounded-lg border border-[#E5E0D7] bg-white px-4 py-2 font-medium text-[#1F2421] disabled:opacity-40"
                  >
                    Next
                  </button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}

interface DirectoryMapPanelProps {
  shelters: Shelter[];
  pets: PetListing[];
  mapsConfigured: boolean;
  onReturnToList: () => void;
  onFilterPostal: (zip: string) => void;
}

function DirectoryMapPanel({
  shelters,
  pets,
  mapsConfigured,
  onReturnToList,
  onFilterPostal,
}: DirectoryMapPanelProps) {
  const apiKey = (import.meta.env.VITE_MAPS_API_KEY as string | undefined)?.trim() || '';
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const [mapState, setMapState] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    apiKey ? 'loading' : 'idle'
  );
  const [mapError, setMapError] = useState<string | null>(null);

  const shelterSummaries = useMemo(() => {
    const counts = new Map<string, number>();
    for (const pet of pets) counts.set(pet.shelterId, (counts.get(pet.shelterId) ?? 0) + 1);
    return shelters
      .map((s) => ({
        shelter: s,
        count: counts.get(s.id) ?? 0,
        safeLocation: isPublicSafeShelterAddress(s),
      }))
      .filter((entry) => entry.count > 0);
  }, [shelters, pets]);

  useEffect(() => {
    if (!apiKey || !mapElRef.current) {
      setMapState('idle');
      return;
    }

    let cancelled = false;
    const win = window as unknown as {
      google?: {
        maps?: {
          Map: new (el: HTMLElement, opts: Record<string, unknown>) => unknown;
          Geocoder: new () => {
            geocode: (
              req: { address: string },
              cb: (results: Array<{ geometry: { location: unknown } }> | null, status: string) => void
            ) => void;
          };
          Marker: new (opts: Record<string, unknown>) => unknown;
        };
      };
      gm_authFailure?: () => void;
    };

    const failGracefully = (msg: string) => {
      if (cancelled) return;
      setMapError(msg);
      setMapState('error');
    };

    win.gm_authFailure = () => {
      failGracefully(
        'Google Maps rejected VITE_MAPS_API_KEY (authentication or referrer restriction error). Showing the privacy-safe location list instead.'
      );
    };

    const mountMap = () => {
      if (cancelled || !mapElRef.current || !win.google?.maps) return;
      try {
        const map = new win.google.maps.Map(mapElRef.current, {
          center: { lat: 46.5, lng: -122.5 },
          zoom: 7,
          mapTypeControl: false,
          streetViewControl: false,
        });
        const geocoder = new win.google.maps.Geocoder();
        for (const item of shelterSummaries.slice(0, 12)) {
          geocoder.geocode({ address: item.safeLocation }, (results, status) => {
            if (!cancelled && status === 'OK' && results?.[0]?.geometry?.location && win.google?.maps) {
              new win.google.maps.Marker({
                map,
                position: results[0].geometry.location,
                title: `${item.shelter.name} (${item.count})`,
              });
            }
          });
        }
        setMapState('ready');
      } catch {
        failGracefully('Could not initialize the interactive map. Showing the location list below.');
      }
    };

    if (win.google?.maps) {
      mountMap();
      return () => {
        cancelled = true;
      };
    }

    const existing = document.querySelector('script[data-pawpath-maps="true"]') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', mountMap, { once: true });
      existing.addEventListener('error', () => failGracefully('Failed to load Google Maps script.'), { once: true });
      return () => {
        cancelled = true;
      };
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.defer = true;
    script.dataset.pawpathMaps = 'true';
    script.onload = mountMap;
    script.onerror = () =>
      failGracefully('Failed to load Google Maps. Check your network or API key configuration.');
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [apiKey, shelterSummaries]);

  return (
    <div className="mb-6 rounded-xl border border-[#E5E0D7] bg-[#F2EFE9] p-5 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#1F2421]">
            {apiKey && mapState === 'ready'
              ? 'Public shelter locations'
              : apiKey && mapState === 'error'
                ? 'Map unavailable — showing location list'
                : 'Location-based shelter list'}
          </h2>
          <p className="mt-1 text-xs text-[#586059]">
            {apiKey
              ? 'Only verified public adoption addresses or general city/postal areas are plotted. Your precise device location is never requested or shared.'
              : mapsConfigured
                ? 'Server reports a maps key, but VITE_MAPS_API_KEY is missing in the frontend build. Rebuild after setting VITE_MAPS_API_KEY.'
                : 'No VITE_MAPS_API_KEY is configured in this environment. Browse shelters by city/postal code below without sharing your precise location.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onReturnToList}
          className="rounded-lg border border-[#1E4D3B] bg-white px-4 py-2 text-xs font-medium text-[#1E4D3B] whitespace-nowrap shrink-0 hover:bg-[#EBF2EE]"
        >
          Return to list
        </button>
      </div>

      {mapError && (
        <p className="rounded-lg bg-[#F9EFEA] p-3 text-xs text-[#8A3E24]" role="alert">
          {mapError}
        </p>
      )}

      {apiKey && mapState !== 'error' && (
        <div
          ref={mapElRef}
          className="h-72 w-full rounded-lg border border-[#E5E0D7] bg-white"
          aria-label="Interactive map of public shelter locations"
        />
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shelterSummaries.map(({ shelter, count, safeLocation }) => (
          <div key={shelter.id} className="flex flex-col rounded-lg border border-[#E5E0D7] bg-white p-3.5 text-xs">
            <p className="font-semibold text-[#1F2421]">{shelter.name}</p>
            <p className="mt-0.5 text-[#586059]">{safeLocation}</p>
            {!shelter.isAddressPublic && (
              <p className="mt-0.5 text-[11px] text-[#6E766F]">City area only (foster/private address hidden)</p>
            )}
            <div className="mt-auto flex items-center justify-between pt-2.5">
              <span className="tabular-nums text-[#3F4640]">{count} {count === 1 ? 'listing' : 'listings'}</span>
              <button
                type="button"
                onClick={() => onFilterPostal(shelter.postalCode.slice(0, 3))}
                className="font-medium text-[#1E4D3B] hover:underline"
              >
                Filter area
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

