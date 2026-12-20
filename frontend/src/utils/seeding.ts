import type { CareGuide, PetListing, Shelter } from '../types';

export type SeedCollectionName = 'shelters' | 'pets' | 'guides';

export interface SeedItem<T> {
  collection: SeedCollectionName;
  id: string;
  data: T;
}

export interface SeedStoreAdapter {
  existsAndMeta: (collection: SeedCollectionName, id: string) => Promise<{ exists: boolean; isSampleData?: boolean }>;
  write: (collection: SeedCollectionName, id: string, data: unknown) => Promise<void>;
  remove: (collection: SeedCollectionName, id: string) => Promise<void>;
}

export interface SeedProgress {
  phase: 'seeding' | 'removing';
  current: number;
  total: number;
  label: string;
}

export interface SeedSummary {
  created: number;
  alreadyPresent: number;
  skippedReal: number;
  totalChecked: number;
  details: string[];
}

export interface RemoveSampleSummary {
  removed: number;
  notFound: number;
  protectedReal: number;
  totalChecked: number;
  details: string[];
}

export function buildSampleSeedPlan(
  shelters: Shelter[],
  pets: PetListing[],
  guides: CareGuide[]
): Array<SeedItem<Shelter | PetListing | CareGuide>> {
  const items: Array<SeedItem<Shelter | PetListing | CareGuide>> = [];
  for (const s of shelters) {
    items.push({ collection: 'shelters', id: s.id, data: { ...s, isSampleData: true } });
  }
  for (const p of pets) {
    items.push({ collection: 'pets', id: p.id, data: { ...p, isSampleData: true } });
  }
  for (const g of guides) {
    items.push({ collection: 'guides', id: g.id, data: { ...g, isSampleData: true } });
  }
  return items;
}

export async function executeIdempotentSeed(
  adapter: SeedStoreAdapter,
  shelters: Shelter[],
  pets: PetListing[],
  guides: CareGuide[],
  onProgress?: (progress: SeedProgress) => void
): Promise<SeedSummary> {
  const plan = buildSampleSeedPlan(shelters, pets, guides);
  const summary: SeedSummary = {
    created: 0,
    alreadyPresent: 0,
    skippedReal: 0,
    totalChecked: plan.length,
    details: [],
  };

  for (let i = 0; i < plan.length; i++) {
    const item = plan[i];
    const displayLabel =
      'name' in item.data ? item.data.name : 'title' in item.data ? item.data.title : item.id;
    onProgress?.({
      phase: 'seeding',
      current: i + 1,
      total: plan.length,
      label: `Checking ${item.collection}: ${displayLabel}`,
    });

    const meta = await adapter.existsAndMeta(item.collection, item.id);
    if (!meta.exists) {
      await adapter.write(item.collection, item.id, item.data);
      summary.created += 1;
      summary.details.push(`Created sample ${item.collection.slice(0, -1)} "${displayLabel}".`);
    } else if (meta.isSampleData === true) {
      summary.alreadyPresent += 1;
    } else {
      summary.skippedReal += 1;
      summary.details.push(`Protected non-sample ${item.collection.slice(0, -1)} "${item.id}" (not overwritten).`);
    }
  }

  return summary;
}

export async function removeOnlySampleData(
  adapter: SeedStoreAdapter,
  shelters: Shelter[],
  pets: PetListing[],
  guides: CareGuide[],
  onProgress?: (progress: SeedProgress) => void
): Promise<RemoveSampleSummary> {
  // Delete children (pets) and guides before shelters
  const plan: Array<{ collection: SeedCollectionName; id: string; label: string }> = [
    ...pets.map((p) => ({ collection: 'pets' as const, id: p.id, label: p.name })),
    ...guides.map((g) => ({ collection: 'guides' as const, id: g.id, label: g.title })),
    ...shelters.map((s) => ({ collection: 'shelters' as const, id: s.id, label: s.name })),
  ];

  const summary: RemoveSampleSummary = {
    removed: 0,
    notFound: 0,
    protectedReal: 0,
    totalChecked: plan.length,
    details: [],
  };

  for (let i = 0; i < plan.length; i++) {
    const item = plan[i];
    onProgress?.({
      phase: 'removing',
      current: i + 1,
      total: plan.length,
      label: `Inspecting ${item.collection}: ${item.label}`,
    });

    const meta = await adapter.existsAndMeta(item.collection, item.id);
    if (!meta.exists) {
      summary.notFound += 1;
    } else if (meta.isSampleData === true) {
      await adapter.remove(item.collection, item.id);
      summary.removed += 1;
    } else {
      summary.protectedReal += 1;
      summary.details.push(`Kept non-sample ${item.collection.slice(0, -1)} "${item.id}".`);
    }
  }

  return summary;
}
