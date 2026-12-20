import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Flag,
  GitCompare,
  Heart,
  Mail,
  Phone,
  Globe,
  MapPin,
} from 'lucide-react';
import type { FreshnessConfig, PetListing, Shelter } from '../types';
import { evaluateListingReliability, formatShortDate } from '../utils/freshness';
import { isSafeHttpOrRelativeUrl } from '../utils/security';
import { FreshnessLabel, PetPhotoFrame, VerificationLabel } from './SharedUi';

interface PetDetailViewProps {
  pet: PetListing;
  shelter?: Shelter;
  freshnessConfig: FreshnessConfig;
  isSaved: boolean;
  isCompared: boolean;
  compareFull: boolean;
  hasActiveInquiry: boolean;
  onBack: () => void;
  onToggleSave: (pet: PetListing) => void;
  onToggleCompare: (pet: PetListing) => void;
  onOpenInquiry: (pet: PetListing) => void;
  onOpenReport: (pet: PetListing) => void;
  onSelectShelter: (shelterId: string) => void;
}

export function PetDetailView({
  pet,
  shelter,
  freshnessConfig,
  isSaved,
  isCompared,
  compareFull,
  hasActiveInquiry,
  onBack,
  onToggleSave,
  onToggleCompare,
  onOpenInquiry,
  onOpenReport,
  onSelectShelter,
}: PetDetailViewProps) {
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const reliability = evaluateListingReliability(pet, freshnessConfig);
  const activePhoto = pet.photos?.[selectedPhotoIdx] ?? pet.photos?.[0];

  const compatText = (val?: string) =>
    val === 'yes' ? 'Yes' : val === 'no' ? 'No' : 'Unknown — ask shelter';

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#586059] hover:text-[#1E4D3B]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to directory
      </button>

      {/* Freshness caution */}
      {reliability.caution && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-3 rounded-xl border border-[#DFC0B4] bg-[#F9EFEA] p-4 text-sm text-[#7A3528]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{reliability.label}</p>
            <p className="mt-0.5">{reliability.caution}</p>
          </div>
        </div>
      )}

      <div className="mt-6 grid items-start gap-10 lg:grid-cols-12">
        {/* Photos & Details */}
        <div className="space-y-8 lg:col-span-7">
          <div>
            <div className="overflow-hidden rounded-2xl border border-[#E5E0D7] bg-[#EFECE5] aspect-[4/3]">
              <PetPhotoFrame
                pet={{
                  ...pet,
                  photos: activePhoto ? [activePhoto] : [],
                }}
                priority
                className="h-full w-full"
              />
            </div>

            {pet.photos.length > 1 && (
              <div className="mt-3 flex gap-3 overflow-x-auto">
                {pet.photos.map((photo, idx) => (
                  <button
                    key={photo.url + idx}
                    type="button"
                    onClick={() => setSelectedPhotoIdx(idx)}
                    aria-label={`View photo ${idx + 1} of ${pet.name}`}
                    className={`h-16 w-20 shrink-0 overflow-hidden rounded-lg border-2 ${
                      idx === selectedPhotoIdx ? 'border-[#1E4D3B]' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={photo.url}
                      alt={photo.alt || `${pet.name} thumbnail ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          <section className="space-y-6 border-t border-[#E5E0D7] pt-7">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Temperament</h2>
              <p className="mt-2 leading-relaxed text-[#3F4640]">
                {pet.temperament || 'The shelter has not supplied a temperament description yet.'}
              </p>
            </div>

            <div>
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Care needs</h2>
              <p className="mt-2 leading-relaxed text-[#3F4640]">
                {pet.careNeeds || 'Ask the shelter directly about daily feeding, exercise, and care needs.'}
              </p>
            </div>

            <div>
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Compatibility</h2>
              <dl className="mt-3 grid gap-3 sm:grid-cols-3 border-t border-b border-[#E5E0D7] py-4 text-sm">
                <div>
                  <dt className="text-xs text-[#586059]">Children</dt>
                  <dd className="mt-0.5 font-medium text-[#1F2421]">{compatText(pet.goodWithChildren)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#586059]">Dogs</dt>
                  <dd className="mt-0.5 font-medium text-[#1F2421]">{compatText(pet.goodWithDogs)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#586059]">Cats</dt>
                  <dd className="mt-0.5 font-medium text-[#1F2421]">{compatText(pet.goodWithCats)}</dd>
                </div>
              </dl>
              {pet.compatibilityNotes && (
                <p className="mt-3 text-sm leading-relaxed text-[#586059]">{pet.compatibilityNotes}</p>
              )}
            </div>

            <div>
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Adoption requirements</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#3F4640]">
                {pet.adoptionRequirements || 'Not supplied by the shelter yet. Confirm requirements when inquiring.'}
              </p>
            </div>
          </section>
        </div>

        {/* Sticky summary & shelter info */}
        <aside className="space-y-6 lg:sticky lg:top-24 lg:col-span-5">
          <div className="rounded-2xl border border-[#E5E0D7] bg-white p-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#586059]">
              <FreshnessLabel pet={pet} config={freshnessConfig} />
              {pet.isSampleData && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#8C5A1E]">Sample data</span>
                </>
              )}
            </div>

            <h1 className="mt-3 font-display text-4xl font-semibold text-[#1F2421]">{pet.name}</h1>
            <p className="mt-1 text-base text-[#586059]">{pet.breed}</p>

            <dl className="mt-5 grid grid-cols-2 gap-y-3 gap-x-4 border-t border-b border-[#E5E0D7] py-4 text-sm">
              <div>
                <dt className="text-xs text-[#586059]">Species</dt>
                <dd className="font-medium capitalize text-[#1F2421]">{pet.species.replace('_', ' ')}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#586059]">Age</dt>
                <dd className="font-medium capitalize text-[#1F2421]">
                  {pet.ageGroup}
                  {typeof pet.ageMonths === 'number' ? ` (${pet.ageMonths} mo)` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#586059]">Size</dt>
                <dd className="font-medium capitalize text-[#1F2421]">{pet.size.replace('_', ' ')}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#586059]">Sex</dt>
                <dd className="font-medium capitalize text-[#1F2421]">{pet.sex}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#586059]">Location</dt>
                <dd className="font-medium text-[#1F2421]">
                  {pet.city}, {pet.state} <span className="tabular-nums">{pet.postalCode}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#586059]">Adoption fee</dt>
                <dd className="font-medium text-[#1F2421] tabular-nums">
                  {typeof pet.adoptionFee === 'number' ? `$${pet.adoptionFee}` : 'Not supplied'}
                </dd>
              </div>
            </dl>

            <div className="mt-5 space-y-3">
              <button
                type="button"
                onClick={() => onOpenInquiry(pet)}
                disabled={hasActiveInquiry || pet.availabilityStatus === 'adopted'}
                className="flex h-12 w-full items-center justify-center rounded-lg bg-[#1E4D3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#173D2E] disabled:cursor-not-allowed disabled:bg-[#8A9790]"
              >
                {pet.availabilityStatus === 'adopted'
                  ? 'Already adopted'
                  : hasActiveInquiry
                    ? 'Active inquiry already submitted'
                    : reliability.isReliablyAvailable
                      ? `Inquire about ${pet.name}`
                      : `Ask shelter to confirm ${pet.name}`}
              </button>
              <p className="text-xs leading-relaxed text-[#586059]">
                Submitting an inquiry expresses interest and does not guarantee or approve an adoption.
              </p>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onToggleSave(pet)}
                  className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border text-sm font-medium transition-colors ${
                    isSaved
                      ? 'border-[#1E4D3B] bg-[#EBF2EE] text-[#1E4D3B]'
                      : 'border-[#E5E0D7] text-[#1F2421] hover:bg-[#F2EFE9]'
                  }`}
                >
                  <Heart className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
                  {isSaved ? 'Saved' : 'Save pet'}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleCompare(pet)}
                  disabled={!isCompared && compareFull}
                  className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border text-sm font-medium transition-colors disabled:opacity-45 ${
                    isCompared
                      ? 'border-[#1E4D3B] bg-[#EBF2EE] text-[#1E4D3B]'
                      : 'border-[#E5E0D7] text-[#1F2421] hover:bg-[#F2EFE9]'
                  }`}
                >
                  <GitCompare className="h-4 w-4" aria-hidden="true" />
                  {isCompared ? 'Comparing' : 'Compare'}
                </button>
              </div>
            </div>

            <div className="mt-5 border-t border-[#E5E0D7] pt-4 text-xs text-[#586059] space-y-1">
              <p>
                <strong className="font-medium text-[#1F2421]">Listing provenance:</strong> Listed by {pet.shelterName}
              </p>
              <p className="tabular-nums">
                Created {formatShortDate(pet.createdAt)} · Last confirmed {formatShortDate(pet.lastConfirmedAt)}
              </p>
            </div>
          </div>

          {/* Shelter card */}
          {shelter && (
            <div className="rounded-2xl border border-[#E5E0D7] bg-white p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectShelter(shelter.id)}
                    className="font-display text-xl font-semibold text-[#1F2421] hover:text-[#1E4D3B]"
                  >
                    {shelter.name}
                  </button>
                  <p className="mt-0.5 text-xs text-[#586059]">
                    {shelter.city}, {shelter.state}
                  </p>
                </div>
                <VerificationLabel status={shelter.verificationStatus} />
              </div>

              <div className="mt-4 space-y-2 text-sm text-[#3F4640]">
                <p className="flex items-center gap-2">
                  <Mail className="h-4 w-4 shrink-0 text-[#586059]" aria-hidden="true" />
                  <span className="truncate">{shelter.contactEmail}</span>
                </p>
                {shelter.contactPhone && (
                  <p className="flex items-center gap-2 tabular-nums">
                    <Phone className="h-4 w-4 shrink-0 text-[#586059]" aria-hidden="true" />
                    <span>{shelter.contactPhone}</span>
                  </p>
                )}
                {shelter.isAddressPublic && shelter.publicAddress && (
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#586059]" aria-hidden="true" />
                    <span>{shelter.publicAddress}</span>
                  </p>
                )}
                {shelter.website && isSafeHttpOrRelativeUrl(shelter.website) && (
                  <p className="flex items-center gap-2">
                    <Globe className="h-4 w-4 shrink-0 text-[#586059]" aria-hidden="true" />
                    <a
                      href={shelter.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate text-[#1E4D3B] hover:underline"
                    >
                      Shelter website
                    </a>
                  </p>
                )}
              </div>

              <dl className="mt-4 space-y-2.5 border-t border-[#E5E0D7] pt-4 text-xs">
                <div>
                  <dt className="font-medium text-[#1F2421]">Typical response time</dt>
                  <dd className="text-[#586059]">{shelter.typicalResponseTime || 'Not supplied by shelter'}</dd>
                </div>
                <div>
                  <dt className="font-medium text-[#1F2421]">Required documents</dt>
                  <dd className="text-[#586059]">{shelter.requiredDocuments || 'Not supplied by shelter'}</dd>
                </div>
                <div>
                  <dt className="font-medium text-[#1F2421]">Adoption steps</dt>
                  <dd className="whitespace-pre-line text-[#586059]">{shelter.adoptionProcess || 'Not supplied by shelter'}</dd>
                </div>
              </dl>

              <button
                type="button"
                onClick={() => onOpenReport(pet)}
                className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-[#8A3E24] hover:underline underline-offset-4"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                Report inaccurate, suspicious, or outdated listing
              </button>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
