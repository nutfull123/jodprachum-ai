/** Snapshot helpers preserving the editor's existing 25-entry edit history. */
export function pushUndoSnapshot<T>(stack: T[], snapshot: T): T[] {
  return [...stack.slice(-24), snapshot];
}
export function popSnapshot<T>(stack: T[]): T[] {
  return stack.slice(0, -1);
}
export function appendSnapshot<T>(stack: T[], snapshot: T): T[] {
  return [...stack, snapshot];
}
export function lastSnapshot<T>(stack: T[]): T | undefined {
  return stack[stack.length - 1];
}
