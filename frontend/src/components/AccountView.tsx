import { useState } from 'react';
import { Bell, LogOut, Mail, Shield, Trash2 } from 'lucide-react';
import type {
  AdoptionInquiry,
  IntegrationStatus,
  PetListing,
  SavedSearch,
  UserProfile,
} from '../types';
import { INQUIRY_STATUS_LABELS } from '../data/sampleData';
import { auth } from '../firebase';
import { formatShortDate } from '../utils/freshness';
import { apiUrl } from '../utils/api';
import {
  mapFirebaseAuthError,
  validateEmail,
  validateSignInInput,
  validateSignUpInput,
} from '../utils/authHelpers';
import { PetPhotoFrame } from './SharedUi';
import type { AppRoute } from './Header';

interface AccountViewProps {
  user: UserProfile | null;
  emailVerified: boolean;
  authReady: boolean;
  integrationStatus: IntegrationStatus;
  pets: PetListing[];
  savedPetIds: Set<string>;
  savedSearches: SavedSearch[];
  myInquiries: AdoptionInquiry[];
  onSignInGoogle: () => Promise<void>;
  onSignInEmail: (email: string, password: string) => Promise<void>;
  onSignUpEmail: (email: string, password: string, displayName: string) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshAuth: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onToggleSave: (pet: PetListing) => void;
  onSelectPet: (pet: PetListing) => void;
  onToggleSearchNotify: (search: SavedSearch) => Promise<void>;
  onDeleteSearch: (searchId: string) => Promise<void>;
  onCloseInquiry: (inquiry: AdoptionInquiry) => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

export function AccountView({
  user,
  emailVerified,
  authReady,
  integrationStatus,
  pets,
  savedPetIds,
  savedSearches,
  myInquiries,
  onSignInGoogle,
  onSignInEmail,
  onSignUpEmail,
  onPasswordReset,
  onResendVerification,
  onRefreshAuth,
  onSignOut,
  onUpdateProfile,
  onToggleSave,
  onSelectPet,
  onToggleSearchNotify,
  onDeleteSearch,
  onCloseInquiry,
  onNavigate,
}: AccountViewProps) {
  const [authTab, setAuthTab] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [displayNameDraft, setDisplayNameDraft] = useState(user?.displayName ?? '');
  const [phoneDraft, setPhoneDraft] = useState(user?.phone ?? '');
  const [cityDraft, setCityDraft] = useState(user?.city ?? '');
  const [zipDraft, setZipDraft] = useState(user?.postalCode ?? '');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [alertTestMsg, setAlertTestMsg] = useState<string | null>(null);
  const [alertTestErr, setAlertTestErr] = useState<string | null>(null);
  const [alertTesting, setAlertTesting] = useState(false);

  if (!authReady) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-[#586059]">
        Checking your account status…
      </main>
    );
  }

