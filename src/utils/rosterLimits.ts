// Older saves may contain more than the editor's four slots. Keep all entries
// that the backup format can round-trip, and never truncate an incoming link.
export const isRosterList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length <= 32 && value.every((entry) => typeof entry === 'string');

const isStatMap = (value: unknown) =>
  value === undefined ||
  (value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length <= 16 &&
    Object.values(value).every(Number.isFinite));

// Numeric species IDs and legacy partial members have no required collections.
export function hasSupportedCollections(value: unknown) {
  if (!value || typeof value !== 'object') return true;
  const member = value as Record<string, unknown>;
  return (
    [member.selectedMoves, member.types, member.abilities].every(
      (list) => list === undefined || isRosterList(list)
    ) &&
    (member.stats === undefined ||
      (Array.isArray(member.stats) &&
        member.stats.length <= 16 &&
        member.stats.every(
          (stat) => typeof stat?.name === 'string' && Number.isFinite(stat.value)
        ))) &&
    isStatMap(member.evs) &&
    isStatMap(member.ivs)
  );
}
