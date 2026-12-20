import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from './firebase';
import { apiUrl } from './utils/api';
import type {
  AdopterPreferences,
  AdoptionInquiry,
  AuditEvent,
  CareGuide,
  FreshnessConfig,
  InquiryStatus,
  IntegrationStatus,
  InternalNote,
  ModerationReport,
  PetListing,
  ReportReason,
  SavedSearch,
  Shelter,
  ShelterMember,
  UserProfile,
} from './types';
import { SAMPLE_GUIDES, SAMPLE_PETS, SAMPLE_SHELTERS } from './data/sampleData';
import {
  buildDirectoryUrl,
  DEFAULT_DIRECTORY_STATE,
  hasDirectoryQueryParams,
  mergeDirectorySearch,
  parseDirectoryState,
} from './utils/directoryQuery';
import { DEFAULT_FRESHNESS_CONFIG } from './utils/freshness';
import { hasActiveDuplicateInquiry } from './utils/security';
import {
  executeIdempotentSeed,
  removeOnlySampleData,
  type SeedProgress,
  type SeedStoreAdapter,
} from './utils/seeding';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type AppRoute } from './components/Header';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { DirectoryView } from './components/DirectoryView';
import { PetDetailView } from './components/PetDetailView';
import { MatchAndReadinessView } from './components/MatchAndReadinessView';
import { CareGuidesView } from './components/CareGuidesView';
import { SheltersView } from './components/SheltersView';
import { AccountView } from './components/AccountView';
import { ShelterPortalView } from './components/ShelterPortalView';
import { AdminPortalView } from './components/AdminPortalView';
import {
  AboutView,
  PrivacyView,
  ReportContactView,
  SetupGuideView,
  TermsView,
} from './components/TrustPagesView';
import {
  ComparePetsModal,
  InquiryModal,
  ReportModal,
} from './components/InquiryAndReportModals';

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'seconds' in value) {
    const sec = Number((value as { seconds: number }).seconds);
    return new Date(sec * 1000).toISOString();
  }
  return new Date().toISOString();
}

