import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Clock, HelpCircle, PawPrint, ShieldAlert, X } from 'lucide-react';
import type { FreshnessConfig, PetListing, VerificationStatus } from '../types';
import { DEFAULT_FRESHNESS_CONFIG, evaluateListingReliability, formatRelativeDays } from '../utils/freshness';
import { isSafeHttpOrRelativeUrl } from '../utils/security';

export function PetPhotoFrame({
  pet,
  className = '',
  priority = false,
}: {
  pet: Pick<PetListing, 'name' | 'species' | 'breed' | 'photos'>;
  className?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const primary = pet.photos?.find((p) => p.isPrimary) ?? pet.photos?.[0];
  const validUrl = primary?.url && isSafeHttpOrRelativeUrl(primary.url) ? primary.url : '';

  useEffect(() => {
    setFailed(false);
  }, [validUrl]);

  if (!validUrl || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EFECE5] text-[#4C5C52] ${className}`}
        role="img"
        aria-label={`${pet.name}, ${pet.breed} (no photograph uploaded yet)`}
      >
        <PawPrint className="h-8 w-8 opacity-55" aria-hidden="true" />
        <span className="mt-2 font-display text-lg font-medium text-[#1F2421]">{pet.name}</span>
        <span className="mt-0.5 text-xs text-[#586059]">Photo not yet provided</span>
      </div>
    );
  }

  return (
    <img
      src={validUrl}
      alt={primary.alt || `${pet.name}, ${pet.breed}`}
      loading={priority ? 'eager' : 'lazy'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}

export function VerificationLabel({
  status,
  className = '',
}: {
  status: VerificationStatus;
  className?: string;
}) {
  const map: Record<
    VerificationStatus,
    { label: string; color: string; Icon: typeof CheckCircle2 }
  > = {
    verified: {
      label: 'Platform verified',
      color: 'text-[#1E4D3B]',
      Icon: CheckCircle2,
    },
    pending: {
      label: 'Awaiting review',
      color: 'text-[#8C5A1E]',
      Icon: Clock,
    },
    unverified: {
      label: 'Not yet verified',
      color: 'text-[#586059]',
      Icon: HelpCircle,
    },
    rejected: {
      label: 'Verification declined',
      color: 'text-[#A63A2B]',
      Icon: ShieldAlert,
    },
  };
  const info = map[status];
  const Icon = info.Icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${info.color} ${className}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{info.label}</span>
    </span>
  );
}

export function FreshnessLabel({
  pet,
  config = DEFAULT_FRESHNESS_CONFIG,
  showRelative = true,
}: {
  pet: Pick<PetListing, 'availabilityStatus' | 'lastConfirmedAt' | 'publicationState'>;
  config?: FreshnessConfig;
  showRelative?: boolean;
}) {
  const rel = evaluateListingReliability(pet, config);
  const color =
    rel.state === 'expired_archived'
      ? 'text-[#7A3528]'
      : rel.state === 'needs_confirmation' || pet.availabilityStatus === 'unknown'
        ? 'text-[#9A4C2C]'
        : pet.availabilityStatus === 'available'
          ? 'text-[#1E4D3B]'
          : 'text-[#586059]';

  const Icon =
    rel.state === 'fresh' && pet.availabilityStatus === 'available'
      ? CheckCircle2
      : rel.state === 'fresh'
        ? Clock
        : AlertTriangle;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${color}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{rel.label}</span>
      {showRelative && (
        <>
          <span aria-hidden="true" className="text-[#8B918B]">·</span>
          <span className="font-normal text-[#586059] tabular-nums">
            {formatRelativeDays(pet.lastConfirmedAt)}
          </span>
        </>
      )}
    </span>
  );
}

export function ModalDialog({
  open,
  title,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2421]/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`max-h-[90vh] w-full overflow-y-auto rounded-xl border border-[#E5E0D7] bg-white shadow-xl ${
          wide ? 'max-w-4xl' : 'max-w-xl'
        }`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E5E0D7] bg-white px-6 py-4">
          <h2 className="font-display text-xl font-semibold text-[#1F2421]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#586059] transition-colors hover:bg-[#F2EFE9] hover:text-[#1F2421]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
