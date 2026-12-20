import { useState } from 'react';
import { Database, ShieldCheck, Trash2 } from 'lucide-react';
import type {
  AuditEvent,
  CareGuide,
  ModerationReport,
  PetListing,
  Shelter,
  UserProfile,
} from '../types';
import type { RemoveSampleSummary, SeedProgress, SeedSummary } from '../utils/seeding';
import { formatShortDate } from '../utils/freshness';
import { VerificationLabel } from './SharedUi';

interface AdminPortalViewProps {
  user: UserProfile | null;
  shelters: Shelter[];
  pets: PetListing[];
  guides: CareGuide[];
  reports: ModerationReport[];
  auditEvents: AuditEvent[];
  onPromptSignIn: () => void;
  onVerifyShelter: (shelter: Shelter, status: 'verified' | 'rejected', reason: string) => Promise<void>;
  onModeratePet: (pet: PetListing, state: PetListing['publicationState']) => Promise<void>;
  onModerateGuide: (guide: CareGuide, status: CareGuide['status']) => Promise<void>;
  onResolveReport: (report: ModerationReport, status: ModerationReport['status'], note: string) => Promise<void>;
  onSeedSampleData: (onProgress: (p: SeedProgress) => void) => Promise<SeedSummary>;
  onRemoveSampleData: (onProgress: (p: SeedProgress) => void) => Promise<RemoveSampleSummary>;
}

