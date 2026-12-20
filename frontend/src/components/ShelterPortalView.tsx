import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type {
  AdoptionInquiry,
  FreshnessConfig,
  InquiryStatus,
  IntegrationStatus,
  InternalNote,
  PetListing,
  Shelter,
  ShelterMember,
  UserProfile,
} from '../types';
import {
  deletePetPhotoFromFirebaseStorage,
  uploadPetPhotoToFirebaseStorage,
} from '../firebase';
import { INQUIRY_STATUS_LABELS } from '../data/sampleData';
import { evaluateListingReliability, formatRelativeDays, formatShortDate } from '../utils/freshness';
import {
  appendPhotoPreservingExisting,
  buildPetPhotoStoragePath,
  removePhotoAtIndex,
  setPrimaryPhotoAtIndex,
  validatePhotoFile,
} from '../utils/photoStorage';
import { checkListingBeforePublish } from '../utils/security';
import { exportPetsToCsv, type CsvValidationReport } from '../utils/csv';
import { apiUrl } from '../utils/api';
import { FreshnessLabel, VerificationLabel } from './SharedUi';

interface ShelterPortalViewProps {
  user: UserProfile | null;
  shelters: Shelter[];
  pets: PetListing[];
  inquiries: AdoptionInquiry[];
  internalNotesByInquiry: Record<string, InternalNote[]>;
  members: ShelterMember[];
  freshnessConfig: FreshnessConfig;
  integrationStatus: IntegrationStatus;
  onPromptSignIn: () => void;
  onCreateShelter: (data: Partial<Shelter>) => Promise<void>;
  onUpdateShelter: (shelterId: string, patch: Partial<Shelter>) => Promise<void>;
  onRequestVerification: (shelterId: string) => Promise<void>;
  onSavePet: (pet: Partial<PetListing> & { shelterId: string; shelterName: string }) => Promise<void>;
  onConfirmPetCurrent: (pet: PetListing) => Promise<void>;
  onUpdateInquiryStatus: (inquiry: AdoptionInquiry, status: InquiryStatus, note?: string) => Promise<void>;
  onAddInternalNote: (inquiry: AdoptionInquiry, body: string) => Promise<void>;
  onInviteMember: (shelterId: string, email: string, memberRole: 'manager' | 'coordinator') => Promise<void>;
}

const EMPTY_PET = {
  name: '',
  species: 'dog' as PetListing['species'],
  breed: '',
  ageGroup: 'adult' as PetListing['ageGroup'],
  ageMonths: 24,
  size: 'medium' as PetListing['size'],
  sex: 'female' as PetListing['sex'],
  city: '',
  state: '',
  postalCode: '',
  energyLevel: 'moderate' as PetListing['energyLevel'],
  goodWithChildren: 'unknown' as PetListing['goodWithChildren'],
  goodWithDogs: 'unknown' as PetListing['goodWithDogs'],
  goodWithCats: 'unknown' as PetListing['goodWithCats'],
  specialCareNeeded: false,
  experiencedAdopterPreferred: false,
  temperament: '',
  careNeeds: '',
  compatibilityNotes: '',
  adoptionRequirements: '',
  adoptionFee: 150,
  publicationState: 'draft' as PetListing['publicationState'],
  availabilityStatus: 'available' as PetListing['availabilityStatus'],
  photos: [] as PetListing['photos'],
};