function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}-${rand}`;
}

function getInitialRoute(): AppRoute {
  if (typeof window === 'undefined') return 'home';
  if (window.location.hash === '#directory' || hasDirectoryQueryParams(window.location.search)) {
    return 'directory';
  }
  return 'home';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(getInitialRoute);
  const [selectedPetId, setSelectedPetId] = useState<string | null>(null);
  const [selectedShelterId, setSelectedShelterId] = useState<string | null>(null);
  const [selectedGuideId, setSelectedGuideId] = useState<string | null>(null);

  const [integrationStatus, setIntegrationStatus] = useState<IntegrationStatus>({
    emailConfigured: false,
    mapsConfigured: false,
    storageMode: 'local_dev',
    authNote: 'Google Sign-In is ready immediately. Email/Password login and recovery require enabling Email/Password in Firebase Authentication.',
    staleAfterDays: DEFAULT_FRESHNESS_CONFIG.staleAfterDays,
    archiveAfterDays: DEFAULT_FRESHNESS_CONFIG.archiveAfterDays,
  });

  const freshnessConfig: FreshnessConfig = useMemo(
    () => ({
      staleAfterDays: integrationStatus.staleAfterDays,
      archiveAfterDays: integrationStatus.archiveAfterDays,
    }),
    [integrationStatus]
  );

  // Auth state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  // Catalog state (defaults to clearly labeled sample catalog until Firestore has records)
  const [shelters, setShelters] = useState<Shelter[]>(SAMPLE_SHELTERS);
  const [pets, setPets] = useState<PetListing[]>(SAMPLE_PETS);
  const [guides, setGuides] = useState<CareGuide[]>(SAMPLE_GUIDES);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Authenticated user data
  const [savedPetIds, setSavedPetIds] = useState<Set<string>>(new Set());
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
  const [inquiries, setInquiries] = useState<AdoptionInquiry[]>([]);
  const [internalNotesByInquiry, setInternalNotesByInquiry] = useState<Record<string, InternalNote[]>>({});
  const [shelterMembers, setShelterMembers] = useState<ShelterMember[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);

  // Local comparison & UI overlays
  const [comparePetIds, setComparePetIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [inquiryPet, setInquiryPet] = useState<PetListing | null>(null);
  const [reportPet, setReportPet] = useState<PetListing | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    if (typeof window !== 'undefined') {
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (next === 'directory') {
        const nextUrl = `${window.location.pathname}${window.location.search}#directory`;
        if (nextUrl !== currentUrl) {
          window.history.replaceState(null, '', nextUrl);
        }
      } else if (next !== 'pet') {
        const clearedSearch = mergeDirectorySearch(window.location.search, DEFAULT_DIRECTORY_STATE);
        const nextHash = window.location.hash === '#directory' ? '' : window.location.hash;
        const nextUrl = `${window.location.pathname}${clearedSearch}${nextHash}`;
        if (nextUrl !== currentUrl) {
          window.history.replaceState(null, '', nextUrl);
        }
      }
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Load server integration status + Firestore connection probe
  useEffect(() => {
    void testFirestoreConnection();
    fetch(apiUrl('/api/health'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.status === 'ok') {
          setIntegrationStatus({
            emailConfigured: Boolean(data.emailConfigured),
            emailProvider: typeof data.emailProvider === 'string' ? data.emailProvider : undefined,
            mapsConfigured: Boolean(data.mapsConfigured),
            storageMode:
              data.storageMode === 'firebase_storage'
                ? 'firebase_storage'
                : data.storageMode === 'cloud'
                  ? 'cloud'
                  : 'local_dev',
            storageBucket: typeof data.storageBucket === 'string' ? data.storageBucket : undefined,
            authNote: data.authNote,
            staleAfterDays: Number(data.staleAfterDays) || 14,
            archiveAfterDays: Number(data.archiveAfterDays) || 30,
          });
        }
      })
      .catch(() => {
        // Keep safe defaults
      });
  }, []);

  // Load public catalog (bounded reads; falls back gracefully to sample data if collection is empty)
  const loadPublicCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [shelterSnap, petSnap, guideSnap] = await Promise.all([
        getDocs(query(collection(db, 'shelters'), limit(50))),
        getDocs(
          query(
            collection(db, 'pets'),
            where('publicationState', '==', 'published'),
            where('availabilityStatus', 'in', ['available', 'pending', 'on_hold']),
            limit(60)
          )
        ),
        getDocs(
          query(
            collection(db, 'guides'),
            where('status', '==', 'published'),
            limit(30)
          )
        ),
      ]);

      if (!shelterSnap.empty) {
        setShelters(
          shelterSnap.docs.map((d) => {
            const raw = d.data();
            return {
              ...raw,
              id: d.id,
              createdAt: tsToIso(raw.createdAt),
              updatedAt: tsToIso(raw.updatedAt),
            } as Shelter;
          })
        );
      } else {
        setShelters(SAMPLE_SHELTERS);
      }

      if (!petSnap.empty) {
        setPets(
          petSnap.docs.map((d) => {
            const raw = d.data();
            return {
              ...raw,
              id: d.id,
              photos: Array.isArray(raw.photos) ? raw.photos : [],
              lastConfirmedAt: tsToIso(raw.lastConfirmedAt),
              createdAt: tsToIso(raw.createdAt),
              updatedAt: tsToIso(raw.updatedAt),
            } as PetListing;
          })
        );
      } else {
        setPets(SAMPLE_PETS);
      }

      if (!guideSnap.empty) {
        setGuides(
          guideSnap.docs.map((d) => {
            const raw = d.data();
            return {
              ...raw,
              id: d.id,
              lastReviewedAt: tsToIso(raw.lastReviewedAt),
            } as CareGuide;
          })
        );
      } else {
        setGuides(SAMPLE_GUIDES);
      }
    } catch (err) {
      // Keep sample catalog visible with clear notice only on unexpected non-empty failures
      console.warn('Public catalog read fell back to sample data:', err);
      setShelters(SAMPLE_SHELTERS);
      setPets(SAMPLE_PETS);
      setGuides(SAMPLE_GUIDES);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPublicCatalog();
  }, [loadPublicCatalog]);

  // Listen for Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUserProfile(null);
        setSavedSearches([]);
        setInquiries([]);
        setReports([]);
        setAuditEvents([]);
        setShelterMembers([]);
        setAuthReady(true);
        return;
      }

      try {
        const userRef = doc(db, 'users', fbUser.uid);
        const snap = await getDoc(userRef);
        const isBootstrapAdmin =
          fbUser.emailVerified &&
          fbUser.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();

        if (snap.exists()) {
          const data = snap.data();
          const profile: UserProfile = {
            ...(data as UserProfile),
            uid: fbUser.uid,
            role: isBootstrapAdmin ? 'admin' : ((data.role as UserProfile['role']) ?? 'adopter'),
            createdAt: tsToIso(data.createdAt),
            updatedAt: tsToIso(data.updatedAt),
          };
          setUserProfile(profile);
        } else {
          const nowIso = new Date().toISOString();
          const newProfile: UserProfile = {
            uid: fbUser.uid,
            displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'PawPath Member',
            email: fbUser.email || '',
            role: 'adopter',
            savedPetsPrivate: true,
            profileVisibleToSheltersOnly: true,
            emailNotificationsEnabled: false,
            searchAlertsEnabled: false,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          if (fbUser.emailVerified) {
            await setDoc(userRef, {
              ...newProfile,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          setUserProfile({
            ...newProfile,
            role: isBootstrapAdmin ? 'admin' : 'adopter',
          });
        }
      } catch (err) {
        console.warn('User profile sync issue:', err);
        setUserProfile({
          uid: fbUser.uid,
          displayName: fbUser.displayName || 'Member',
          email: fbUser.email || '',
          role:
            fbUser.emailVerified && fbUser.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase()
              ? 'admin'
              : 'adopter',
          savedPetsPrivate: true,
          profileVisibleToSheltersOnly: true,
          emailNotificationsEnabled: false,
          searchAlertsEnabled: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Load authenticated user records (saved pets, saved searches, inquiries, admin queues)
  const loadUserRecords = useCallback(async () => {
    if (!authReady || !firebaseUser?.emailVerified || !userProfile) return;

    try {
      const [savesSnap, searchesSnap, myInqSnap] = await Promise.all([
        getDocs(query(collection(db, 'savedPets'), where('userId', '==', firebaseUser.uid), limit(60))),
        getDocs(query(collection(db, 'savedSearches'), where('userId', '==', firebaseUser.uid), limit(30))),
        getDocs(query(collection(db, 'inquiries'), where('applicantUid', '==', firebaseUser.uid), limit(50))),
      ]);

      setSavedPetIds(new Set(savesSnap.docs.map((d) => String(d.data().petId))));
      setSavedSearches(
        searchesSnap.docs.map((d) => ({
          ...(d.data() as SavedSearch),
          id: d.id,
          createdAt: tsToIso(d.data().createdAt),
        }))
      );

      let combinedInquiries: AdoptionInquiry[] = myInqSnap.docs.map((d) => ({
        ...(d.data() as AdoptionInquiry),
        id: d.id,
        createdAt: tsToIso(d.data().createdAt),
        updatedAt: tsToIso(d.data().updatedAt),
      }));

      // Admin extra loads
      if (userProfile.role === 'admin') {
        const [allInqSnap, repSnap, auditSnap] = await Promise.all([
          getDocs(query(collection(db, 'inquiries'), limit(100))),
          getDocs(query(collection(db, 'reports'), limit(60))),
          getDocs(query(collection(db, 'auditEvents'), orderBy('createdAt', 'desc'), limit(60))),
        ]);
        combinedInquiries = allInqSnap.docs.map((d) => ({
          ...(d.data() as AdoptionInquiry),
          id: d.id,
          createdAt: tsToIso(d.data().createdAt),
          updatedAt: tsToIso(d.data().updatedAt),
        }));
        setReports(
          repSnap.docs.map((d) => ({
            ...(d.data() as ModerationReport),
            id: d.id,
            createdAt: tsToIso(d.data().createdAt),
          }))
        );
        setAuditEvents(
          auditSnap.docs.map((d) => ({
            ...(d.data() as AuditEvent),
            id: d.id,
            createdAt: tsToIso(d.data().createdAt),
          }))
        );
      } else if (userProfile.shelterId) {
        const shelterInqSnap = await getDocs(
          query(collection(db, 'inquiries'), where('shelterId', '==', userProfile.shelterId), limit(60))
        );
        const byId = new Map<string, AdoptionInquiry>();
        for (const item of combinedInquiries) byId.set(item.id, item);
        for (const d of shelterInqSnap.docs) {
          byId.set(d.id, {
            ...(d.data() as AdoptionInquiry),
            id: d.id,
            createdAt: tsToIso(d.data().createdAt),
            updatedAt: tsToIso(d.data().updatedAt),
          });
        }
        combinedInquiries = Array.from(byId.values());

        const memSnap = await getDocs(
          query(collection(db, 'shelters', userProfile.shelterId, 'members'), limit(40))
        );
        setShelterMembers(
          memSnap.docs.map((d) => ({
            ...(d.data() as ShelterMember),
            uid: d.id,
            createdAt: tsToIso(d.data().createdAt),
          }))
        );
      }

      setInquiries(combinedInquiries);
    } catch (err) {
      console.warn('User records read skipped or restricted:', err);
    }
  }, [authReady, firebaseUser, userProfile]);

  useEffect(() => {
    void loadUserRecords();
  }, [loadUserRecords]);

  const recordAudit = useCallback(
    async (action: string, targetType: string, targetId: string, summary: string) => {
      if (!firebaseUser || userProfile?.role !== 'admin') return;
      const id = makeSafeId('audit');
      const path = `auditEvents/${id}`;
      try {
        await setDoc(doc(db, 'auditEvents', id), {
          actorUid: firebaseUser.uid,
          actorEmail: firebaseUser.email || '',
          action,
          targetType,
          targetId,
          summary,
          createdAt: serverTimestamp(),
        });
        setAuditEvents((prev) => [
          {
            id,
            actorUid: firebaseUser.uid,
            actorEmail: firebaseUser.email || '',
            action,
            targetType,
            targetId,
            summary,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [firebaseUser, userProfile]
  );

  // Handlers
  const handleToggleSave = useCallback(
    async (pet: PetListing) => {
      const next = new Set(savedPetIds);
      const removing = next.has(pet.id);
      if (removing) next.delete(pet.id);
      else next.add(pet.id);
      setSavedPetIds(next);

      if (!firebaseUser?.emailVerified) {
        showToast(removing ? `Removed ${pet.name} (sign in to sync).` : `Saved ${pet.name} locally (sign in to sync).`);
        return;
      }

      const saveId = `${firebaseUser.uid}_${pet.id}`;
      const path = `savedPets/${saveId}`;
      try {
        if (removing) {
          await deleteDoc(doc(db, 'savedPets', saveId));
          showToast(`Removed ${pet.name} from saved pets.`);
        } else {
          await setDoc(doc(db, 'savedPets', saveId), {
            userId: firebaseUser.uid,
            petId: pet.id,
            petName: pet.name,
            createdAt: serverTimestamp(),
          });
          showToast(`Saved ${pet.name} to your account.`);
        }
      } catch (err) {
        handleFirestoreError(err, removing ? OperationType.DELETE : OperationType.CREATE, path);
      }
    },
    [firebaseUser, savedPetIds, showToast]
  );

  const handleToggleCompare = useCallback((pet: PetListing) => {
    setComparePetIds((prev) => {
      if (prev.includes(pet.id)) return prev.filter((id) => id !== pet.id);
      if (prev.length >= 3) return prev;
      return [...prev, pet.id];
    });
  }, []);

  const handleSaveSearch = useCallback(
    async (criteria: {
      label: string;
      species: string;
      size: string;
      ageGroup: string;
      postalCode: string;
      notifyEnabled: boolean;
    }) => {
      if (!firebaseUser?.emailVerified) throw new Error('Please sign in first.');
      const id = makeSafeId('search');
      const path = `savedSearches/${id}`;
      try {
        await setDoc(doc(db, 'savedSearches', id), {
          userId: firebaseUser.uid,
          ...criteria,
          createdAt: serverTimestamp(),
        });
        setSavedSearches((prev) => [
          { id, userId: firebaseUser.uid, ...criteria, createdAt: new Date().toISOString() },
          ...prev,
        ]);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [firebaseUser]
  );

  const handleSubmitInquiry = useCallback(
    async (data: {
      pet: PetListing;
      applicantName: string;
      applicantEmail: string;
      applicantPhone: string;
      housingType: 'house' | 'apartment' | 'townhouse' | 'other';
      householdSummary: string;
      petExperience: string;
      message: string;
      consentToShare: boolean;
    }) => {
      if (!firebaseUser?.emailVerified) throw new Error('Please verify your email and sign in first.');
      if (hasActiveDuplicateInquiry(inquiries, firebaseUser.uid, data.pet.id)) {
        throw new Error('You already have an active inquiry for this pet.');
      }

      const id = makeSafeId('inq');
      const nowIso = new Date().toISOString();
      const history = [{ status: 'submitted' as InquiryStatus, at: nowIso, note: 'Inquiry submitted by adopter' }];
      const path = `inquiries/${id}`;

      try {
        await setDoc(doc(db, 'inquiries', id), {
          id,
          petId: data.pet.id,
          petName: data.pet.name,
          shelterId: data.pet.shelterId,
          shelterName: data.pet.shelterName,
          applicantUid: firebaseUser.uid,
          applicantName: data.applicantName,
          applicantEmail: data.applicantEmail,
          applicantPhone: data.applicantPhone,
          housingType: data.housingType,
          householdSummary: data.householdSummary,
          petExperience: data.petExperience,
          message: data.message,
          consentToShare: data.consentToShare,
          status: 'submitted',
          statusHistory: history,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        setInquiries((prev) => [
          {
            id,
            petId: data.pet.id,
            petName: data.pet.name,
            shelterId: data.pet.shelterId,
            shelterName: data.pet.shelterName,
            applicantUid: firebaseUser.uid,
            applicantName: data.applicantName,
            applicantEmail: data.applicantEmail,
            applicantPhone: data.applicantPhone,
            housingType: data.housingType,
            householdSummary: data.householdSummary,
            petExperience: data.petExperience,
            message: data.message,
            consentToShare: true,
            status: 'submitted',
            statusHistory: history,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          ...prev,
        ]);
        showToast(`Inquiry sent to ${data.pet.shelterName}. Track its status in your account.`);
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        if (message.includes('Missing or insufficient permissions')) {
          throw new Error(
            'This sample listing has not yet been seeded into Firestore. Sign in as Admin and click "Seed sample data to Firestore" first.'
          );
        }
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [firebaseUser, inquiries, showToast]
  );

  const handleSubmitReport = useCallback(
    async (payload: {
      targetType: 'pet' | 'shelter' | 'guide' | 'user';
      targetId: string;
      reason: ReportReason;
      details: string;
    }) => {
      if (!firebaseUser?.emailVerified) {
        throw new Error('Please sign in and verify your email address before submitting a report.');
      }
      const id = makeSafeId('rep');
      const path = `reports/${id}`;
      try {
        await setDoc(doc(db, 'reports', id), {
          ...payload,
          reporterUid: firebaseUser.uid,
          status: 'open',
          createdAt: serverTimestamp(),
        });
        showToast('Report submitted for administrator review.');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [firebaseUser, showToast]
  );

  const handleUpdateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!firebaseUser?.emailVerified || !userProfile) return;
      const path = `users/${firebaseUser.uid}`;
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        setUserProfile((prev) => (prev ? { ...prev, ...patch } : prev));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [firebaseUser, userProfile]
  );

  const handleSavePreferences = useCallback(
    async (preferences: AdopterPreferences) => {
      await handleUpdateProfile({ preferences });
    },
    [handleUpdateProfile]
  );

  const makeSeedAdapter = useCallback((): SeedStoreAdapter => {
    return {
      existsAndMeta: async (colName, id) => {
        const snap = await getDoc(doc(db, colName, id));
        if (!snap.exists()) return { exists: false };
        return { exists: true, isSampleData: Boolean(snap.data().isSampleData) };
      },
      write: async (colName, id, data) => {
        if (colName === 'shelters') {
          const s = data as Shelter;
          await setDoc(doc(db, 'shelters', id), {
            ...s,
            isSampleData: true,
            createdAt: Timestamp.fromDate(new Date(s.createdAt)),
            updatedAt: serverTimestamp(),
          });
        } else if (colName === 'pets') {
          const p = data as PetListing;
          await setDoc(doc(db, 'pets', id), {
            ...p,
            isSampleData: true,
            createdAt: Timestamp.fromDate(new Date(p.createdAt)),
            updatedAt: Timestamp.fromDate(new Date(p.updatedAt)),
            lastConfirmedAt: Timestamp.fromDate(new Date(p.lastConfirmedAt)),
          });
        } else {
          const g = data as CareGuide;
          await setDoc(doc(db, 'guides', id), {
            ...g,
            isSampleData: true,
            lastReviewedAt: Timestamp.fromDate(new Date(g.lastReviewedAt)),
          });
        }
      },
      remove: async (colName, id) => {
        await deleteDoc(doc(db, colName, id));
      },
    };
  }, []);

  const handleSeedSampleData = useCallback(
    async (onProgress: (p: SeedProgress) => void) => {
      if (!firebaseUser?.emailVerified || userProfile?.role !== 'admin') {
        throw new Error('Only verified administrators may seed sample data.');
      }
      const summary = await executeIdempotentSeed(
        makeSeedAdapter(),
        SAMPLE_SHELTERS,
        SAMPLE_PETS,
        SAMPLE_GUIDES,
        onProgress
      );
      await recordAudit(
        'seed_sample_data',
        'platform',
        'sample-catalog',
        `Created ${summary.created}, already present ${summary.alreadyPresent}, protected non-sample ${summary.skippedReal}.`
      );
      await loadPublicCatalog();
      return summary;
    },
    [firebaseUser, userProfile, makeSeedAdapter, recordAudit, loadPublicCatalog]
  );

  const handleRemoveSampleData = useCallback(
    async (onProgress: (p: SeedProgress) => void) => {
      if (!firebaseUser?.emailVerified || userProfile?.role !== 'admin') {
        throw new Error('Only verified administrators may remove sample data.');
      }
      const summary = await removeOnlySampleData(
        makeSeedAdapter(),
        SAMPLE_SHELTERS,
        SAMPLE_PETS,
        SAMPLE_GUIDES,
        onProgress
      );
      await recordAudit(
        'remove_sample_data',
        'platform',
        'sample-catalog',
        `Removed ${summary.removed} sample docs, kept ${summary.protectedReal} non-sample docs.`
      );
      await loadPublicCatalog();
      return summary;
    },
    [firebaseUser, userProfile, makeSeedAdapter, recordAudit, loadPublicCatalog]
  );

  const activePet = selectedPetId ? pets.find((p) => p.id === selectedPetId) : null;
  const activePetShelter = activePet ? shelters.find((s) => s.id === activePet.shelterId) : undefined;
  const comparedPets = pets.filter((p) => comparePetIds.includes(p.id));

  return (
    <ErrorBoundary>
      <div className="flex min-h-screen flex-col bg-[#FAF8F4] text-[#1F2421]">
        <Header route={route} onNavigate={navigate} user={userProfile} />

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-[#1E4D3B] bg-[#1E4D3B] px-4 py-3 text-sm text-white shadow-lg"
          >
            {toast}
          </div>
        )}

        <div className="flex-1">
          {route === 'home' && (
            <HomeView
              pets={pets}
              shelters={shelters}
              guides={guides}
              freshnessConfig={freshnessConfig}
              savedPetIds={savedPetIds}
              onToggleSave={handleToggleSave}
              onSelectPet={(pet) => {
                setSelectedPetId(pet.id);
                navigate('pet');
              }}
              onSearchDirectory={(q, sp) => {
                if (typeof window !== 'undefined') {
                  const seedParams = new URLSearchParams();
                  if (q.trim()) seedParams.set('q', q.trim());
                  if (sp && sp !== 'all') seedParams.set('species', sp);
                  const nextState = parseDirectoryState(seedParams.toString());
                  const nextUrl = buildDirectoryUrl(
                    { pathname: window.location.pathname, search: window.location.search, hash: '#directory' },
                    nextState
                  );
                  window.history.replaceState(null, '', nextUrl);
                }
                navigate('directory');
              }}
              onNavigate={navigate}
              onSelectShelter={(id) => {
                setSelectedShelterId(id);
                navigate('shelters');
              }}
              onSelectGuide={(id) => {
                setSelectedGuideId(id);
                navigate('guides');
              }}
            />
          )}

          {route === 'directory' && (
            <DirectoryView
              pets={pets}
              shelters={shelters}
              freshnessConfig={freshnessConfig}
              integrationStatus={integrationStatus}
              savedPetIds={savedPetIds}
              comparePetIds={comparePetIds}
              loading={catalogLoading}
              error={catalogError}
              onRetry={loadPublicCatalog}
              onToggleSave={handleToggleSave}
              onToggleCompare={handleToggleCompare}
              onOpenCompare={() => setCompareModalOpen(true)}
              onSelectPet={(pet) => {
                setSelectedPetId(pet.id);
                navigate('pet');
              }}
              onSaveSearch={handleSaveSearch}
              isSignedIn={Boolean(firebaseUser?.emailVerified)}
              onPromptSignIn={() => navigate('account')}
            />
          )}

          {route === 'pet' && activePet && (
            <PetDetailView
              pet={activePet}
              shelter={activePetShelter}
              freshnessConfig={freshnessConfig}
              isSaved={savedPetIds.has(activePet.id)}
              isCompared={comparePetIds.includes(activePet.id)}
              compareFull={comparePetIds.length >= 3}
              hasActiveInquiry={Boolean(
                firebaseUser && hasActiveDuplicateInquiry(inquiries, firebaseUser.uid, activePet.id)
              )}
              onBack={() => navigate('directory')}
              onToggleSave={handleToggleSave}
              onToggleCompare={handleToggleCompare}
              onOpenInquiry={(pet) => setInquiryPet(pet)}
              onOpenReport={(pet) => setReportPet(pet)}
              onSelectShelter={(id) => {
                setSelectedShelterId(id);
                navigate('shelters');
              }}
            />
          )}

          {route === 'pet' && !activePet && (
            <main className="mx-auto max-w-2xl px-4 py-16 text-center">
              <h1 className="font-display text-3xl font-semibold">Pet listing not found</h1>
              <button
                type="button"
                onClick={() => navigate('directory')}
                className="mt-5 rounded-lg bg-[#1E4D3B] px-5 py-2.5 text-sm font-medium text-white"
              >
                Browse adoption directory
              </button>
            </main>
          )}

          {route === 'shelters' && (
            <SheltersView
              shelters={shelters}
              pets={pets}
              freshnessConfig={freshnessConfig}
              selectedShelterId={selectedShelterId}
              onSelectShelter={setSelectedShelterId}
              onSelectPet={(pet) => {
                setSelectedPetId(pet.id);
                navigate('pet');
              }}
            />
          )}

          {route === 'guides' && (
            <CareGuidesView guides={guides} initialGuideId={selectedGuideId} />
          )}

          {route === 'match' && (
            <MatchAndReadinessView
              pets={pets}
              initialPreferences={userProfile?.preferences}
              onSavePreferences={handleSavePreferences}
              isSignedIn={Boolean(firebaseUser?.emailVerified)}
              onSelectPet={(pet) => {
                setSelectedPetId(pet.id);
                navigate('pet');
              }}
              onOpenDirectory={() => navigate('directory')}
            />
          )}

          {route === 'account' && (
            <AccountView
              user={userProfile}
              emailVerified={Boolean(firebaseUser?.emailVerified)}
              authReady={authReady}
              integrationStatus={integrationStatus}
              pets={pets}
              savedPetIds={savedPetIds}
              savedSearches={savedSearches}
              myInquiries={inquiries.filter((i) => i.applicantUid === firebaseUser?.uid)}
              onSignInGoogle={async () => {
                await signInWithPopup(auth, googleProvider);
              }}
              onSignInEmail={async (email, password) => {
                await signInWithEmailAndPassword(auth, email, password);
              }}
              onSignUpEmail={async (email, password, displayName) => {
                const cred = await createUserWithEmailAndPassword(auth, email, password);
                await updateProfile(cred.user, { displayName });
                await sendEmailVerification(cred.user);
              }}
              onPasswordReset={async (email) => {
                await sendPasswordResetEmail(auth, email);
              }}
              onResendVerification={async () => {
                if (!firebaseUser) throw new Error('Please sign in first.');
                await sendEmailVerification(firebaseUser);
              }}
              onRefreshAuth={async () => {
                if (!auth.currentUser) return;
                await reload(auth.currentUser);
                setFirebaseUser(auth.currentUser);
              }}
              onSignOut={async () => {
                await signOut(auth);
                showToast('Signed out.');
              }}
              onUpdateProfile={handleUpdateProfile}
              onToggleSave={handleToggleSave}
              onSelectPet={(pet) => {
                setSelectedPetId(pet.id);
                navigate('pet');
              }}
              onToggleSearchNotify={async (search) => {
                const path = `savedSearches/${search.id}`;
                try {
                  await updateDoc(doc(db, 'savedSearches', search.id), {
                    notifyEnabled: !search.notifyEnabled,
                  });
                  setSavedSearches((prev) =>
                    prev.map((s) => (s.id === search.id ? { ...s, notifyEnabled: !s.notifyEnabled } : s))
                  );
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, path);
                }
              }}
              onDeleteSearch={async (searchId) => {
                const path = `savedSearches/${searchId}`;
                try {
                  await deleteDoc(doc(db, 'savedSearches', searchId));
                  setSavedSearches((prev) => prev.filter((s) => s.id !== searchId));
                } catch (err) {
                  handleFirestoreError(err, OperationType.DELETE, path);
                }
              }}
              onCloseInquiry={async (inq) => {
                const path = `inquiries/${inq.id}`;
                const nextHist = [
                  ...(inq.statusHistory ?? []),
                  { status: 'closed' as InquiryStatus, at: new Date().toISOString(), note: 'Closed by applicant' },
                ];
                try {
                  await updateDoc(doc(db, 'inquiries', inq.id), {
                    status: 'closed',
                    statusHistory: nextHist,
                    updatedAt: serverTimestamp(),
                  });
                  setInquiries((prev) =>
                    prev.map((i) => (i.id === inq.id ? { ...i, status: 'closed', statusHistory: nextHist } : i))
                  );
                  showToast(`Closed inquiry for ${inq.petName}.`);
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, path);
                }
              }}
              onNavigate={navigate}
            />
          )}

          {route === 'shelter_portal' && (
            <ShelterPortalView
              user={userProfile}
              shelters={shelters}
              pets={pets}
              inquiries={inquiries}
              internalNotesByInquiry={internalNotesByInquiry}
              members={shelterMembers}
              freshnessConfig={freshnessConfig}
              integrationStatus={integrationStatus}
              onPromptSignIn={() => navigate('account')}
              onCreateShelter={async (data) => {
                if (!firebaseUser?.emailVerified) throw new Error('Please verify your email first.');
                const id = makeSafeId('shelter');
                const path = `shelters/${id}`;
                const nowIso = new Date().toISOString();
                const payload: Shelter = {
                  id,
                  name: data.name || 'New Shelter',
                  city: data.city || '',
                  state: data.state || '',
                  postalCode: data.postalCode || '',
                  contactEmail: data.contactEmail || firebaseUser.email || '',
                  verificationStatus: 'unverified',
                  ownerUid: firebaseUser.uid,
                  isSampleData: false,
                  createdAt: nowIso,
                  updatedAt: nowIso,
                };
                try {
                  await setDoc(doc(db, 'shelters', id), {
                    ...payload,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  await setDoc(doc(db, 'shelters', id, 'members', firebaseUser.uid), {
                    uid: firebaseUser.uid,
                    email: firebaseUser.email || '',
                    displayName: userProfile?.displayName || 'Owner',
                    memberRole: 'owner',
                    status: 'active',
                    createdAt: serverTimestamp(),
                  });
                  setShelters((prev) => [payload, ...prev]);
                  setUserProfile((prev) => (prev ? { ...prev, shelterId: id } : prev));
                } catch (err) {
                  handleFirestoreError(err, OperationType.CREATE, path);
                }
              }}
              onUpdateShelter={async (shelterId, patch) => {
                const path = `shelters/${shelterId}`;
                try {
                  await updateDoc(doc(db, 'shelters', shelterId), {
                    ...patch,
                    updatedAt: serverTimestamp(),
                  });
                  setShelters((prev) =>
                    prev.map((s) => (s.id === shelterId ? { ...s, ...patch } : s))
                  );
                  showToast('Organization profile updated.');
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, path);
                }
              }}
              onRequestVerification={async (shelterId) => {
                const path = `shelters/${shelterId}`;
                try {
                  await updateDoc(doc(db, 'shelters', shelterId), {
                    verificationStatus: 'pending',
                    updatedAt: serverTimestamp(),
                  });
                  setShelters((prev) =>
                    prev.map((s) => (s.id === shelterId ? { ...s, verificationStatus: 'pending' } : s))
                  );
                  showToast('Verification request submitted for administrator review.');
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, path);
                }
              }}
              onSavePet={async (petData) => {
                const id = petData.id || makeSafeId('pet');
                const path = `pets/${id}`;
                const nowIso = new Date().toISOString();
                try {
                  if (petData.id) {
                    const { id: _id, createdAt: _c, ...rest } = petData;
                    await updateDoc(doc(db, 'pets', id), {
                      ...rest,
                      lastConfirmedAt: serverTimestamp(),
                      updatedAt: serverTimestamp(),
                    });
                    setPets((prev) =>
                      prev.map((p) => (p.id === id ? { ...p, ...rest, lastConfirmedAt: nowIso, updatedAt: nowIso } : p))
                    );
                  } else {
                    const fullPet: PetListing = {
                      ...(petData as PetListing),
                      id,
                      photos: petData.photos ?? [],
                      isSampleData: false,
                      viewCount: 0,
                      saveCount: 0,
                      lastConfirmedAt: nowIso,
                      createdAt: nowIso,
                      updatedAt: nowIso,
                    };
                    await setDoc(doc(db, 'pets', id), {
                      ...fullPet,
                      lastConfirmedAt: serverTimestamp(),
                      createdAt: serverTimestamp(),
                      updatedAt: serverTimestamp(),
                    });
                    setPets((prev) => [fullPet, ...prev]);
                  }
                  showToast(`Saved ${petData.name} and confirmed listing is current.`);
                } catch (err) {
                  handleFirestoreError(err, petData.id ? OperationType.UPDATE : OperationType.CREATE, path);
                }
              }}
              onConfirmPetCurrent={async (pet) => {
                const path = `pets/${pet.id}`;
                const nowIso = new Date().toISOString();
                try {
                  await updateDoc(doc(db, 'pets', pet.id), {
                    lastConfirmedAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  setPets((prev) =>
                    prev.map((p) => (p.id === pet.id ? { ...p, lastConfirmedAt: nowIso, updatedAt: nowIso } : p))
                  );
                  showToast(`${pet.name} confirmed as current.`);
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, path);
                }
              }}
              onUpdateInquiryStatus={async (inq, status, note) => {
                const path = `inquiries/${inq.id}`;
                const nextHist = [
                  ...(inq.statusHistory ?? []),
                  { status, at: new Date().toISOString(), note, by: userProfile?.displayName },
                ];
                try {
                  await updateDoc(doc(db, 'inquiries', inq.id), {
                    status,
                    statusHistory: nextHist,
                    updatedAt: serverTimestamp(),
                  });
                  setInquiries((prev) =>
                    prev.map((i) => (i.id === inq.id ? { ...i, status, statusHistory: nextHist } : i))
                  );
                  showToast(`Updated inquiry status to ${status.replace('_', ' ')}.`);
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, path);
                }
              }}
              onAddInternalNote={async (inq, body) => {
                if (!firebaseUser) return;
                const noteId = makeSafeId('note');
                const path = `inquiries/${inq.id}/internalNotes/${noteId}`;
                try {
                  await setDoc(doc(db, 'inquiries', inq.id, 'internalNotes', noteId), {
                    authorUid: firebaseUser.uid,
                    authorName: userProfile?.displayName || 'Staff',
                    shelterId: inq.shelterId,
                    body,
                    createdAt: serverTimestamp(),
                  });
                  setInternalNotesByInquiry((prev) => ({
                    ...prev,
                    [inq.id]: [
                      ...(prev[inq.id] ?? []),
                      {
                        id: noteId,
                        authorUid: firebaseUser.uid,
                        authorName: userProfile?.displayName || 'Staff',
                        shelterId: inq.shelterId,
                        body,
                        createdAt: new Date().toISOString(),
                      },
                    ],
                  }));
                  showToast('Private staff note added.');
                } catch (err) {
                  handleFirestoreError(err, OperationType.CREATE, path);
                }
              }}
              onInviteMember={async (shelterId, email, memberRole) => {
                const inviteId = makeSafeId('invite');
                const path = `shelters/${shelterId}/members/${inviteId}`;
                try {
                  await setDoc(doc(db, 'shelters', shelterId, 'members', inviteId), {
                    uid: inviteId,
                    email,
                    memberRole,
                    status: 'invited',
                    createdAt: serverTimestamp(),
                  });
                  setShelterMembers((prev) => [
                    ...prev,
                    { uid: inviteId, email, memberRole, status: 'invited', createdAt: new Date().toISOString() },
                  ]);
                } catch (err) {
                  handleFirestoreError(err, OperationType.CREATE, path);
                }
              }}
            />
          )}

          {route === 'admin' && (
            <AdminPortalView
              user={userProfile}
              shelters={shelters}
              pets={pets}
              guides={guides}
              reports={reports}
              auditEvents={auditEvents}
              onPromptSignIn={() => navigate('account')}
              onVerifyShelter={async (shelter, status, reason) => {
                const path = `shelters/${shelter.id}`;
                try {
                  await updateDoc(doc(db, 'shelters', shelter.id), {
                    verificationStatus: status,
                    verificationReason: reason,
                    updatedAt: serverTimestamp(),
                  });
                  setShelters((prev) =>
                    prev.map((s) =>
                      s.id === shelter.id
                        ? { ...s, verificationStatus: status, verificationReason: reason }
                        : s
                    )
                  );
                  await recordAudit(`shelter_${status}`, 'shelter', shelter.id, `${shelter.name}: ${reason}`);
                  showToast(`${shelter.name} marked ${status}.`);
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, path);
                }
              }}
              onModeratePet={async (pet, state) => {
                const path = `pets/${pet.id}`;
                try {
                  await updateDoc(doc(db, 'pets', pet.id), {
                    publicationState: state,
                    updatedAt: serverTimestamp(),
                  });
                  setPets((prev) =>
                    prev.map((p) => (p.id === pet.id ? { ...p, publicationState: state } : p))
                  );
                  await recordAudit(`pet_${state}`, 'pet', pet.id, `${pet.name} set to ${state}.`);
                  showToast(`${pet.name} updated to ${state}.`);
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, path);
                }
              }}
              onModerateGuide={async (guide, status) => {
                const path = `guides/${guide.id}`;
                try {
                  await updateDoc(doc(db, 'guides', guide.id), { status });
                  setGuides((prev) =>
                    prev.map((g) => (g.id === guide.id ? { ...g, status } : g))
                  );
                  await recordAudit(`guide_${status}`, 'guide', guide.id, `${guide.title} set to ${status}.`);
                  showToast(`Guide updated to ${status}.`);
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, path);
                }
              }}
              onResolveReport={async (report, status, note) => {
                const path = `reports/${report.id}`;
                try {
                  await updateDoc(doc(db, 'reports', report.id), {
                    status,
                    resolutionNote: note,
                  });
                  setReports((prev) =>
                    prev.map((r) => (r.id === report.id ? { ...r, status, resolutionNote: note } : r))
                  );
                  await recordAudit(`report_${status}`, 'report', report.id, `${report.targetType} ${report.targetId}: ${note}`);
                  showToast(`Report marked ${status}.`);
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, path);
                }
              }}
              onSeedSampleData={handleSeedSampleData}
              onRemoveSampleData={handleRemoveSampleData}
            />
          )}

          {route === 'about' && <AboutView />}
          {route === 'privacy' && <PrivacyView />}
          {route === 'terms' && <TermsView />}
          {route === 'report' && (
            <ReportContactView
              isSignedIn={Boolean(firebaseUser?.emailVerified)}
              onPromptSignIn={() => navigate('account')}
              onSubmitReport={handleSubmitReport}
            />
          )}
          {route === 'setup' && <SetupGuideView status={integrationStatus} />}
        </div>

        <Footer onNavigate={navigate} />

        <InquiryModal
          pet={inquiryPet}
          user={userProfile}
          open={Boolean(inquiryPet)}
          onClose={() => setInquiryPet(null)}
          onSubmit={handleSubmitInquiry}
          onPromptSignIn={() => navigate('account')}
        />

        <ReportModal
          pet={reportPet}
          open={Boolean(reportPet)}
          onClose={() => setReportPet(null)}
          isSignedIn={Boolean(firebaseUser?.emailVerified)}
          onPromptSignIn={() => navigate('account')}
          onSubmit={handleSubmitReport}
        />

        <ComparePetsModal
          pets={comparedPets}
          open={compareModalOpen}
          onClose={() => setCompareModalOpen(false)}
          onRemove={(id) => setComparePetIds((prev) => prev.filter((x) => x !== id))}
          onSelectPet={(pet) => {
            setSelectedPetId(pet.id);
            navigate('pet');
          }}
        />
      </div>
    </ErrorBoundary>
  );
}
