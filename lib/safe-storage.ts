/** Browser-local preferences are optional; they must never block public discovery. */
export function readStoredIds(key: string): number[] {
  try {
    if (typeof window === "undefined") return [];
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is number => Number.isSafeInteger(id) && id > 0)
      : [];
  } catch {
    return [];
  }
}

export function readStoredCount(key: string): number {
  try {
    if (typeof window === "undefined") return 0;
    const raw = window.localStorage.getItem(key);
    if (raw === null || raw.trim() === "") return 0;
    const value = Number(raw);
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function writeStoredValue(key: string, value: string): boolean {
  try {
    if (typeof window === "undefined") return false;
    window.localStorage.setItem(key, value);
    return window.localStorage.getItem(key) === value;
  } catch {
    return false;
  }
}

/** Update only on explicit interaction; refuse to overwrite unreadable preferences. */
export function toggleStoredId(key: string, id: number): { ids: number[]; added: boolean } | null {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(value => Number.isSafeInteger(value) && value > 0)) return null;
    const added = !parsed.includes(id);
    const ids: number[] = added ? [...parsed, id] : parsed.filter(value => value !== id);
    // Reject a changed snapshot before writing; this is not an atomic cross-tab lock.
    if (window.localStorage.getItem(key) !== raw) return null;
    if (!writeStoredValue(key, JSON.stringify(ids))) return null;
    return { ids, added };
  } catch {
    return null;
  }
}
