import { useState } from 'react';
import type { IntegrationStatus, ReportReason } from '../types';

export function AboutView() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-6">
      <h1 className="font-display text-4xl font-semibold text-[#1F2421]">About PawPath</h1>
      <p className="text-base leading-relaxed text-[#3F4640]">
        PawPath helps prospective adopters find current, trustworthy pet listings and prepare thoughtfully for welcoming a companion home.
      </p>
      <div className="space-y-4 border-t border-[#E5E0D7] pt-6 text-sm leading-relaxed text-[#3F4640]">
        <h2 className="font-display text-2xl font-semibold text-[#1F2421]">How verification and freshness work</h2>
        <p>
          An organization is labeled <strong>Platform verified</strong> only after a PawPath administrator reviews and approves its request. Unverified and pending organizations are clearly distinguished so visitors always have accurate context.
        </p>
        <p>
          Every pet listing records when a shelter last confirmed it. Listings past the freshness threshold are visibly flagged as needing confirmation, and unconfirmed listings past the archive threshold are hidden from default search results so adopters are not misled about availability.
        </p>
        <p>
          Seeded demonstration shelters, pet listings, and care guides in this environment are clearly marked as sample data and use fictional contact addresses.
        </p>
      </div>
    </main>
  );
}

export function PrivacyView() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-5 text-sm leading-relaxed text-[#3F4640]">
      <h1 className="font-display text-4xl font-semibold text-[#1F2421]">Privacy policy (editable template)</h1>
      <p className="text-xs text-[#586059]">
        Replace this editable draft with your organization’s reviewed policy before launching publicly. No legal certifications are claimed here.
      </p>
      <h2 className="font-display text-xl font-semibold text-[#1F2421]">What we collect</h2>
      <p>
        When you create an account, submit an adoption inquiry, or save searches, PawPath stores the profile details, preferences, and message content you choose to provide.
      </p>
      <h2 className="font-display text-xl font-semibold text-[#1F2421]">How contact information is shared</h2>
      <p>
        Your email address, phone number, and household summary are never displayed publicly. They are shared only with the specific shelter you contact when you explicitly submit an inquiry with consent.
      </p>
      <h2 className="font-display text-xl font-semibold text-[#1F2421]">Shelter privacy</h2>
      <p>
        Foster-based and independent rescues do not need to publish residential street addresses. Addresses appear publicly only when a shelter explicitly marks them as a public adoption location.
      </p>
    </main>
  );
}

export function TermsView() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-5 text-sm leading-relaxed text-[#3F4640]">
      <h1 className="font-display text-4xl font-semibold text-[#1F2421]">Terms of use (editable template)</h1>
      <p className="text-xs text-[#586059]">
        Review and adapt these terms with qualified counsel before operating a live adoption service.
      </p>
      <h2 className="font-display text-xl font-semibold text-[#1F2421]">Inquiries are not approvals</h2>
      <p>
        Submitting an inquiry on PawPath sends your interest to the responsible shelter. PawPath does not approve applications, process adoptions, or guarantee placement of any pet.
      </p>
      <h2 className="font-display text-xl font-semibold text-[#1F2421]">Educational care guidance</h2>
      <p>
        Care guides provide general educational information only and do not constitute veterinary advice, medical diagnosis, or emergency treatment instructions.
      </p>
    </main>
  );
}

export function ReportContactView({
  onSubmitReport,
  isSignedIn,
  onPromptSignIn,
}: {
  onSubmitReport: (payload: {
    targetType: 'pet' | 'shelter' | 'guide' | 'user';
    targetId: string;
    reason: ReportReason;
    details: string;
  }) => Promise<void>;
  isSignedIn: boolean;
  onPromptSignIn: () => void;
}) {
  const [targetType, setTargetType] = useState<'pet' | 'shelter' | 'guide' | 'user'>('pet');
  const [targetId, setTargetId] = useState('');
  const [reason, setReason] = useState<ReportReason>('inaccurate');
  const [details, setDetails] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    if (!isSignedIn) {
      onPromptSignIn();
      return;
    }
    if (details.trim().length < 10) {
      setErr('Please share at least 10 characters describing the issue.');
      return;
    }
    try {
      await onSubmitReport({
        targetType,
        targetId: targetId.trim() || 'general',
        reason,
        details: details.trim(),
      });
      setMsg('Report submitted to the moderation queue.');
      setTargetId('');
      setDetails('');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not submit report.');
    }
  };

  return (
    <main className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-3xl font-semibold text-[#1F2421]">
        Contact &amp; reporting
      </h1>
      <p className="mt-2 text-sm text-[#586059]">
        Report inaccurate listings, outdated availability, suspected scams, abusive content, or privacy concerns for administrator review.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4 rounded-xl border border-[#E5E0D7] bg-white p-6 text-sm">
        <div>
          <label htmlFor="rc-type" className="block text-xs font-medium">Item type</label>
          <select id="rc-type" value={targetType} onChange={(e) => setTargetType(e.target.value as 'pet' | 'shelter' | 'guide' | 'user')} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-3">
            <option value="pet">Pet listing</option>
            <option value="shelter">Shelter profile</option>
            <option value="guide">Care guide</option>
            <option value="user">User or message</option>
          </select>
        </div>
        <div>
          <label htmlFor="rc-id" className="block text-xs font-medium">Listing or organization name / ID</label>
          <input id="rc-id" required value={targetId} onChange={(e) => setTargetId(e.target.value)} placeholder="e.g. Clover or harbor-paws-society" className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] px-3" />
        </div>
        <div>
          <label htmlFor="rc-reason" className="block text-xs font-medium">Reason</label>
          <select id="rc-reason" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)} className="mt-1 h-10 w-full rounded-lg border border-[#E5E0D7] bg-white px-3">
            <option value="inaccurate">Inaccurate details</option>
            <option value="outdated">Outdated / no longer available</option>
            <option value="suspected_scam">Suspected scam</option>
            <option value="abusive">Abusive content</option>
            <option value="privacy_concern">Privacy concern</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div>
          <label htmlFor="rc-details" className="block text-xs font-medium">Details</label>
          <textarea id="rc-details" required rows={4} value={details} onChange={(e) => setDetails(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E5E0D7] p-3" />
        </div>
        {err && <p className="text-xs text-[#8A3E24]" role="alert">{err}</p>}
        {msg && <p className="text-xs text-[#1E4D3B]" role="status">{msg}</p>}
        <button type="submit" className="h-10 rounded-lg bg-[#1E4D3B] px-5 text-sm font-medium text-white hover:bg-[#173D2E]">
          {isSignedIn ? 'Submit report' : 'Sign in to submit report'}
        </button>
      </form>
    </main>
  );
}