  if (!user) {
    const handleGoogle = async () => {
      setBusy(true);
      setAuthErr(null);
      setAuthMsg(null);
      try {
        await onSignInGoogle();
      } catch (err) {
        setAuthErr(mapFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
    };

    const handleEmailFlow = async (e: React.FormEvent) => {
      e.preventDefault();
      setAuthErr(null);
      setAuthMsg(null);

      if (authTab === 'signin') {
        const check = validateSignInInput(email, password);
        if (!check.valid) {
          setAuthErr(check.error || 'Please enter valid credentials.');
          return;
        }
      } else if (authTab === 'signup') {
        const check = validateSignUpInput(name, email, password, confirmPassword);
        if (!check.valid) {
          setAuthErr(check.error || 'Please check your registration details.');
          return;
        }
      } else {
        const check = validateEmail(email);
        if (!check.valid) {
          setAuthErr(check.error || 'Please enter a valid email address.');
          return;
        }
      }

      setBusy(true);
      try {
        if (authTab === 'signin') {
          await onSignInEmail(email.trim(), password);
        } else if (authTab === 'signup') {
          await onSignUpEmail(email.trim(), password, name.trim());
          setAuthMsg('Account created and verification email requested from Firebase. Verify your inbox before saving records.');
          setPassword('');
          setConfirmPassword('');
        } else {
          await onPasswordReset(email.trim());
          setAuthMsg('Firebase accepted your password reset request. Check your inbox (and spam folder) if an account exists for that email.');
        }
      } catch (err) {
        setAuthErr(mapFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <main className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-[#E5E0D7] bg-white p-7">
          <h1 className="font-display text-3xl font-semibold text-[#1F2421]">
            Welcome to PawPath
          </h1>
          <p className="mt-2 text-sm text-[#586059]">
            Sign in to save pets, submit adoption inquiries, track status updates, or manage a shelter organization.
          </p>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={busy}
            className="mt-6 flex h-11 w-full items-center justify-center rounded-lg bg-[#1E4D3B] px-4 text-sm font-medium text-white transition-colors hover:bg-[#173D2E] disabled:opacity-60"
          >
            {busy ? 'Opening sign-in…' : 'Continue with Google'}
          </button>

          <div className="my-6 flex items-center gap-3 text-xs text-[#6E766F]">
            <span className="h-px flex-1 bg-[#E5E0D7]" />
            <span>or use email</span>
            <span className="h-px flex-1 bg-[#E5E0D7]" />
          </div>

          <div className="flex gap-1 rounded-lg bg-[#F2EFE9] p-1 text-xs font-medium" role="tablist">
            {(['signin', 'signup', 'reset'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={authTab === t}
                onClick={() => { setAuthTab(t); setAuthErr(null); setAuthMsg(null); }}
                className={`flex-1 rounded-md py-1.5 transition-colors ${
                  authTab === t ? 'bg-white text-[#1F2421] shadow-sm' : 'text-[#586059]'
                }`}
              >
                {t === 'signin' ? 'Sign in' : t === 'signup' ? 'Create' : 'Recover'}
              </button>
            ))}
          </div>

          <form onSubmit={handleEmailFlow} className="mt-4 space-y-3.5 text-sm">
            {authTab === 'signup' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-[#1F2421]">
                  Display name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#1F2421]">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3"
              />
            </div>

            {authTab !== 'reset' && (
              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-[#1F2421]">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={authTab === 'signup' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3"
                />
              </div>
            )}

            {authTab === 'signup' && (
              <div>
                <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-[#1F2421]">
                  Confirm password
                </label>
                <input
                  id="auth-confirm-password"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3"
                />
              </div>
            )}

            {authErr && (
              <p className="rounded-lg bg-[#F9EFEA] p-3 text-xs text-[#8A3E24]" role="alert">
                {authErr}
              </p>
            )}
            {authMsg && (
              <p className="rounded-lg bg-[#EBF2EE] p-3 text-xs text-[#1E4D3B]" role="status">
                {authMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="h-10 w-full rounded-lg border border-[#1E4D3B] bg-white text-sm font-medium text-[#1E4D3B] hover:bg-[#EBF2EE] disabled:opacity-60"
            >
              {busy
                ? 'Please wait…'
                : authTab === 'signin'
                  ? 'Sign in with email'
                  : authTab === 'signup'
                    ? 'Create account'
                    : 'Request password recovery'}
            </button>
          </form>

          <p className="mt-4 text-xs leading-relaxed text-[#586059]">
            {integrationStatus.authNote}
          </p>
        </div>
      </main>
    );
  }

  const savedPets = pets.filter((p) => savedPetIds.has(p.id));

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    try {
      await onUpdateProfile({
        displayName: displayNameDraft.trim() || user.displayName,
        phone: phoneDraft.trim(),
        city: cityDraft.trim(),
        postalCode: zipDraft.trim(),
      });
      setProfileMsg('Profile saved.');
    } catch {
      setProfileMsg('Could not save profile changes.');
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-4 border-b border-[#E5E0D7] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1F2421]">
            {user.displayName}
          </h1>
          <p className="mt-1 text-sm text-[#586059]">
            {user.email}
            <span aria-hidden="true"> · </span>
            <span className="capitalize">{user.role.replace('_', ' ')}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('shelter_portal')}
            className="rounded-lg border border-[#E5E0D7] bg-white px-4 py-2 text-sm font-medium text-[#1F2421] hover:bg-[#F2EFE9]"
          >
            Shelter Portal
          </button>
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="rounded-lg border border-[#1E4D3B] bg-[#EBF2EE] px-4 py-2 text-sm font-medium text-[#1E4D3B] hover:bg-[#DCE9E1]"
            >
              Admin Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D7] bg-white px-4 py-2 text-sm font-medium text-[#586059] hover:text-[#1F2421]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>

      {!emailVerified && (
        <div className="mt-6 rounded-xl border border-[#DFC0B4] bg-[#F9EFEA] p-4 text-sm text-[#7A3528]" role="alert">
          <p className="font-semibold">Verify your email address to unlock protected actions</p>
          <p className="mt-1 text-xs">
            Firestore security rules require a verified email before saving pets to the cloud, submitting inquiries, or accessing shelter/admin tools.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={verifyBusy}
              onClick={async () => {
                setVerifyBusy(true);
                setVerifyMsg(null);
                try {
                  await onResendVerification();
                  setVerifyMsg('Verification email sent by Firebase. Check your inbox and spam folder.');
                } catch (err) {
                  setVerifyMsg(mapFirebaseAuthError(err));
                } finally {
                  setVerifyBusy(false);
                }
              }}
              className="rounded-lg bg-[#8A3E24] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#70311C] disabled:opacity-60"
            >
              {verifyBusy ? 'Sending…' : 'Resend verification email'}
            </button>
            <button
              type="button"
              disabled={verifyBusy}
              onClick={async () => {
                setVerifyBusy(true);
                setVerifyMsg(null);
                try {
                  await onRefreshAuth();
                  setVerifyMsg('Account verification status refreshed.');
                } catch (err) {
                  setVerifyMsg(mapFirebaseAuthError(err));
                } finally {
                  setVerifyBusy(false);
                }
              }}
              className="rounded-lg border border-[#DFC0B4] bg-white px-3.5 py-1.5 text-xs font-medium text-[#7A3528]"
            >
              I verified — refresh status
            </button>
          </div>
          {verifyMsg && <p className="mt-2 text-xs">{verifyMsg}</p>}
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Profile & Privacy */}
        <section className="space-y-6 lg:col-span-5">
          <form onSubmit={saveProfile} className="rounded-xl border border-[#E5E0D7] bg-white p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#1F2421]">Profile details</h2>
            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-[#1F2421]">Display name</label>
              <input
                id="prof-name"
                type="text"
                value={displayNameDraft}
                onChange={(e) => setDisplayNameDraft(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-medium text-[#1F2421]">Phone (private, optional)</label>
              <input
                id="prof-phone"
                type="tel"
                value={phoneDraft}
                onChange={(e) => setPhoneDraft(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="prof-city" className="block text-xs font-medium text-[#1F2421]">City</label>
                <input
                  id="prof-city"
                  type="text"
                  value={cityDraft}
                  onChange={(e) => setCityDraft(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-zip" className="block text-xs font-medium text-[#1F2421]">Postal code</label>
                <input
                  id="prof-zip"
                  type="text"
                  value={zipDraft}
                  onChange={(e) => setZipDraft(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3 text-sm tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              className="h-10 rounded-lg bg-[#1E4D3B] px-5 text-sm font-medium text-white hover:bg-[#173D2E]"
            >
              Save profile
            </button>
            {profileMsg && <p className="text-xs text-[#1E4D3B]" role="status">{profileMsg}</p>}
          </form>

          <div className="rounded-xl border border-[#E5E0D7] bg-white p-6 space-y-4">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-[#1F2421]">
              <Shield className="h-5 w-5 text-[#1E4D3B]" aria-hidden="true" />
              Privacy &amp; notifications
            </h2>
            <p className="text-xs text-[#586059]">
              Your contact details are never shown publicly and are shared only with a shelter when you submit an inquiry.
            </p>
            <label className="flex items-start gap-2.5 text-sm text-[#3F4640]">
              <input
                type="checkbox"
                checked={user.savedPetsPrivate}
                onChange={(e) => onUpdateProfile({ savedPetsPrivate: e.target.checked })}
                className="mt-1 h-4 w-4 accent-[#1E4D3B]"
              />
              Keep saved pets strictly private to my account
            </label>
            <label className="flex items-start gap-2.5 text-sm text-[#3F4640]">
              <input
                type="checkbox"
                checked={user.profileVisibleToSheltersOnly}
                onChange={(e) => onUpdateProfile({ profileVisibleToSheltersOnly: e.target.checked })}
                className="mt-1 h-4 w-4 accent-[#1E4D3B]"
              />
              Share profile details only with shelters I contact
            </label>
            <label className="flex items-start gap-2.5 text-sm text-[#3F4640]">
              <input
                type="checkbox"
                checked={user.emailNotificationsEnabled}
                onChange={(e) => onUpdateProfile({ emailNotificationsEnabled: e.target.checked })}
                className="mt-1 h-4 w-4 accent-[#1E4D3B]"
              />
              Enable email notifications (inquiry updates &amp; alerts)
            </label>
            <label className="flex items-start gap-2.5 text-sm text-[#3F4640]">
              <input
                type="checkbox"
                checked={user.searchAlertsEnabled}
                onChange={(e) => onUpdateProfile({ searchAlertsEnabled: e.target.checked })}
                className="mt-1 h-4 w-4 accent-[#1E4D3B]"
              />
              Opt in to saved-search alerts
            </label>
            <div className="rounded-lg bg-[#F2EFE9] p-3 text-xs text-[#586059] space-y-2">
              <p>
                {integrationStatus.emailConfigured
                  ? `Email delivery configured (${integrationStatus.emailProvider || 'provider'}).`
                  : 'Email delivery is not configured on the server yet (set EMAIL_PROVIDER, EMAIL_API_KEY, and EMAIL_FROM_ADDRESS). Preferences are saved, and no emails are sent automatically.'}
              </p>
              <button
                type="button"
                disabled={alertTesting || !user.email}
                onClick={async () => {
                  setAlertTesting(true);
                  setAlertTestMsg(null);
                  setAlertTestErr(null);
                  try {
                    const idToken = await auth.currentUser?.getIdToken();
                    if (!idToken) {
                      setAlertTestErr('Please sign in again before sending a test alert.');
                      return;
                    }
                    const res = await fetch(apiUrl('/api/alerts/send'), {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${idToken}`,
                      },
                      body: JSON.stringify({
                        toEmail: user.email,
                        alertType: 'test_alert',
                        subject: 'PawPath notification test',
                        summary: 'Your PawPath email alert settings are working.',
                        preferences: {
                          emailNotificationsEnabled: user.emailNotificationsEnabled,
                          searchAlertsEnabled: user.searchAlertsEnabled,
                          reconfirmationRemindersEnabled: user.reconfirmationRemindersEnabled,
                        },
                      }),
                    });
                    const payload = await res.json().catch(() => ({}));
                    if (payload.skipped) {
                      setAlertTestMsg(payload.reason || 'Skipped because notifications are disabled.');
                    } else if (!res.ok || !payload.sent) {
                      setAlertTestErr(payload.error || 'Email delivery failed or is not configured.');
                    } else {
                      setAlertTestMsg(`Test alert accepted by ${payload.provider}.`);
                    }
                  } catch {
                    setAlertTestErr('Could not reach the server alert endpoint.');
                  } finally {
                    setAlertTesting(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#C9C3B8] bg-white px-3 py-1.5 text-xs font-medium text-[#1F2421] hover:bg-[#FAF8F4] disabled:opacity-60"
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                {alertTesting ? 'Checking…' : 'Send test alert'}
              </button>
              {alertTestMsg && <p className="text-[#1E4D3B]" role="status">{alertTestMsg}</p>}
              {alertTestErr && <p className="text-[#8A3E24]" role="alert">{alertTestErr}</p>}
            </div>
          </div>
        </section>

        {/* Inquiries, Saved Pets, Saved Searches */}
        <section className="space-y-8 lg:col-span-7">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#1F2421]">My adoption inquiries</h2>
            <p className="mt-1 text-xs text-[#586059]">
              An inquiry expresses interest and does not guarantee an adoption.
            </p>

            {myInquiries.length === 0 ? (
              <div className="mt-4 rounded-xl border border-[#E5E0D7] bg-white p-6 text-sm text-[#586059]">
                You have not submitted any adoption inquiries yet.
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {myInquiries.map((inq) => {
                  const canClose = inq.status !== 'declined' && inq.status !== 'closed';
                  return (
                    <article key={inq.id} className="rounded-xl border border-[#E5E0D7] bg-white p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display text-lg font-semibold text-[#1F2421]">
                            {inq.petName}
                          </h3>
                          <p className="text-xs text-[#586059]">
                            {inq.shelterName || inq.shelterId}
                            <span aria-hidden="true"> · </span>
                            Submitted {formatShortDate(inq.createdAt)}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-[#1E4D3B]">
                          Status: {INQUIRY_STATUS_LABELS[inq.status] ?? inq.status}
                        </span>
                      </div>

                      <p className="mt-3 text-sm text-[#3F4640]">{inq.message}</p>

                      {inq.statusHistory && inq.statusHistory.length > 0 && (
                        <ul className="mt-3 border-t border-[#F0ECE4] pt-2.5 space-y-1 text-xs text-[#586059] tabular-nums">
                          {inq.statusHistory.map((h, i) => (
                            <li key={`${h.at}-${i}`}>
                              {formatShortDate(h.at)} — {INQUIRY_STATUS_LABELS[h.status] ?? h.status}
                              {h.note ? `: ${h.note}` : ''}
                            </li>
                          ))}
                        </ul>
                      )}

                      {canClose && (
                        <button
                          type="button"
                          onClick={() => onCloseInquiry(inq)}
                          className="mt-3 text-xs font-medium text-[#8A3E24] hover:underline underline-offset-4"
                        >
                          Withdraw / close inquiry
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Saved pets</h2>
            {savedPets.length === 0 ? (
              <div className="mt-4 rounded-xl border border-[#E5E0D7] bg-white p-6 text-sm text-[#586059]">
                No saved pets yet. Save pets from the directory to revisit them easily.
              </div>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {savedPets.map((pet) => (
                  <article key={pet.id} className="flex overflow-hidden rounded-xl border border-[#E5E0D7] bg-white">
                    <button
                      type="button"
                      onClick={() => onSelectPet(pet)}
                      className="h-24 w-24 shrink-0 bg-[#EFECE5]"
                    >
                      <PetPhotoFrame pet={pet} className="h-full w-full" />
                    </button>
                    <div className="flex flex-1 flex-col justify-between p-3">
                      <div>
                        <button
                          type="button"
                          onClick={() => onSelectPet(pet)}
                          className="font-display text-base font-semibold text-[#1F2421] hover:text-[#1E4D3B]"
                        >
                          {pet.name}
                        </button>
                        <p className="text-xs text-[#586059]">{pet.city}, {pet.state}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleSave(pet)}
                        className="self-start text-xs font-medium text-[#8A3E24] hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div>
            <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Saved searches</h2>
            {savedSearches.length === 0 ? (
              <div className="mt-4 rounded-xl border border-[#E5E0D7] bg-white p-6 text-sm text-[#586059]">
                Save a filter combination in the adoption directory to keep track of it here.
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-[#E5E0D7] rounded-xl border border-[#E5E0D7] bg-white">
                {savedSearches.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="text-sm font-medium text-[#1F2421]">{s.label}</p>
                      <p className="text-xs text-[#586059]">
                        Alerts: {s.notifyEnabled ? 'Enabled (preference saved)' : 'Paused'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onToggleSearchNotify(s)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1E4D3B] hover:underline"
                      >
                        <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                        {s.notifyEnabled ? 'Pause' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSearch(s.id)}
                        aria-label={`Delete saved search ${s.label}`}
                        className="text-[#8A3E24] hover:opacity-75"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
