export type UserRole = 'adopter' | 'shelter_staff' | 'admin';

export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export type Species = 'dog' | 'cat' | 'rabbit' | 'small_animal' | 'bird';
export type AgeGroup = 'baby' | 'young' | 'adult' | 'senior';
export type PetSize = 'small' | 'medium' | 'large' | 'extra_large';
export type PetSex = 'female' | 'male' | 'unknown';
export type EnergyLevel = 'calm' | 'moderate' | 'active';
export type Compatibility = 'yes' | 'no' | 'unknown';

export type PublicationState = 'draft' | 'published' | 'archived' | 'flagged';
export type AvailabilityStatus = 'available' | 'pending' | 'adopted' | 'on_hold' | 'unknown';

export type InquiryStatus =
  | 'submitted'
  | 'under_review'
  | 'follow_up_needed'
  | 'approved'
  | 'declined'
  | 'closed';

export type GuideCategory =
  | 'getting_started'
  | 'nutrition'
  | 'training'
  | 'health'
  | 'adoption_preparation'
  | 'post_adoption';

export type ReportReason =
  | 'inaccurate'
  | 'outdated'
  | 'suspected_scam'
  | 'abusive'
  | 'privacy_concern'
  | 'other';

export type ReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';

export type FreshnessState = 'fresh' | 'needs_confirmation' | 'expired_archived';

export interface PetPhoto {
  url: string;
  alt: string;
  isPrimary?: boolean;
  storagePath?: string;
  storageMode?: 'firebase_storage' | 'local_dev';
}

export interface AdopterPreferences {
  postalCode?: string;
  housingType?: 'house' | 'apartment' | 'townhouse' | 'other';
  hasYard?: boolean;
  hasChildren?: boolean;
  hasDogs?: boolean;
  hasCats?: boolean;
  experienceLevel?: 'first_time' | 'some_experience' | 'experienced';
  activityLevel?: 'calm' | 'moderate' | 'active';
  preferredSpecies?: Species[];
  preferredSizes?: PetSize[];
  preferredAges?: AgeGroup[];
  openToSpecialCare?: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  city?: string;
  postalCode?: string;
  role: UserRole;
  shelterId?: string;
  savedPetsPrivate: boolean;
  profileVisibleToSheltersOnly: boolean;
  emailNotificationsEnabled: boolean;
  searchAlertsEnabled: boolean;
  reconfirmationRemindersEnabled?: boolean;
  preferences?: AdopterPreferences;
  createdAt: string;
  updatedAt: string;
}

export interface Shelter {
  id: string;
  name: string;
  slug?: string;
  city: string;
  state: string;
  postalCode: string;
  publicAddress?: string;
  isAddressPublic?: boolean;
  serviceArea?: string;
  contactEmail: string;
  contactPhone?: string;
  website?: string;
  mission?: string;
  adoptionProcess?: string;
  typicalResponseTime?: string;
  feeSummary?: string;
  requiredDocuments?: string;
  verificationStatus: VerificationStatus;
  verificationReason?: string;
  ownerUid: string;
  isSampleData: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ShelterMember {
  uid: string;
  email: string;
  displayName?: string;
  memberRole: 'owner' | 'manager' | 'coordinator';
  status: 'active' | 'invited' | 'revoked';
  createdAt: string;
}

export interface PetListing {
  id: string;
  shelterId: string;
  shelterName: string;
  name: string;
  species: Species;
  breed: string;
  ageGroup: AgeGroup;
  ageMonths?: number;
  size: PetSize;
  sex: PetSex;
  city: string;
  state: string;
  postalCode: string;
  energyLevel?: EnergyLevel;
  goodWithChildren?: Compatibility;
  goodWithDogs?: Compatibility;
  goodWithCats?: Compatibility;
  specialCareNeeded?: boolean;
  experiencedAdopterPreferred?: boolean;
  temperament?: string;
  careNeeds?: string;
  compatibilityNotes?: string;
  adoptionRequirements?: string;
  adoptionFee?: number;
  photos: PetPhoto[];
  publicationState: PublicationState;
  availabilityStatus: AvailabilityStatus;
  viewCount?: number;
  saveCount?: number;
  isSampleData: boolean;
  lastConfirmedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavedPet {
  id: string;
  userId: string;
  petId: string;
  petName?: string;
  createdAt: string;
}

export interface SavedSearch {
  id: string;
  userId: string;
  label: string;
  species?: string;
  size?: string;
  ageGroup?: string;
  postalCode?: string;
  notifyEnabled: boolean;
  createdAt: string;
}

export interface InquiryStatusEntry {
  status: InquiryStatus;
  at: string;
  note?: string;
  by?: string;
}

export interface AdoptionInquiry {
  id: string;
  petId: string;
  petName: string;
  shelterId: string;
  shelterName?: string;
  applicantUid: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone?: string;
  housingType: 'house' | 'apartment' | 'townhouse' | 'other';
  householdSummary: string;
  petExperience?: string;
  message: string;
  consentToShare: boolean;
  status: InquiryStatus;
  statusHistory?: InquiryStatusEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface InternalNote {
  id: string;
  authorUid: string;
  authorName: string;
  shelterId: string;
  body: string;
  createdAt: string;
}

export interface GuideSection {
  heading: string;
  body: string;
}

export interface CareGuide {
  id: string;
  title: string;
  category: GuideCategory;
  summary: string;
  authorOrOrg: string;
  readTimeMinutes?: number;
  status: 'draft' | 'published' | 'archived';
  lastReviewedAt: string;
  isSampleData: boolean;
  sections?: GuideSection[];
}

export interface ModerationReport {
  id: string;
  targetType: 'pet' | 'shelter' | 'guide' | 'user';
  targetId: string;
  reason: ReportReason;
  details: string;
  reporterUid?: string;
  status: ReportStatus;
  resolutionNote?: string;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  actorUid: string;
  actorEmail?: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface FreshnessConfig {
  staleAfterDays: number;
  archiveAfterDays: number;
}

export interface IntegrationStatus {
  emailConfigured: boolean;
  emailProvider?: string;
  mapsConfigured: boolean;
  storageMode: 'firebase_storage' | 'cloud' | 'local_dev';
  storageBucket?: string;
  authNote: string;
  staleAfterDays: number;
  archiveAfterDays: number;
}
