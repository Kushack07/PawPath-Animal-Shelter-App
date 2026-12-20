import { Globe, Mail, MapPin, Phone } from 'lucide-react';
import type { FreshnessConfig, PetListing, Shelter } from '../types';
import { evaluateListingReliability } from '../utils/freshness';
import { isSafeHttpOrRelativeUrl } from '../utils/security';
import { FreshnessLabel, PetPhotoFrame, VerificationLabel } from './SharedUi';

interface SheltersViewProps {
  shelters: Shelter[];
  pets: PetListing[];
  freshnessConfig: FreshnessConfig;
  selectedShelterId?: string | null;
  onSelectShelter: (shelterId: string | null) => void;
  onSelectPet: (pet: PetListing) => void;
}

export function SheltersView({
  shelters,
  pets,
  freshnessConfig,
  selectedShelterId = null,
  onSelectShelter,
  onSelectPet,
}: SheltersViewProps) {
  const selected = selectedShelterId
    ? shelters.find((s) => s.id === selectedShelterId)
    : null;

  if (selected) {
    const shelterPets = pets.filter((p) => {
      if (p.shelterId !== selected.id || p.publicationState !== 'published') return false;
      const rel = evaluateListingReliability(p, freshnessConfig);
      return rel.state !== 'expired_archived';
    });

    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <button
          type="button"
          onClick={() => onSelectShelter(null)}
          className="text-sm font-medium text-[#586059] hover:text-[#1E4D3B]"
        >
          ← All participating shelters
        </button>

        <div className="mt-5 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[#E5E0D7] bg-white p-6">
              <VerificationLabel status={selected.verificationStatus} />
              <h1 className="mt-2 font-display text-3xl font-semibold text-[#1F2421]">
                {selected.name}
              </h1>
              <p className="mt-1 text-sm text-[#586059]">
                {selected.city}, {selected.state} <span className="tabular-nums">{selected.postalCode}</span>
                {selected.isSampleData && ' · Sample organization'}
              </p>

              {selected.mission && (
                <p className="mt-4 text-sm leading-relaxed text-[#3F4640]">{selected.mission}</p>
              )}

              <div className="mt-5 space-y-2 border-t border-[#E5E0D7] pt-4 text-sm text-[#3F4640]">
                <p className="flex items-center gap-2">
                  <Mail className="h-4 w-4 shrink-0 text-[#586059]" aria-hidden="true" />
                  <span>{selected.contactEmail}</span>
                </p>
                {selected.contactPhone && (
                  <p className="flex items-center gap-2 tabular-nums">
                    <Phone className="h-4 w-4 shrink-0 text-[#586059]" aria-hidden="true" />
                    <span>{selected.contactPhone}</span>
                  </p>
                )}
                {selected.isAddressPublic && selected.publicAddress ? (
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#586059]" aria-hidden="true" />
                    <span>{selected.publicAddress}</span>
                  </p>
                ) : (
                  <p className="text-xs text-[#586059]">
                    Foster-based or private location — street address is shared only when approved by the shelter.
                  </p>
                )}
                {selected.website && isSafeHttpOrRelativeUrl(selected.website) && (
                  <p className="flex items-center gap-2">
                    <Globe className="h-4 w-4 shrink-0 text-[#586059]" aria-hidden="true" />
                    <a
                      href={selected.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1E4D3B] hover:underline"
                    >
                      Visit website
                    </a>
                  </p>
                )}
              </div>

              <dl className="mt-5 space-y-3 border-t border-[#E5E0D7] pt-4 text-sm">
                <div>
                  <dt className="text-xs font-medium text-[#1F2421]">Service area</dt>
                  <dd className="text-[#586059]">{selected.serviceArea || 'Not supplied by shelter'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[#1F2421]">Typical response time</dt>
                  <dd className="text-[#586059]">{selected.typicalResponseTime || 'Not supplied by shelter'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[#1F2421]">Adoption fees</dt>
                  <dd className="text-[#586059]">{selected.feeSummary || 'Not supplied by shelter'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[#1F2421]">Required documents</dt>
                  <dd className="text-[#586059]">{selected.requiredDocuments || 'Not supplied by shelter'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[#1F2421]">Adoption process</dt>
                  <dd className="whitespace-pre-line text-[#586059]">{selected.adoptionProcess || 'Not supplied by shelter'}</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="lg:col-span-7">
            <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
              Active listings from {selected.name}
            </h2>
            {shelterPets.length === 0 ? (
              <div className="mt-4 rounded-xl border border-[#E5E0D7] bg-white p-8 text-center text-sm text-[#586059]">
                No currently confirmed public listings from this organization.
              </div>
            ) : (
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {shelterPets.map((pet) => (
                  <article key={pet.id} className="overflow-hidden rounded-xl border border-[#E5E0D7] bg-white">
                    <button
                      type="button"
                      onClick={() => onSelectPet(pet)}
                      className="aspect-[4/3] w-full bg-[#EFECE5]"
                    >
                      <PetPhotoFrame pet={pet} className="h-full w-full" />
                    </button>
                    <div className="p-4">
                      <button
                        type="button"
                        onClick={() => onSelectPet(pet)}
                        className="font-display text-lg font-semibold text-[#1F2421] hover:text-[#1E4D3B]"
                      >
                        {pet.name}
                      </button>
                      <p className="text-xs text-[#586059]">{pet.breed}</p>
                      <div className="mt-3">
                        <FreshnessLabel pet={pet} config={freshnessConfig} />
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="max-w-2xl">
        <h1 className="font-display text-3xl font-semibold text-[#1F2421] sm:text-4xl">
          Participating shelters &amp; rescues
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#586059]">
          Organizations are only labeled “Platform verified” after an administrator reviews and approves their request. Residential addresses stay private unless marked as a public adoption location.
        </p>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-3">
        {shelters.map((shelter) => {
          const count = pets.filter((p) => {
            if (p.shelterId !== shelter.id || p.publicationState !== 'published') return false;
            return evaluateListingReliability(p, freshnessConfig).state !== 'expired_archived';
          }).length;

          return (
            <article key={shelter.id} className="flex flex-col rounded-xl border border-[#E5E0D7] bg-white p-6">
              <VerificationLabel status={shelter.verificationStatus} />
              <h2 className="mt-2 font-display text-2xl font-semibold text-[#1F2421]">
                <button
                  type="button"
                  onClick={() => onSelectShelter(shelter.id)}
                  className="text-left hover:text-[#1E4D3B]"
                >
                  {shelter.name}
                </button>
              </h2>
              <p className="mt-1 text-xs text-[#586059]">
                {shelter.city}, {shelter.state}
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">{count} active {count === 1 ? 'listing' : 'listings'}</span>
                {shelter.isSampleData && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-[#8C5A1E]">Sample org</span>
                  </>
                )}
              </p>
              <p className="mt-3 flex-1 text-sm leading-relaxed text-[#3F4640]">
                {shelter.mission || 'No mission summary supplied yet.'}
              </p>
              <div className="mt-5 border-t border-[#F0ECE4] pt-4 text-xs text-[#586059]">
                <p>Response time: {shelter.typicalResponseTime || 'Not supplied'}</p>
                <button
                  type="button"
                  onClick={() => onSelectShelter(shelter.id)}
                  className="mt-3 font-semibold text-[#1E4D3B] hover:underline underline-offset-4"
                >
                  View profile &amp; adoption steps →
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </main>
  );
}