export function ShelterPortalView({
  user,
  shelters,
  pets,
  inquiries,
  internalNotesByInquiry,
  members,
  freshnessConfig,
  integrationStatus,
  onPromptSignIn,
  onCreateShelter,
  onUpdateShelter,
  onRequestVerification,
  onSavePet,
  onConfirmPetCurrent,
  onUpdateInquiryStatus,
  onAddInternalNote,
  onInviteMember,
}: ShelterPortalViewProps) {
  const [tab, setTab] = useState<'overview' | 'listings' | 'inquiries' | 'profile' | 'csv' | 'staff'>('overview');
  const [selectedShelterId, setSelectedShelterId] = useState<string>(
    user?.shelterId ?? (user?.role === 'admin' ? shelters[0]?.id ?? '' : '')
  );

  // New shelter registration form
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgCity, setNewOrgCity] = useState('');
  const [newOrgState, setNewOrgState] = useState('');
  const [newOrgZip, setNewOrgZip] = useState('');
  const [newOrgEmail, setNewOrgEmail] = useState('');
  const [orgMsg, setOrgMsg] = useState<string | null>(null);

  // Pet editor
  const [editingPet, setEditingPet] = useState<(typeof EMPTY_PET & { id?: string }) | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [savePetMsg, setSavePetMsg] = useState<string | null>(null);

  // Inquiry notes
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  // Staff invite
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'manager' | 'coordinator'>('coordinator');
  const [inviteMsg, setInviteMsg] = useState<string | null>(null);

  // CSV
  const [csvText, setCsvText] = useState(
    'name,species,breed,ageGroup,size,sex,city,state,postalCode,availabilityStatus\nMaple,dog,Labrador mix,adult,medium,female,Portland,OR,97209,available'
  );
  const [csvReport, setCsvReport] = useState<CsvValidationReport | null>(null);
  const [csvErr, setCsvErr] = useState<string | null>(null);

  if (!user) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#1F2421]">Shelter portal</h1>
        <p className="mt-3 text-sm text-[#586059]">
          Sign in to manage your shelter profile, keep pet listings freshly confirmed, upload photos, and review inquiries.
        </p>
        <button
          type="button"
          onClick={onPromptSignIn}
          className="mt-6 rounded-lg bg-[#1E4D3B] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#173D2E]"
        >
          Sign in to continue
        </button>
      </main>
    );
  }

  const manageableShelters =
    user.role === 'admin'
      ? shelters
      : shelters.filter((s) => s.id === user.shelterId || s.ownerUid === user.uid);

  const activeShelter =
    manageableShelters.find((s) => s.id === selectedShelterId) ?? manageableShelters[0] ?? null;

  if (!activeShelter) {
    const handleRegister = async (e: React.FormEvent) => {
      e.preventDefault();
      setOrgMsg(null);
      try {
        await onCreateShelter({
          name: newOrgName.trim(),
          city: newOrgCity.trim(),
          state: newOrgState.trim(),
          postalCode: newOrgZip.trim(),
          contactEmail: newOrgEmail.trim(),
        });
        setOrgMsg('Organization created with status "Not yet verified". You can now request admin verification.');
      } catch (err) {
        setOrgMsg(err instanceof Error ? err.message : 'Could not create organization.');
      }
    };

    return (
      <main className="mx-auto max-w-xl px-4 py-12">
        <h1 className="font-display text-3xl font-semibold text-[#1F2421]">
          Register a shelter or rescue
        </h1>
        <p className="mt-2 text-sm text-[#586059]">
          New organizations begin as “Not yet verified” until reviewed and approved by a platform administrator.
        </p>

        <form onSubmit={handleRegister} className="mt-6 space-y-4 rounded-xl border border-[#E5E0D7] bg-white p-6 text-sm">
          <div>
            <label htmlFor="org-name" className="block text-xs font-medium text-[#1F2421]">Organization name</label>
            <input id="org-name" required value={newOrgName} onChange={(e) => setNewOrgName(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="org-city" className="block text-xs font-medium text-[#1F2421]">City</label>
              <input id="org-city" required value={newOrgCity} onChange={(e) => setNewOrgCity(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
            </div>
            <div>
              <label htmlFor="org-state" className="block text-xs font-medium text-[#1F2421]">State</label>
              <input id="org-state" required value={newOrgState} onChange={(e) => setNewOrgState(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
            </div>
            <div>
              <label htmlFor="org-zip" className="block text-xs font-medium text-[#1F2421]">Postal code</label>
              <input id="org-zip" required value={newOrgZip} onChange={(e) => setNewOrgZip(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3 tabular-nums" />
            </div>
          </div>
          <div>
            <label htmlFor="org-email" className="block text-xs font-medium text-[#1F2421]">Public adoption email</label>
            <input id="org-email" type="email" required value={newOrgEmail} onChange={(e) => setNewOrgEmail(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
          </div>
          <button type="submit" className="h-10 rounded-lg bg-[#1E4D3B] px-5 text-sm font-medium text-white hover:bg-[#173D2E]">
            Create organization profile
          </button>
          {orgMsg && <p className="text-xs text-[#1E4D3B]" role="status">{orgMsg}</p>}
        </form>
      </main>
    );
  }

  const orgPets = pets.filter((p) => p.shelterId === activeShelter.id);
  const orgInquiries = inquiries.filter((i) => i.shelterId === activeShelter.id);
  const needsConfirmPets = orgPets.filter(
    (p) =>
      p.publicationState === 'published' &&
      evaluateListingReliability(p, freshnessConfig).state !== 'fresh'
  );
  const newInquiriesCount = orgInquiries.filter((i) => i.status === 'submitted').length;
  const totalViews = orgPets.reduce((sum, p) => sum + (p.viewCount ?? 0), 0);
  const totalSaves = orgPets.reduce((sum, p) => sum + (p.saveCount ?? 0), 0);

  const handlePhotoUpload = async (file: File) => {
    setUploadErr(null);
    setUploadStatus(null);
    const check = validatePhotoFile(file, editingPet?.photos.length ?? 0);
    if (!check.valid) {
      setUploadErr(check.error || 'Invalid photo.');
      return;
    }

    const useFirebaseStorage =
      integrationStatus.storageMode === 'firebase_storage' ||
      import.meta.env.VITE_ENABLE_FIREBASE_STORAGE === 'true';

    setUploadStatus(
      useFirebaseStorage
        ? 'Uploading to Firebase Storage…'
        : 'Validating and uploading to local development storage…'
    );

    try {
      const alt = `${editingPet?.name || 'Pet'} photograph`;
      if (useFirebaseStorage) {
        const storagePath = buildPetPhotoStoragePath(
          activeShelter.id,
          editingPet?.id || 'draft',
          file.type,
          `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        );
        const uploaded = await uploadPetPhotoToFirebaseStorage(storagePath, file, user.uid);
        setEditingPet((prev) =>
          prev
            ? {
                ...prev,
                photos: appendPhotoPreservingExisting(prev.photos, {
                  url: uploaded.url,
                  alt,
                  storagePath: uploaded.storagePath,
                  storageMode: 'firebase_storage',
                }),
              }
            : prev
        );
        setUploadStatus('Photo uploaded to Firebase Storage.');
        return;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const res = await fetch(apiUrl('/api/uploads/photo'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          dataBase64: dataUrl,
          alt,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || 'Upload failed.');
      }
      setEditingPet((prev) =>
        prev
          ? {
              ...prev,
              photos: appendPhotoPreservingExisting(prev.photos, {
                url: payload.url,
                alt: payload.alt,
                storageMode: 'local_dev',
              }),
            }
          : prev
      );
      setUploadStatus(
        payload.warning || 'Photo uploaded to local dev storage (./uploads/). Configure Firebase Storage for persistent production hosting.'
      );
    } catch (err) {
      setUploadStatus(null);
      setUploadErr(
        err instanceof Error
          ? `${err.message} Existing photos were preserved.`
          : 'Photo upload failed. Existing photos were preserved.'
      );
    }
  };

  const handleRemovePhoto = async (index: number) => {
    if (!editingPet) return;
    setUploadErr(null);
    const { nextPhotos, removed } = removePhotoAtIndex(editingPet.photos, index);
    if (removed?.storageMode === 'firebase_storage' && removed.storagePath) {
      try {
        await deletePetPhotoFromFirebaseStorage(removed.storagePath);
      } catch (err) {
        setUploadErr(
          err instanceof Error
            ? `Could not delete remote file (${err.message}). Removing link from draft only—save listing to persist.`
            : 'Could not delete remote file from storage.'
        );
      }
    }
    setEditingPet((prev) => (prev ? { ...prev, photos: nextPhotos } : prev));
  };

  const handleSetPrimaryPhoto = (index: number) => {
    setEditingPet((prev) =>
      prev ? { ...prev, photos: setPrimaryPhotoAtIndex(prev.photos, index) } : prev
    );
  };

  const handleValidateCsv = async () => {
    setCsvErr(null);
    setCsvReport(null);
    try {
      const res = await fetch(apiUrl('/api/csv/validate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csvText,
          shelterId: activeShelter.id,
          existingPets: orgPets.map((p) => ({ name: p.name, species: p.species, shelterId: p.shelterId })),
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Could not validate CSV.');
      setCsvReport(payload);
    } catch (err) {
      setCsvErr(err instanceof Error ? err.message : 'Validation failed.');
    }
  };

  const handleExportCsv = () => {
    const csv = exportPetsToCsv(orgPets);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeShelter.id}-listings.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const qualityCheck = editingPet
    ? checkListingBeforePublish(
        { ...editingPet, shelterId: activeShelter.id },
        orgPets
      )
    : null;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-4 border-b border-[#E5E0D7] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <VerificationLabel status={activeShelter.verificationStatus} />
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-[#1F2421]">
            {activeShelter.name}
          </h1>
          <p className="mt-1 text-sm text-[#586059]">
            Shelter portal · Isolated to your organization’s records
          </p>
        </div>

        {manageableShelters.length > 1 && (
          <div>
            <label htmlFor="portal-shelter-switch" className="block text-xs text-[#586059]">
              Active organization
            </label>
            <select
              id="portal-shelter-switch"
              value={activeShelter.id}
              onChange={(e) => setSelectedShelterId(e.target.value)}
              className="mt-1 h-10 rounded-lg border border-[#E5E0D7] bg-white px-3 text-sm"
            >
              {manageableShelters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-1 border-b border-[#E5E0D7]" role="tablist">
        {(
          [
            ['overview', 'Overview'],
            ['listings', `Listings (${orgPets.length})`],
            ['inquiries', `Inquiries (${orgInquiries.length})`],
            ['profile', 'Org Profile'],
            ['csv', 'CSV Tools'],
            ['staff', 'Staff'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
              tab === key
                ? 'border-[#1E4D3B] text-[#1E4D3B]'
                : 'border-transparent text-[#586059] hover:text-[#1F2421]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-8">
        {tab === 'overview' && (
          <div className="space-y-8">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#E5E0D7] bg-white p-5">
                <p className="text-xs text-[#586059]">Active published listings</p>
                <p className="mt-1 font-display text-3xl font-semibold tabular-nums text-[#1F2421]">
                  {orgPets.filter((p) => p.publicationState === 'published').length}
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E0D7] bg-white p-5">
                <p className="text-xs text-[#586059]">Need confirmation</p>
                <p className="mt-1 font-display text-3xl font-semibold tabular-nums text-[#9A4C2C]">
                  {needsConfirmPets.length}
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E0D7] bg-white p-5">
                <p className="text-xs text-[#586059]">New inquiries</p>
                <p className="mt-1 font-display text-3xl font-semibold tabular-nums text-[#1E4D3B]">
                  {newInquiriesCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E0D7] bg-white p-5">
                <p className="text-xs text-[#586059]">Views · Saves (activity only)</p>
                <p className="mt-1 font-display text-3xl font-semibold tabular-nums text-[#1F2421]">
                  {totalViews} <span className="text-lg text-[#586059]">· {totalSaves}</span>
                </p>
              </div>
            </div>

            {needsConfirmPets.length > 0 && (
              <section className="rounded-xl border border-[#DFC0B4] bg-[#F9EFEA] p-5">
                <h2 className="font-display text-lg font-semibold text-[#7A3528]">
                  Reconfirmation reminders
                </h2>
                <p className="mt-1 text-xs text-[#7A3528]">
                  Listings older than {freshnessConfig.staleAfterDays} days are flagged to adopters until reconfirmed.
                </p>
                <ul className="mt-4 divide-y divide-[#DFC0B4]/60">
                  {needsConfirmPets.map((pet) => (
                    <li key={pet.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                      <div>
                        <span className="font-semibold text-[#1F2421]">{pet.name}</span>
                        <span className="ml-2 text-xs text-[#7A3528] tabular-nums">
                          {formatRelativeDays(pet.lastConfirmedAt)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onConfirmPetCurrent(pet)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E4D3B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#173D2E]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Confirm listing is current
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        {tab === 'listings' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Manage listings</h2>
              <button
                type="button"
                onClick={() => {
                  setEditingPet({
                    ...EMPTY_PET,
                    city: activeShelter.city,
                    state: activeShelter.state,
                    postalCode: activeShelter.postalCode,
                  });
                  setSavePetMsg(null);
                  setUploadErr(null);
                  setUploadStatus(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E4D3B] px-4 py-2 text-sm font-medium text-white hover:bg-[#173D2E]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add listing
              </button>
            </div>

            {editingPet && (
              <div className="rounded-xl border border-[#E5E0D7] bg-white p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl font-semibold text-[#1F2421]">
                    {editingPet.id ? `Edit ${editingPet.name}` : 'New pet listing'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingPet(null)}
                    className="text-sm text-[#586059] hover:text-[#1F2421]"
                  >
                    Cancel
                  </button>
                </div>

                {qualityCheck && (qualityCheck.warnings.length > 0 || qualityCheck.likelyDuplicates.length > 0) && (
                  <div className="rounded-lg border border-[#DFC0B4] bg-[#F9EFEA] p-4 text-xs text-[#7A3528] space-y-1.5">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      Pre-publish review suggestions
                    </p>
                    {qualityCheck.likelyDuplicates.length > 0 && (
                      <p className="font-medium">
                        Likely duplicate found: {qualityCheck.likelyDuplicates.map((d) => d.name).join(', ')}
                      </p>
                    )}
                    <ul className="list-disc pl-4 space-y-0.5">
                      {qualityCheck.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-3 text-sm">
                  <div>
                    <label htmlFor="pe-name" className="block text-xs font-medium">Name</label>
                    <input id="pe-name" value={editingPet.name} onChange={(e) => setEditingPet({ ...editingPet, name: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
                  </div>
                  <div>
                    <label htmlFor="pe-species" className="block text-xs font-medium">Species</label>
                    <select id="pe-species" value={editingPet.species} onChange={(e) => setEditingPet({ ...editingPet, species: e.target.value as PetListing['species'] })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-2.5">
                      <option value="dog">Dog</option>
                      <option value="cat">Cat</option>
                      <option value="rabbit">Rabbit</option>
                      <option value="small_animal">Small animal</option>
                      <option value="bird">Bird</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pe-breed" className="block text-xs font-medium">Breed or mix</label>
                    <input id="pe-breed" value={editingPet.breed} onChange={(e) => setEditingPet({ ...editingPet, breed: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
                  </div>
                  <div>
                    <label htmlFor="pe-age" className="block text-xs font-medium">Age group</label>
                    <select id="pe-age" value={editingPet.ageGroup} onChange={(e) => setEditingPet({ ...editingPet, ageGroup: e.target.value as PetListing['ageGroup'] })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-2.5">
                      <option value="baby">Baby</option>
                      <option value="young">Young</option>
                      <option value="adult">Adult</option>
                      <option value="senior">Senior</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pe-size" className="block text-xs font-medium">Size</label>
                    <select id="pe-size" value={editingPet.size} onChange={(e) => setEditingPet({ ...editingPet, size: e.target.value as PetListing['size'] })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-2.5">
                      <option value="small">Small</option>
                      <option value="medium">Medium</option>
                      <option value="large">Large</option>
                      <option value="extra_large">Extra large</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pe-pub" className="block text-xs font-medium">Publication state</label>
                    <select id="pe-pub" value={editingPet.publicationState} onChange={(e) => setEditingPet({ ...editingPet, publicationState: e.target.value as PetListing['publicationState'] })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-2.5">
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pe-avail" className="block text-xs font-medium">Availability</label>
                    <select id="pe-avail" value={editingPet.availabilityStatus} onChange={(e) => setEditingPet({ ...editingPet, availabilityStatus: e.target.value as PetListing['availabilityStatus'] })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-2.5">
                      <option value="available">Available</option>
                      <option value="pending">Pending</option>
                      <option value="on_hold">On hold</option>
                      <option value="adopted">Adopted</option>
                      <option value="unknown">Unknown</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pe-city" className="block text-xs font-medium">City</label>
                    <input id="pe-city" value={editingPet.city} onChange={(e) => setEditingPet({ ...editingPet, city: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
                  </div>
                  <div>
                    <label htmlFor="pe-zip" className="block text-xs font-medium">Postal code</label>
                    <input id="pe-zip" value={editingPet.postalCode} onChange={(e) => setEditingPet({ ...editingPet, postalCode: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3 tabular-nums" />
                  </div>
                </div>

                <div>
                  <label htmlFor="pe-temp" className="block text-xs font-medium text-[#1F2421]">Temperament</label>
                  <textarea id="pe-temp" rows={3} value={editingPet.temperament} onChange={(e) => setEditingPet({ ...editingPet, temperament: e.target.value })} className="mt-1 w-full rounded-lg border border-[#E5E0D7] p-3 text-sm" />
                </div>

                <div className="rounded-lg border border-dashed border-[#C9C3B8] bg-[#FAF8F4] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#1F2421]">Pet photos (JPEG, PNG, or WebP · max 2 MB each · up to 6)</p>
                      <p className="text-xs text-[#586059]">
                        {integrationStatus.storageMode === 'firebase_storage' || import.meta.env.VITE_ENABLE_FIREBASE_STORAGE === 'true'
                          ? 'Uploading to persistent Firebase Storage. Existing photos are preserved unless you remove them.'
                          : 'Development fallback active (./uploads/). Configure Firebase Storage + storage.rules before production launch. Existing photos are preserved on edit.'}
                      </p>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#1E4D3B] bg-white px-3.5 py-2 text-xs font-medium text-[#1E4D3B] hover:bg-[#EBF2EE]">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      Upload photo
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handlePhotoUpload(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  {uploadStatus && <p className="mt-2 text-xs text-[#1E4D3B]" role="status">{uploadStatus}</p>}
                  {uploadErr && <p className="mt-2 text-xs text-[#8A3E24]" role="alert">{uploadErr}</p>}
                  {editingPet.photos.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {editingPet.photos.map((ph, idx) => (
                        <div key={ph.url + idx} className="overflow-hidden rounded-lg border border-[#E5E0D7] bg-white">
                          <div className="relative h-24 w-full bg-[#EFECE5]">
                            <img src={ph.url} alt={ph.alt} className="h-full w-full object-cover" />
                          </div>
                          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs">
                            <button
                              type="button"
                              onClick={() => handleSetPrimaryPhoto(idx)}
                              className={`inline-flex items-center gap-1 font-medium ${ph.isPrimary ? 'text-[#1E4D3B]' : 'text-[#586059] hover:text-[#1F2421]'}`}
                            >
                              <Star className={`h-3 w-3 ${ph.isPrimary ? 'fill-current' : ''}`} aria-hidden="true" />
                              {ph.isPrimary ? 'Primary' : 'Set primary'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRemovePhoto(idx)}
                              aria-label={`Remove photo ${idx + 1}`}
                              className="inline-flex items-center gap-1 font-medium text-[#8A3E24] hover:underline"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      setSavePetMsg(null);
                      if (!editingPet.name.trim() || !editingPet.breed.trim()) {
                        setSavePetMsg('Name and breed are required.');
                        return;
                      }
                      try {
                        await onSavePet({
                          ...editingPet,
                          shelterId: activeShelter.id,
                          shelterName: activeShelter.name,
                        });
                        setSavePetMsg('Listing saved and confirmed current.');
                        setEditingPet(null);
                      } catch (err) {
                        setSavePetMsg(err instanceof Error ? err.message : 'Could not save listing.');
                      }
                    }}
                    className="rounded-lg bg-[#1E4D3B] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#173D2E]"
                  >
                    Save listing
                  </button>
                  {savePetMsg && <p className="text-xs text-[#8A3E24]" role="status">{savePetMsg}</p>}
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-[#E5E0D7] bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5E0D7] bg-[#F4F1EA] text-xs font-medium text-[#586059]">
                  <tr>
                    <th className="px-4 py-3">Pet</th>
                    <th className="px-4 py-3">State</th>
                    <th className="px-4 py-3">Freshness</th>
                    <th className="px-4 py-3 text-right">Views / Saves</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D7]">
                  {orgPets.map((pet) => (
                    <tr key={pet.id} className="hover:bg-[#FAF8F4]">
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#1F2421]">{pet.name}</p>
                        <p className="text-xs text-[#586059] capitalize">{pet.species.replace('_', ' ')} · {pet.breed}</p>
                      </td>
                      <td className="px-4 py-3 text-xs capitalize text-[#3F4640]">{pet.publicationState}</td>
                      <td className="px-4 py-3">
                        <FreshnessLabel pet={pet} config={freshnessConfig} />
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-[#586059]">
                        {pet.viewCount ?? 0} / {pet.saveCount ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3 text-xs font-medium">
                          <button
                            type="button"
                            onClick={() => onConfirmPetCurrent(pet)}
                            className="text-[#1E4D3B] hover:underline"
                          >
                            Confirm current
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingPet({
                                ...EMPTY_PET,
                                ...pet,
                                photos: pet.photos ?? [],
                                temperament: pet.temperament ?? '',
                                careNeeds: pet.careNeeds ?? '',
                                compatibilityNotes: pet.compatibilityNotes ?? '',
                                adoptionRequirements: pet.adoptionRequirements ?? '',
                                ageMonths: pet.ageMonths ?? 24,
                                adoptionFee: pet.adoptionFee ?? 0,
                              })
                            }
                            className="text-[#4F5851] hover:text-[#1F2421] hover:underline"
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {orgPets.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#586059]">
                        No listings yet. Click “Add listing” to publish your first companion.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'inquiries' && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Incoming inquiries</h2>
            <p className="text-xs text-[#586059]">
              Applicant contact details and internal notes are strictly restricted to authorized staff for {activeShelter.name} and platform administrators.
            </p>
            {orgInquiries.length === 0 ? (
              <div className="rounded-xl border border-[#E5E0D7] bg-white p-8 text-center text-sm text-[#586059]">
                No inquiries received for this shelter yet.
              </div>
            ) : (
              orgInquiries.map((inq) => {
                const notes = internalNotesByInquiry[inq.id] ?? [];
                return (
                  <article key={inq.id} className="rounded-xl border border-[#E5E0D7] bg-white p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-xl font-semibold text-[#1F2421]">
                          {inq.applicantName} → {inq.petName}
                        </h3>
                        <p className="text-xs text-[#586059]">
                          {inq.applicantEmail}
                          {inq.applicantPhone ? ` · ${inq.applicantPhone}` : ''}
                          {' · '}Submitted {formatShortDate(inq.createdAt)}
                        </p>
                      </div>
                      <label className="text-xs">
                        <span className="sr-only">Update status for {inq.applicantName}</span>
                        <select
                          value={inq.status}
                          onChange={(e) => onUpdateInquiryStatus(inq, e.target.value as InquiryStatus)}
                          className="h-9 rounded-lg border border-[#E5E0D7] bg-white px-2.5 text-xs font-medium"
                        >
                          {Object.entries(INQUIRY_STATUS_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>{lbl}</option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="grid gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-medium text-[#586059]">Housing &amp; household</p>
                        <p className="mt-0.5 capitalize text-[#1F2421]">{inq.housingType} — {inq.householdSummary}</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-[#586059]">Message</p>
                        <p className="mt-0.5 text-[#3F4640]">{inq.message}</p>
                      </div>
                    </div>

                    {/* Private internal notes */}
                    <div className="border-t border-[#E5E0D7] pt-4">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-[#1F2421]">
                        <Lock className="h-3.5 w-3.5 text-[#586059]" aria-hidden="true" />
                        Private staff notes (hidden from applicants)
                      </p>
                      {notes.length > 0 && (
                        <ul className="mt-2 space-y-1.5">
                          {notes.map((n) => (
                            <li key={n.id} className="rounded-lg bg-[#F4F1EA] px-3 py-2 text-xs text-[#3F4640]">
                              <span className="font-medium text-[#1F2421]">{n.authorName}</span> ({formatShortDate(n.createdAt)}): {n.body}
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="mt-2.5 flex gap-2">
                        <input
                          type="text"
                          value={noteDrafts[inq.id] ?? ''}
                          onChange={(e) => setNoteDrafts((d) => ({ ...d, [inq.id]: e.target.value }))}
                          placeholder="Add an internal note…"
                          className="h-9 flex-1 rounded-lg border border-[#E5E0D7] px-3 text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const body = (noteDrafts[inq.id] ?? '').trim();
                            if (!body) return;
                            await onAddInternalNote(inq, body);
                            setNoteDrafts((d) => ({ ...d, [inq.id]: '' }));
                          }}
                          className="h-9 rounded-lg border border-[#1E4D3B] px-3.5 text-xs font-medium text-[#1E4D3B] hover:bg-[#EBF2EE]"
                        >
                          Add note
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {tab === 'profile' && (
          <ShelterProfileForm
            shelter={activeShelter}
            onSave={(patch) => onUpdateShelter(activeShelter.id, patch)}
            onRequestVerification={() => onRequestVerification(activeShelter.id)}
          />
        )}

        {tab === 'csv' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-[#E5E0D7] bg-white p-6 space-y-4">
              <h2 className="font-display text-xl font-semibold text-[#1F2421]">Export listings</h2>
              <p className="text-sm text-[#586059]">
                Download your organization’s current listings as a formula-safe CSV file.
              </p>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 rounded-lg border border-[#1E4D3B] px-4 py-2 text-sm font-medium text-[#1E4D3B] hover:bg-[#EBF2EE]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Export CSV ({orgPets.length} rows)
              </button>
            </section>

            <section className="rounded-xl border border-[#E5E0D7] bg-white p-6 space-y-4">
              <h2 className="font-display text-xl font-semibold text-[#1F2421]">Preview &amp; validate CSV import</h2>
              <p className="text-xs text-[#586059]">
                Runs validation and duplicate checks without silently overwriting any existing records.
              </p>
              <textarea
                rows={5}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full rounded-lg border border-[#E5E0D7] p-3 font-mono text-xs"
                aria-label="CSV import data"
              />
              <button
                type="button"
                onClick={handleValidateCsv}
                className="rounded-lg bg-[#1E4D3B] px-4 py-2 text-sm font-medium text-white hover:bg-[#173D2E]"
              >
                Validate CSV preview
              </button>
              {csvErr && <p className="text-xs text-[#8A3E24]" role="alert">{csvErr}</p>}
              {csvReport && (
                <div className="rounded-lg bg-[#F4F1EA] p-4 text-xs space-y-2">
                  <p className="font-semibold text-[#1F2421] tabular-nums">
                    {csvReport.validCount} valid · {csvReport.errorCount} with errors · {csvReport.duplicateCount} likely duplicates
                  </p>
                  <ul className="space-y-1">
                    {csvReport.rows.map((r) => (
                      <li key={r.rowNumber} className="text-[#3F4640]">
                        Row {r.rowNumber} ({r.name || 'unnamed'}):{' '}
                        {r.errors.length > 0 ? `Errors: ${r.errors.join('; ')}` : 'Ready'}
                        {r.warnings.length > 0 ? ` · Warnings: ${r.warnings.join('; ')}` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'staff' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-[#E5E0D7] bg-white p-6">
              <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-[#1F2421]">
                <Users className="h-5 w-5 text-[#1E4D3B]" aria-hidden="true" />
                Organization members
              </h2>
              <ul className="mt-4 divide-y divide-[#E5E0D7] text-sm">
                {members.map((m) => (
                  <li key={m.uid} className="flex items-center justify-between py-3">
                    <div>
                      <p className="font-medium text-[#1F2421]">{m.displayName || m.email}</p>
                      <p className="text-xs text-[#586059] capitalize">{m.memberRole} · {m.status}</p>
                    </div>
                  </li>
                ))}
                {members.length === 0 && (
                  <li className="py-4 text-xs text-[#586059]">
                    Only the owner account is currently attached. Invite staff using the form.
                  </li>
                )}
              </ul>
            </section>

            <section className="rounded-xl border border-[#E5E0D7] bg-white p-6 space-y-4">
              <h2 className="font-display text-xl font-semibold text-[#1F2421]">Invite staff</h2>
              <p className="text-xs text-[#586059]">
                Invited staff members are recorded with status “invited”. Email delivery requires configuring an external email provider.
              </p>
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="colleague@shelter.example"
                aria-label="Staff email address"
                className="h-10 w-full rounded-lg border border-[#E5E0D7] px-3 text-sm"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'manager' | 'coordinator')}
                aria-label="Staff role"
                className="h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-3 text-sm"
              >
                <option value="coordinator">Coordinator (listings &amp; inquiries)</option>
                <option value="manager">Manager (listings, inquiries &amp; staff)</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  if (!inviteEmail.trim()) return;
                  await onInviteMember(activeShelter.id, inviteEmail.trim(), inviteRole);
                  setInviteEmail('');
                  setInviteMsg('Invite recorded (no email sent until email provider is configured).');
                }}
                className="rounded-lg bg-[#1E4D3B] px-4 py-2 text-sm font-medium text-white hover:bg-[#173D2E]"
              >
                Record invitation
              </button>
              {inviteMsg && <p className="text-xs text-[#1E4D3B]" role="status">{inviteMsg}</p>}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

function ShelterProfileForm({
  shelter,
  onSave,
  onRequestVerification,
}: {
  shelter: Shelter;
  onSave: (patch: Partial<Shelter>) => Promise<void>;
  onRequestVerification: () => Promise<void>;
}) {
  const [form, setForm] = useState({
    name: shelter.name,
    mission: shelter.mission ?? '',
    contactEmail: shelter.contactEmail,
    contactPhone: shelter.contactPhone ?? '',
    website: shelter.website ?? '',
    serviceArea: shelter.serviceArea ?? '',
    publicAddress: shelter.publicAddress ?? '',
    isAddressPublic: Boolean(shelter.isAddressPublic),
    adoptionProcess: shelter.adoptionProcess ?? '',
    typicalResponseTime: shelter.typicalResponseTime ?? '',
    feeSummary: shelter.feeSummary ?? '',
    requiredDocuments: shelter.requiredDocuments ?? '',
  });
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div className="rounded-xl border border-[#E5E0D7] bg-white p-6 space-y-5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E0D7] pb-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#1F2421]">Organization profile</h2>
          <p className="mt-0.5 text-xs text-[#586059]">
            Verification status: <strong className="text-[#1F2421]">{shelter.verificationStatus}</strong>
            {shelter.verificationReason ? ` — ${shelter.verificationReason}` : ''}
          </p>
        </div>
        {(shelter.verificationStatus === 'unverified' || shelter.verificationStatus === 'rejected') && (
          <button
            type="button"
            onClick={onRequestVerification}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E4D3B] px-4 py-2 text-xs font-medium text-[#1E4D3B] hover:bg-[#EBF2EE]"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Request platform verification
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="sp-name" className="block text-xs font-medium">Name</label>
          <input id="sp-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
        </div>
        <div>
          <label htmlFor="sp-email" className="block text-xs font-medium">Contact email</label>
          <input id="sp-email" type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
        </div>
        <div>
          <label htmlFor="sp-phone" className="block text-xs font-medium">Contact phone</label>
          <input id="sp-phone" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
        </div>
        <div>
          <label htmlFor="sp-web" className="block text-xs font-medium">Website</label>
          <input id="sp-web" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
        </div>
        <div>
          <label htmlFor="sp-area" className="block text-xs font-medium">Service area</label>
          <input id="sp-area" value={form.serviceArea} onChange={(e) => setForm({ ...form, serviceArea: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
        </div>
        <div>
          <label htmlFor="sp-resp" className="block text-xs font-medium">Typical response time</label>
          <input id="sp-resp" value={form.typicalResponseTime} onChange={(e) => setForm({ ...form, typicalResponseTime: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="sp-addr" className="block text-xs font-medium">Street address (keep unchecked if residential/foster)</label>
          <input id="sp-addr" value={form.publicAddress} onChange={(e) => setForm({ ...form, publicAddress: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
          <label className="mt-2 flex items-center gap-2 text-xs text-[#3F4640]">
            <input type="checkbox" checked={form.isAddressPublic} onChange={(e) => setForm({ ...form, isAddressPublic: e.target.checked })} className="h-4 w-4 accent-[#1E4D3B]" />
            This is a public adoption location safe to display publicly
          </label>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="sp-mission" className="block text-xs font-medium">Mission</label>
          <textarea id="sp-mission" rows={2} value={form.mission} onChange={(e) => setForm({ ...form, mission: e.target.value })} className="mt-1 w-full rounded-lg border border-[#E5E0D7] p-3" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="sp-proc" className="block text-xs font-medium">Adoption steps</label>
          <textarea id="sp-proc" rows={3} value={form.adoptionProcess} onChange={(e) => setForm({ ...form, adoptionProcess: e.target.value })} className="mt-1 w-full rounded-lg border border-[#E5E0D7] p-3" />
        </div>
        <div>
          <label htmlFor="sp-fee" className="block text-xs font-medium">Fee summary</label>
          <input id="sp-fee" value={form.feeSummary} onChange={(e) => setForm({ ...form, feeSummary: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
        </div>
        <div>
          <label htmlFor="sp-docs" className="block text-xs font-medium">Required documents</label>
          <input id="sp-docs" value={form.requiredDocuments} onChange={(e) => setForm({ ...form, requiredDocuments: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
        </div>
      </div>

      <button
        type="button"
        onClick={async () => {
          setMsg(null);
          await onSave(form);
          setMsg('Organization profile updated.');
        }}
        className="rounded-lg bg-[#1E4D3B] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#173D2E]"
      >
        Save profile changes
      </button>
      {msg && <p className="text-xs text-[#1E4D3B]" role="status">{msg}</p>}
    </div>
  );
}
