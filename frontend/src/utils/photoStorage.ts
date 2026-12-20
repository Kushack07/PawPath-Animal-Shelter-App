import type { PetPhoto } from '../types';

export const ALLOWED_PHOTO_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const MAX_PHOTOS_PER_PET = 6;

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export interface PhotoValidationResult {
  valid: boolean;
  error?: string;
}

export function validatePhotoFile(file: { type: string; size: number }, existingCount = 0): PhotoValidationResult {
  if (existingCount >= MAX_PHOTOS_PER_PET) {
    return { valid: false, error: `Maximum of ${MAX_PHOTOS_PER_PET} photos per pet listing.` };
  }
  if (!ALLOWED_PHOTO_MIMES.includes(file.type as (typeof ALLOWED_PHOTO_MIMES)[number])) {
    return { valid: false, error: 'Only JPEG, PNG, and WebP images are supported.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'Selected image file is empty.' };
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return { valid: false, error: 'Each image must be 2 MB or smaller.' };
  }
  return { valid: true };
}

export function sanitizeStorageSegment(value: string, fallback = 'item'): string {
  const cleaned = value.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || fallback;
}

export function buildPetPhotoStoragePath(
  shelterId: string,
  petId: string,
  mimeType: string,
  uniqueId: string
): string {
  const ext = EXT_BY_MIME[mimeType] ?? 'jpg';
  const safeShelter = sanitizeStorageSegment(shelterId, 'shelter');
  const safePet = sanitizeStorageSegment(petId, 'draft');
  const safeId = sanitizeStorageSegment(uniqueId, String(Date.now()));
  return `pets/${safeShelter}/${safePet}/${safeId}.${ext}`;
}

export function appendPhotoPreservingExisting(existing: PetPhoto[], nextPhoto: PetPhoto): PetPhoto[] {
  const normalizedExisting = existing.length > 0 ? existing : [];
  const combined = [
    ...normalizedExisting,
    { ...nextPhoto, isPrimary: normalizedExisting.length === 0 },
  ];
  return combined.slice(0, MAX_PHOTOS_PER_PET);
}

export function removePhotoAtIndex(existing: PetPhoto[], index: number): {
  nextPhotos: PetPhoto[];
  removed?: PetPhoto;
} {
  if (index < 0 || index >= existing.length) {
    return { nextPhotos: existing };
  }
  const removed = existing[index];
  const filtered = existing.filter((_, i) => i !== index);
  const hasPrimary = filtered.some((p) => p.isPrimary);
  const nextPhotos =
    !hasPrimary && filtered.length > 0
      ? filtered.map((p, i) => ({ ...p, isPrimary: i === 0 }))
      : filtered;
  return { nextPhotos, removed };
}

export function setPrimaryPhotoAtIndex(existing: PetPhoto[], index: number): PetPhoto[] {
  if (index < 0 || index >= existing.length) return existing;
  return existing.map((p, i) => ({ ...p, isPrimary: i === index }));
}
