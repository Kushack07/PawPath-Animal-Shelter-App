export const READINESS_CHECKLIST_STORAGE_KEY = 'pawpath:readiness-checklist:v1';

export interface ReadinessChecklistItem {
  id: string;
  title: string;
  detail: string;
}

export type CheckedChecklistMap = Record<string, boolean>;

export interface ChecklistProgress {
  completed: number;
  total: number;
  percent: number;
}

export function parseStoredChecklist(
  raw: string | null | undefined,
  validIds: ReadonlySet<string>
): CheckedChecklistMap {
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: CheckedChecklistMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (validIds.has(key) && value === true) {
        result[key] = true;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function getChecklistProgress(
  items: readonly Pick<ReadinessChecklistItem, 'id'>[],
  checkedItems: CheckedChecklistMap
): ChecklistProgress {
  const total = items.length;
  if (total === 0) return { completed: 0, total: 0, percent: 0 };
  const completed = items.filter((item) => checkedItems[item.id] === true).length;
  return {
    completed,
    total,
    percent: Math.round((completed / total) * 100),
  };
}

export function serializeChecklistSummary(
  items: readonly ReadinessChecklistItem[],
  checkedItems: CheckedChecklistMap
): string {
  const { completed, total, percent } = getChecklistProgress(items, checkedItems);
  const lines = [
    'PawPath Adoption Readiness Checklist',
    `Progress: ${completed} of ${total} checked (${percent}%)`,
    '',
    ...items.map((item) => {
      const mark = checkedItems[item.id] === true ? '[x]' : '[ ]';
      return `${mark} ${item.title} — ${item.detail}`;
    }),
  ];
  return lines.join('\n');
}

export function loadStoredChecklist(
  storage: Pick<Storage, 'getItem'> | null | undefined,
  validIds: ReadonlySet<string>,
  key: string = READINESS_CHECKLIST_STORAGE_KEY
): CheckedChecklistMap {
  if (!storage) return {};
  try {
    return parseStoredChecklist(storage.getItem(key), validIds);
  } catch {
    return {};
  }
}

export function saveStoredChecklist(
  storage: Pick<Storage, 'setItem' | 'removeItem'> | null | undefined,
  checkedItems: CheckedChecklistMap,
  validIds: ReadonlySet<string>,
  key: string = READINESS_CHECKLIST_STORAGE_KEY
): void {
  if (!storage) return;
  try {
    const cleaned: CheckedChecklistMap = {};
    for (const id of validIds) {
      if (checkedItems[id] === true) {
        cleaned[id] = true;
      }
    }
    if (Object.keys(cleaned).length === 0) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, JSON.stringify(cleaned));
    }
  } catch {
    // Ignore storage quota or private-mode restrictions gracefully.
  }
}