export function AdminPortalView({
  user,
  shelters,
  pets,
  guides,
  reports,
  auditEvents,
  onPromptSignIn,
  onVerifyShelter,
  onModeratePet,
  onModerateGuide,
  onResolveReport,
  onSeedSampleData,
  onRemoveSampleData,
}: AdminPortalViewProps) {
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});
  const [seedMsg, setSeedMsg] = useState<string | null>(null);
  const [seedErr, setSeedErr] = useState<string | null>(null);
  const [seedProgress, setSeedProgress] = useState<SeedProgress | null>(null);
  const [confirmAction, setConfirmAction] = useState<'seed' | 'remove' | null>(null);
  const [busyAction, setBusyAction] = useState<'seed' | 'remove' | null>(null);

  if (!user) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#1F2421]">Admin dashboard</h1>
        <p className="mt-3 text-sm text-[#586059]">
          Sign in with an administrator account to verify shelters, moderate listings and care guides, review reports, and inspect audit history.
        </p>
        <button
          type="button"
          onClick={onPromptSignIn}
          className="mt-6 rounded-lg bg-[#1E4D3B] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#173D2E]"
        >
          Sign in
        </button>
      </main>
    );
  }

  if (user.role !== 'admin') {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#1F2421]">Administrator access required</h1>
        <p className="mt-3 text-sm text-[#586059]">
          Your account ({user.email}) is signed in as <strong className="text-[#1F2421]">{user.role}</strong>. Verification and moderation controls are enforced on both the backend rules and this interface.
        </p>
      </main>
    );
  }

  const sampleCount =
    shelters.filter((s) => s.isSampleData).length +
    pets.filter((p) => p.isSampleData).length +
    guides.filter((g) => g.isSampleData).length;

  const executeSeed = async () => {
    setConfirmAction(null);
    setBusyAction('seed');
    setSeedMsg(null);
    setSeedErr(null);
    setSeedProgress(null);
    try {
      const summary = await onSeedSampleData((p) => setSeedProgress(p));
      const parts = [
        `${summary.created} created`,
        `${summary.alreadyPresent} already present (no duplicates)`,
      ];
      if (summary.skippedReal > 0) parts.push(`${summary.skippedReal} non-sample records protected`);
      setSeedMsg(`Sample data sync complete: ${parts.join(', ')}. All seeded records are marked isSampleData: true.`);
    } catch (err) {
      setSeedErr(err instanceof Error ? err.message : 'Seed failed.');
    } finally {
      setBusyAction(null);
      setSeedProgress(null);
    }
  };

  const executeRemove = async () => {
    setConfirmAction(null);
    setBusyAction('remove');
    setSeedMsg(null);
    setSeedErr(null);
    setSeedProgress(null);
    try {
      const summary = await onRemoveSampleData((p) => setSeedProgress(p));
      const parts = [`${summary.removed} sample records removed`];
      if (summary.notFound > 0) parts.push(`${summary.notFound} already absent`);
      if (summary.protectedReal > 0) parts.push(`${summary.protectedReal} non-sample records kept intact`);
      setSeedMsg(`Safe cleanup complete: ${parts.join(', ')}.`);
    } catch (err) {
      setSeedErr(err instanceof Error ? err.message : 'Sample removal failed.');
    } finally {
      setBusyAction(null);
      setSeedProgress(null);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-12">
      <div className="space-y-4 border-b border-[#E5E0D7] pb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-[#1E4D3B]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Administrator moderation
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-[#1F2421]">
              Trust &amp; safety console
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setConfirmAction('seed')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#1E4D3B] bg-white px-4 py-2 text-xs font-medium text-[#1E4D3B] hover:bg-[#EBF2EE] disabled:opacity-60"
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              {busyAction === 'seed' ? 'Seeding…' : 'Seed sample data to Firestore'}
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setConfirmAction('remove')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#DFC0B4] bg-white px-4 py-2 text-xs font-medium text-[#8A3E24] hover:bg-[#F9EFEA] disabled:opacity-60"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {busyAction === 'remove' ? 'Removing…' : 'Remove sample data'}
            </button>
          </div>
        </div>

        {confirmAction === 'seed' && (
          <div className="rounded-xl border border-[#1E4D3B]/30 bg-[#EBF2EE] p-4 text-xs text-[#1F2421]" role="region" aria-label="Confirm sample data seed">
            <p className="font-semibold">Confirm idempotent sample data seeding?</p>
            <p className="mt-1 text-[#3F4640]">
              This adds missing demonstration shelters, pets, and care guides labeled <code className="font-mono">isSampleData: true</code>. Existing records and real user/shelter data will never be overwritten or duplicated.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={executeSeed}
                className="rounded-lg bg-[#1E4D3B] px-3.5 py-1.5 font-medium text-white hover:bg-[#173D2E]"
              >
                Confirm &amp; seed
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-lg border border-[#C9C3B8] bg-white px-3.5 py-1.5 font-medium text-[#3F4640]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {confirmAction === 'remove' && (
          <div className="rounded-xl border border-[#DFC0B4] bg-[#F9EFEA] p-4 text-xs text-[#7A3528]" role="region" aria-label="Confirm sample data removal">
            <p className="font-semibold">Confirm removing only sample/demo records?</p>
            <p className="mt-1">
              Currently showing {sampleCount} sample records in view. Each record is checked individually before deletion; only documents explicitly marked <code className="font-mono">isSampleData: true</code> will be deleted. Real shelters, listings, and user accounts are never touched.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={executeRemove}
                className="rounded-lg bg-[#8A3E24] px-3.5 py-1.5 font-medium text-white hover:bg-[#70311C]"
              >
                Confirm remove sample only
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-lg border border-[#DFC0B4] bg-white px-3.5 py-1.5 font-medium text-[#7A3528]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {seedProgress && (
          <div className="rounded-lg border border-[#E5E0D7] bg-white p-3 text-xs text-[#3F4640]" role="status">
            <div className="flex items-center justify-between tabular-nums">
              <span>{seedProgress.label}</span>
              <span>{seedProgress.current} / {seedProgress.total}</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE5]">
              <div
                className="h-full bg-[#1E4D3B] transition-all"
                style={{ width: `${Math.round((seedProgress.current / Math.max(1, seedProgress.total)) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {seedMsg && <p className="rounded-lg bg-[#EBF2EE] p-3 text-xs text-[#1E4D3B]" role="status">{seedMsg}</p>}
        {seedErr && <p className="rounded-lg bg-[#F9EFEA] p-3 text-xs text-[#8A3E24]" role="alert">{seedErr}</p>}
      </div>

      {/* Shelter Verification */}
      <section>
        <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Shelter verification requests</h2>
        <div className="mt-4 space-y-3">
          {shelters.map((shelter) => (
            <article key={shelter.id} className="rounded-xl border border-[#E5E0D7] bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#1F2421]">{shelter.name}</h3>
                  <p className="text-xs text-[#586059]">
                    {shelter.city}, {shelter.state} · {shelter.contactEmail}
                    {shelter.isSampleData && ' · Sample org'}
                  </p>
                </div>
                <VerificationLabel status={shelter.verificationStatus} />
              </div>

              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  value={reasonDrafts[shelter.id] ?? shelter.verificationReason ?? ''}
                  onChange={(e) => setReasonDrafts((d) => ({ ...d, [shelter.id]: e.target.value }))}
                  placeholder="Verification decision reason (recorded in audit history)"
                  aria-label={`Verification reason for ${shelter.name}`}
                  className="h-9 flex-1 rounded-lg border border-[#E5E0D7] px-3 text-xs"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onVerifyShelter(
                        shelter,
                        'verified',
                        reasonDrafts[shelter.id]?.trim() || 'Approved by platform administrator.'
                      )
                    }
                    className="h-9 rounded-lg bg-[#1E4D3B] px-3.5 text-xs font-medium text-white hover:bg-[#173D2E]"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onVerifyShelter(
                        shelter,
                        'rejected',
                        reasonDrafts[shelter.id]?.trim() || 'More documentation needed before verification.'
                      )
                    }
                    className="h-9 rounded-lg border border-[#DFC0B4] bg-[#F9EFEA] px-3.5 text-xs font-medium text-[#8A3E24] hover:bg-[#F3E1D9]"
                  >
                    Reject
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Moderation Tables */}
      <section className="grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Moderate listings</h2>
          <div className="mt-4 overflow-x-auto rounded-xl border border-[#E5E0D7] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E0D7] bg-[#F4F1EA] font-medium text-[#586059]">
                <tr>
                  <th className="px-4 py-2.5">Pet</th>
                  <th className="px-4 py-2.5">State</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E0D7]">
                {pets.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-medium text-[#1F2421]">{p.name}</td>
                    <td className="px-4 py-2.5 capitalize text-[#586059]">{p.publicationState}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-2">
                      <button type="button" onClick={() => onModeratePet(p, 'published')} className="text-[#1E4D3B] hover:underline">Publish</button>
                      <button type="button" onClick={() => onModeratePet(p, 'flagged')} className="text-[#8A3E24] hover:underline">Flag</button>
                      <button type="button" onClick={() => onModeratePet(p, 'archived')} className="text-[#586059] hover:underline">Archive</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Moderate care guides</h2>
          <div className="mt-4 overflow-x-auto rounded-xl border border-[#E5E0D7] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E0D7] bg-[#F4F1EA] font-medium text-[#586059]">
                <tr>
                  <th className="px-4 py-2.5">Guide</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E0D7]">
                {guides.map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-2.5 font-medium text-[#1F2421]">{g.title}</td>
                    <td className="px-4 py-2.5 capitalize text-[#586059]">{g.status}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-2">
                      <button type="button" onClick={() => onModerateGuide(g, 'published')} className="text-[#1E4D3B] hover:underline">Publish</button>
                      <button type="button" onClick={() => onModerateGuide(g, 'archived')} className="text-[#586059] hover:underline">Archive</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Reports */}
      <section>
        <h2 className="font-display text-2xl font-semibold text-[#1F2421]">User reports</h2>
        {reports.length === 0 ? (
          <div className="mt-4 rounded-xl border border-[#E5E0D7] bg-white p-6 text-sm text-[#586059]">
            No reports currently in the queue.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {reports.map((r) => (
              <article key={r.id} className="rounded-xl border border-[#E5E0D7] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#1F2421] capitalize">
                    {r.targetType}: {r.targetId} · {r.reason.replace('_', ' ')}
                  </p>
                  <span className="text-xs font-medium capitalize text-[#586059]">{r.status}</span>
                </div>
                <p className="mt-1.5 text-sm text-[#3F4640]">{r.details}</p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onResolveReport(r, 'resolved', 'Reviewed and addressed by administrator.')}
                    className="rounded-lg bg-[#1E4D3B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#173D2E]"
                  >
                    Mark resolved
                  </button>
                  <button
                    type="button"
                    onClick={() => onResolveReport(r, 'dismissed', 'No policy violation found.')}
                    className="rounded-lg border border-[#E5E0D7] px-3 py-1.5 text-xs font-medium text-[#586059] hover:bg-[#F2EFE9]"
                  >
                    Dismiss
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Audit History */}
      <section>
        <h2 className="font-display text-2xl font-semibold text-[#1F2421]">Audit history</h2>
        <div className="mt-4 overflow-x-auto rounded-xl border border-[#E5E0D7] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E0D7] bg-[#F4F1EA] font-medium text-[#586059]">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E0D7]">
              {auditEvents.map((ev) => (
                <tr key={ev.id}>
                  <td className="px-4 py-2.5 tabular-nums text-[#586059] whitespace-nowrap">{formatShortDate(ev.createdAt)}</td>
                  <td className="px-4 py-2.5 text-[#3F4640]">{ev.actorEmail || ev.actorUid}</td>
                  <td className="px-4 py-2.5 font-mono text-[#1F2421]">{ev.action}</td>
                  <td className="px-4 py-2.5 text-[#3F4640]">{ev.summary}</td>
                </tr>
              ))}
              {auditEvents.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-[#586059]">
                    Moderation and verification actions will appear here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
