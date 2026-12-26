/** Keep insertion order, and prefer the remote record on equal timestamps. */
export function mergeByIdLWW<T extends { id: string; updatedAt: number }>(
  localArr: T[],
  remoteArr: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of localArr) {
    map.set(item.id, item);
  }
  for (const item of remoteArr) {
    const existing = map.get(item.id);
    if (!existing || item.updatedAt >= existing.updatedAt) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}
