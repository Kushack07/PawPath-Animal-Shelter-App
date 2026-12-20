import { useState } from 'react';
import type { PetListing, ReportReason, UserProfile } from '../types';
import { ModalDialog, PetPhotoFrame } from './SharedUi';

export function InquiryModal({
  pet,
  user,
  open,
  onClose,
  onSubmit,
  onPromptSignIn,
}: {
  pet: PetListing | null;
  user: UserProfile | null;
  open: boolean;
  onClose: () => void;
  onSubmit: (data: {
    pet: PetListing;
    applicantName: string;
    applicantEmail: string;
    applicantPhone: string;
    housingType: 'house' | 'apartment' | 'townhouse' | 'other';
    householdSummary: string;
    petExperience: string;
    message: string;
    consentToShare: boolean;
  }) => Promise<void>;
  onPromptSignIn: () => void;
}) {
  const [name, setName] = useState(user?.displayName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [housingType, setHousingType] = useState<'house' | 'apartment' | 'townhouse' | 'other'>('apartment');
  const [householdSummary, setHouseholdSummary] = useState('');
  const [petExperience, setPetExperience] = useState('');
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!pet) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!user) {
      onPromptSignIn();
      return;
    }
    if (!consent) {
      setErr('Please confirm consent to share your inquiry details with this shelter.');
      return;
    }
    if (householdSummary.trim().length < 5) {
      setErr('Please share a brief household summary.');
      return;
    }
    if (message.trim().length < 10) {
      setErr('Please include a short message (at least 10 characters).');
      return;
    }

    setBusy(true);
    try {
      await onSubmit({
        pet,
        applicantName: name.trim() || user.displayName,
        applicantEmail: email.trim() || user.email,
        applicantPhone: phone.trim(),
        housingType,
        householdSummary: householdSummary.trim(),
        petExperience: petExperience.trim(),
        message: message.trim(),
        consentToShare: true,
      });
      setHouseholdSummary('');
      setPetExperience('');
      setMessage('');
      setConsent(false);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not submit inquiry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog open={open} title={`Inquire about ${pet.name}`} onClose={onClose}>
      {!user ? (
        <div className="space-y-4 text-sm text-[#3F4640]">
          <p>
            Please sign in before submitting an adoption inquiry so you can track status updates privately and prevent duplicate requests.
          </p>
          <button
            type="button"
            onClick={() => { onClose(); onPromptSignIn(); }}
            className="rounded-lg bg-[#1E4D3B] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#173D2E]"
          >
            Sign in to continue
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          <p className="rounded-lg bg-[#F2EFE9] p-3 text-xs leading-relaxed text-[#4F5851]">
            An inquiry expresses interest to <strong>{pet.shelterName}</strong> and does not guarantee an adoption or represent application approval. Your contact information will be shared only with {pet.shelterName} for this inquiry.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="inq-name" className="block text-xs font-medium">Your name</label>
              <input id="inq-name" required value={name || user.displayName} onChange={(e) => setName(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
            </div>
            <div>
              <label htmlFor="inq-email" className="block text-xs font-medium">Email</label>
              <input id="inq-email" type="email" required value={email || user.email} onChange={(e) => setEmail(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="inq-phone" className="block text-xs font-medium">Phone (optional)</label>
              <input id="inq-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
            </div>
            <div>
              <label htmlFor="inq-housing" className="block text-xs font-medium">Housing type</label>
              <select id="inq-housing" value={housingType} onChange={(e) => setHousingType(e.target.value as 'house' | 'apartment' | 'townhouse' | 'other')} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-3">
                <option value="apartment">Apartment</option>
                <option value="house">House</option>
                <option value="townhouse">Townhouse</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="inq-household" className="block text-xs font-medium">Household members &amp; other pets</label>
            <input id="inq-household" required value={householdSummary} onChange={(e) => setHouseholdSummary(e.target.value)} placeholder="e.g. Two adults, one calm indoor cat" className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
          </div>

          <div>
            <label htmlFor="inq-exp" className="block text-xs font-medium">Previous pet experience (optional)</label>
            <input id="inq-exp" value={petExperience} onChange={(e) => setPetExperience(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
          </div>

          <div>
            <label htmlFor="inq-msg" className="block text-xs font-medium">Message to the shelter</label>
            <textarea id="inq-msg" required rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Share a bit about your daily routine or questions about this pet." className="mt-1 w-full rounded-lg border border-[#E5E0D7] p-3" />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#3F4640]">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#1E4D3B]" />
            I consent to sharing these details solely with {pet.shelterName} for the purpose of this adoption inquiry.
          </label>

          {err && <p className="text-xs text-[#8A3E24]" role="alert">{err}</p>}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-[#E5E0D7] px-4 py-2 text-sm text-[#4F5851]">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="rounded-lg bg-[#1E4D3B] px-5 py-2 text-sm font-medium text-white hover:bg-[#173D2E] disabled:opacity-60">
              {busy ? 'Submitting…' : 'Submit inquiry'}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

export function ReportModal({
  pet,
  open,
  onClose,
  isSignedIn,
  onPromptSignIn,
  onSubmit,
}: {
  pet: PetListing | null;
  open: boolean;
  onClose: () => void;
  isSignedIn: boolean;
  onPromptSignIn: () => void;
  onSubmit: (payload: {
    targetType: 'pet' | 'shelter' | 'guide' | 'user';
    targetId: string;
    reason: ReportReason;
    details: string;
  }) => Promise<void>;
}) {
  const [reason, setReason] = useState<ReportReason>('outdated');
  const [details, setDetails] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!pet) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!isSignedIn) {
      onClose();
      onPromptSignIn();
      return;
    }
    if (details.trim().length < 10) {
      setErr('Please provide at least 10 characters explaining the issue.');
      return;
    }
    setBusy(true);
    try {
      await onSubmit({
        targetType: 'pet',
        targetId: pet.id,
        reason,
        details: details.trim(),
      });
      setDetails('');
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not submit report.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog open={open} title={`Report listing: ${pet.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm">
        <div>
          <label htmlFor="rep-reason" className="block text-xs font-medium">Reason</label>
          <select id="rep-reason" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-3">
            <option value="outdated">Outdated / already adopted</option>
            <option value="inaccurate">Inaccurate description or details</option>
            <option value="suspected_scam">Suspected scam</option>
            <option value="abusive">Abusive content</option>
            <option value="privacy_concern">Privacy concern</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div>
          <label htmlFor="rep-details" className="block text-xs font-medium">Details</label>
          <textarea id="rep-details" required rows={4} value={details} onChange={(e) => setDetails(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E5E0D7] p-3" />
        </div>
        {err && <p className="text-xs text-[#8A3E24]" role="alert">{err}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-[#E5E0D7] px-4 py-2 text-sm">Cancel</button>
          <button type="submit" disabled={busy} className="rounded-lg bg-[#B85C38] px-5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60">
            {isSignedIn ? 'Send report' : 'Sign in to report'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}

export function ComparePetsModal({
  pets,
  open,
  onClose,
  onRemove,
  onSelectPet,
}: {
  pets: PetListing[];
  open: boolean;
  onClose: () => void;
  onRemove: (petId: string) => void;
  onSelectPet: (pet: PetListing) => void;
}) {
  return (
    <ModalDialog open={open} title="Compare selected pets" onClose={onClose} wide>
      {pets.length === 0 ? (
        <p className="text-sm text-[#586059]">Select up to 3 pets in the directory to compare them side by side.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th className="w-36 p-2 text-xs font-medium text-[#586059]">Attribute</th>
                {pets.map((p) => (
                  <th key={p.id} className="min-w-[180px] p-2 align-top">
                    <div className="aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#EFECE5]">
                      <PetPhotoFrame pet={p} className="h-full w-full" />
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <button type="button" onClick={() => { onClose(); onSelectPet(p); }} className="font-display text-lg font-semibold text-[#1F2421] hover:text-[#1E4D3B]">
                        {p.name}
                      </button>
                      <button type="button" onClick={() => onRemove(p.id)} className="text-xs font-normal text-[#8A3E24] hover:underline">
                        Remove
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E0D7] text-xs">
              <tr>
                <td className="p-2.5 font-medium text-[#586059]">Species &amp; breed</td>
                {pets.map((p) => <td key={p.id} className="p-2.5 capitalize">{p.species.replace('_', ' ')} · {p.breed}</td>)}
              </tr>
              <tr>
                <td className="p-2.5 font-medium text-[#586059]">Age / Size / Sex</td>
                {pets.map((p) => <td key={p.id} className="p-2.5 capitalize">{p.ageGroup} · {p.size.replace('_', ' ')} · {p.sex}</td>)}
              </tr>
              <tr>
                <td className="p-2.5 font-medium text-[#586059]">Energy level</td>
                {pets.map((p) => <td key={p.id} className="p-2.5 capitalize">{p.energyLevel || 'Unknown'}</td>)}
              </tr>
              <tr>
                <td className="p-2.5 font-medium text-[#586059]">Children / Dogs / Cats</td>
                {pets.map((p) => (
                  <td key={p.id} className="p-2.5 capitalize">
                    {p.goodWithChildren ?? 'unknown'} / {p.goodWithDogs ?? 'unknown'} / {p.goodWithCats ?? 'unknown'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-2.5 font-medium text-[#586059]">Location</td>
                {pets.map((p) => <td key={p.id} className="p-2.5">{p.city}, {p.state}</td>)}
              </tr>
              <tr>
                <td className="p-2.5 font-medium text-[#586059]">Adoption fee</td>
                {pets.map((p) => <td key={p.id} className="p-2.5 tabular-nums">{typeof p.adoptionFee === 'number' ? `$${p.adoptionFee}` : 'Not supplied'}</td>)}
              </tr>
              <tr>
                <td className="p-2.5 font-medium text-[#586059]">Shelter</td>
                {pets.map((p) => <td key={p.id} className="p-2.5">{p.shelterName}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </ModalDialog>
  );
}