export function SetupGuideView({ status }: { status: IntegrationStatus }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-6 text-sm leading-relaxed text-[#3F4640]">
      <h1 className="font-display text-4xl font-semibold text-[#1F2421]">Setup &amp; integration status</h1>
      <p>
        PawPath uses Firebase Firestore and Firebase Authentication for persistent data and role-based security rules, alongside an Express server for optional server-side email alerts, validated dev uploads, and CSV import/export tools.
      </p>

      <section className="rounded-xl border border-[#E5E0D7] bg-white p-6 space-y-2.5">
        <h2 className="font-display text-xl font-semibold text-[#1F2421]">Current service status</h2>
        <p><strong>Database &amp; Auth:</strong> Firebase Firestore configured via <code className="font-mono text-xs">firebase-applet-config.json</code>. Public reads are restricted to published, currently adoptable pets and published care guides. Google Sign-In works immediately; enable Email/Password inside Firebase Console for password sign-in and recovery.</p>
        <p><strong>Email delivery:</strong> {status.emailConfigured ? `Configured (${status.emailProvider || 'provider'}) via server-side API route.` : 'Not configured yet (set EMAIL_PROVIDER=resend|sendgrid, EMAIL_API_KEY, and EMAIL_FROM_ADDRESS on the server). Preferences are saved and no emails are sent automatically.'}</p>
        <p><strong>Maps &amp; Geocoding:</strong> {status.mapsConfigured ? 'VITE_MAPS_API_KEY detected (only public shelter addresses or city centers are plotted).' : 'Not configured yet (set VITE_MAPS_API_KEY to enable interactive map view). City/postal list view works without sharing device location.'}</p>
        <p><strong>Photo storage:</strong> {status.storageMode === 'firebase_storage' ? 'Firebase Storage enabled (deploy storage.rules to enforce MIME & 2 MB limits).' : status.storageMode === 'cloud' ? 'Cloud bucket configured.' : 'Local development fallback (./uploads/) with MIME and magic-byte validation. Blocked in production unless persistent storage is configured.'}</p>
        <p className="tabular-nums"><strong>Freshness thresholds:</strong> Flag after {status.staleAfterDays} days · Archive after {status.archiveAfterDays} days.</p>
      </section>

      <section className="rounded-xl border border-[#E5E0D7] bg-white p-6 space-y-2">
        <h2 className="font-display text-xl font-semibold text-[#1F2421]">Role assignment &amp; pre-launch checks</h2>
        <p>Admin access is granted only to verified bootstrap email or documents created directly inside <code className="font-mono text-xs">/admins/&#123;uid&#125;</code> in the Firebase Console. Clients cannot self-assign admin or shelter roles. Before opening to public traffic, run Firebase Emulator tests and review <code className="font-mono text-xs">firestore.rules</code> and <code className="font-mono text-xs">storage.rules</code>.</p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-xl font-semibold text-[#1F2421]">Local run &amp; tests</h2>
        <pre className="overflow-x-auto rounded-lg bg-[#1F2421] p-4 font-mono text-xs text-[#FAF8F4]">
{`npm install
npm run dev                  # Starts Express + Vite on port 3000
npm test                     # Runs unit and security-rule invariant tests
npx eslint firestore.rules   # Validates Firestore rules syntax/safety
npm run lint                 # Type-checks TypeScript
npm run build                # Produces production frontend bundle`}
        </pre>
      </section>
    </main>
  );
}
