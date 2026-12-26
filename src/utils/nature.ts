import { NATURES } from '../constants';

const natureNames = new Map(Object.keys(NATURES).map((name) => [name.toLowerCase(), name]));

export function matchNature(name: string) {
  return natureNames.get(name.trim().toLowerCase());
}
