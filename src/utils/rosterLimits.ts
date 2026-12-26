// Older saves may contain more than the editor's four slots. Keep all entries
// that the backup format can round-trip, and never truncate an incoming link.
export const isRosterList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length <= 32 && value.every((entry) => typeof entry === 'string');

export function hasSupportedMoves(value: unknown) {
  return (
    !value ||
    typeof value !== 'object' ||
    !('selectedMoves' in value) ||
    value.selectedMoves === undefined ||
    isRosterList(value.selectedMoves)
  );
}
