import type { AdoptionInquiry, PetListing, UserRole } from '../types';

export const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

export function detectImageMimeFromMagicBytes(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function canManageShelter(
  user: { role: UserRole; shelterId?: string } | null | undefined,
  targetShelterId: string
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return user.role === 'shelter_staff' && Boolean(user.shelterId) && user.shelterId === targetShelterId;
}

export function hasActiveDuplicateInquiry(
  inquiries: Pick<AdoptionInquiry, 'applicantUid' | 'petId' | 'status'>[],
  applicantUid: string,
  petId: string
): boolean {
  const activeStatuses = new Set(['submitted', 'under_review', 'follow_up_needed', 'approved']);
  return inquiries.some(
    (inq) =>
      inq.applicantUid === applicantUid &&
      inq.petId === petId &&
      activeStatuses.has(inq.status)
  );
}

export interface ListingQualityCheck {
  warnings: string[];
  likelyDuplicates: PetListing[];
}

export function checkListingBeforePublish(
  draft: Partial<PetListing>,
  existingShelterPets: PetListing[]
): ListingQualityCheck {
  const warnings: string[] = [];

  if (!draft.photos || draft.photos.length === 0) {
    warnings.push('No photos attached yet. Listings with clear photos receive more thoughtful inquiries.');
  }
  if (!draft.temperament || draft.temperament.trim().length < 20) {
    warnings.push('Add a fuller temperament description so adopters can gauge daily fit.');
  }
  if (draft.goodWithChildren === 'unknown' && draft.goodWithDogs === 'unknown' && draft.goodWithCats === 'unknown') {
    warnings.push('All compatibility fields are marked unknown. Update any known details.');
  }
  if (draft.availabilityStatus === 'available' && !draft.adoptionRequirements) {
    warnings.push('Adoption requirements are blank. Clearly noting requirements reduces delays.');
  }
  if (draft.ageGroup === 'baby' && typeof draft.ageMonths === 'number' && draft.ageMonths > 12) {
    warnings.push('Age group is "baby" while age in months is over 12. Double-check age consistency.');
  }
  if (draft.ageGroup === 'senior' && typeof draft.ageMonths === 'number' && draft.ageMonths < 60) {
    warnings.push('Age group is "senior" while age in months is under 60. Double-check age consistency.');
  }

  const normalizedName = (draft.name ?? '').trim().toLowerCase();
  const likelyDuplicates = normalizedName
    ? existingShelterPets.filter(
        (existing) =>
          existing.id !== draft.id &&
          existing.shelterId === draft.shelterId &&
          existing.publicationState !== 'archived' &&
          existing.name.trim().toLowerCase() === normalizedName &&
          existing.species === draft.species
      )
    : [];

  return { warnings, likelyDuplicates };
}

export function isSafeHttpOrRelativeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
