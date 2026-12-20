import type { AvailabilityStatus, FreshnessConfig, FreshnessState, PetListing } from '../types';

export const DEFAULT_FRESHNESS_CONFIG: FreshnessConfig = {
  staleAfterDays: 14,
  archiveAfterDays: 30,
};

export function daysSince(isoOrDate: string | Date, now: Date = new Date()): number {
  const parsed = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const diffMs = now.getTime() - parsed.getTime();
  if (Number.isNaN(diffMs)) return Number.POSITIVE_INFINITY;
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function getFreshnessState(
  lastConfirmedAt: string | Date,
  config: FreshnessConfig = DEFAULT_FRESHNESS_CONFIG,
  now: Date = new Date()
): FreshnessState {
  const age = daysSince(lastConfirmedAt, now);
  if (age >= config.archiveAfterDays) return 'expired_archived';
  if (age >= config.staleAfterDays) return 'needs_confirmation';
  return 'fresh';
}

export interface ReliabilitySummary {
  state: FreshnessState;
  daysSinceConfirmed: number;
  isReliablyAvailable: boolean;
  label: string;
  caution?: string;
}

export function evaluateListingReliability(
  pet: Pick<PetListing, 'availabilityStatus' | 'lastConfirmedAt' | 'publicationState'>,
  config: FreshnessConfig = DEFAULT_FRESHNESS_CONFIG,
  now: Date = new Date()
): ReliabilitySummary {
  const state = getFreshnessState(pet.lastConfirmedAt, config, now);
  const age = daysSince(pet.lastConfirmedAt, now);

  if (pet.publicationState === 'archived' || state === 'expired_archived') {
    return {
      state: 'expired_archived',
      daysSinceConfirmed: age,
      isReliablyAvailable: false,
      label: 'Unconfirmed — archived',
      caution: `This listing has not been confirmed in ${Number.isFinite(age) ? age : config.archiveAfterDays}+ days and is hidden from active results. Availability is unknown.`,
    };
  }

  if (pet.availabilityStatus === 'unknown') {
    return {
      state,
      daysSinceConfirmed: age,
      isReliablyAvailable: false,
      label: 'Status unknown',
      caution: 'The shelter has marked this pet’s availability as unknown. Contact the shelter before visiting.',
    };
  }

  if (state === 'needs_confirmation') {
    return {
      state: 'needs_confirmation',
      daysSinceConfirmed: age,
      isReliablyAvailable: false,
      label: 'Needs confirmation',
      caution: `Last confirmed ${age} days ago. Please verify current availability directly with the shelter.`,
    };
  }

  const statusLabels: Record<AvailabilityStatus, string> = {
    available: 'Confirmed available',
    pending: 'Adoption pending',
    on_hold: 'Temporarily on hold',
    adopted: 'Adopted',
    unknown: 'Status unknown',
  };

  return {
    state: 'fresh',
    daysSinceConfirmed: age,
    isReliablyAvailable: pet.availabilityStatus === 'available',
    label: statusLabels[pet.availabilityStatus],
  };
}

export function formatRelativeDays(isoDate: string, now: Date = new Date()): string {
  const age = daysSince(isoDate, now);
  if (!Number.isFinite(age)) return 'Date unavailable';
  if (age === 0) return 'Confirmed today';
  if (age === 1) return '1 day ago';
  return `${age} days ago`;
}

export function formatShortDate(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'Unknown date';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
