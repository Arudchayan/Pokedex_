import { beforeEach, describe, expect, it } from 'vitest';
import { resolveEntryForSpecies, spriteUrlFor } from './walkersPack';
import {
  DEFAULT_WALKERS_SETTINGS,
  loadWalkersSettings,
  saveWalkersSettings,
} from './walkersSettings';

describe('walkersSettings', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts with three small click-through random walkers without writing preferences', () => {
    expect(loadWalkersSettings()).toMatchObject({
      enabled: true,
      count: 3,
      interactive: false,
      spriteSizePx: 48,
      placement: 'bottom',
      rosterMode: 'random',
    });
    expect(localStorage.getItem('pokedex_walkers_settings_v1')).toBeNull();
  });

  it('retains legacy defaults, explicit off and zero counts', () => {
    const key = 'pokedex_walkers_settings_v1';
    localStorage.setItem(key, JSON.stringify({ enabled: false }));
    expect(loadWalkersSettings()).toMatchObject({ enabled: false, count: 2, interactive: true });
    const saved = { enabled: true, count: 0, rosterMode: 'choose', chosenSpecies: ['eevee'] };
    localStorage.setItem(key, JSON.stringify(saved));
    expect(loadWalkersSettings()).toMatchObject(saved);
  });

  it.each(['idle', 'walk'] as const)(
    'resolves the missing Caterpie %s file for the default pack',
    (animation) => {
      const entry = resolveEntryForSpecies('caterpie')!;
      const base = DEFAULT_WALKERS_SETTINGS.assetBaseUrl;
      const path = `media/gen1/caterpie/default_${animation}_8fps.gif`;
      expect(spriteUrlFor(base, entry, animation)).toBe(
        `https://raw.githubusercontent.com/Arudchayan/vscode-pokemon/f0dfeb2aa6e307b9bddcb03e330fdeeef9c3f412/${path}`
      );
      expect(spriteUrlFor(base + '/custom', entry, animation)).toBe(`${base}/custom/${path}`);
      expect(spriteUrlFor(base, resolveEntryForSpecies('mudkip')!, animation)).toBe(
        `${base}/media/gen3/mudkip/default_${animation}_8fps.gif`
      );
    }
  );

  it('keeps legacy walkers at the bottom until the user chooses a separate strip', () => {
    const key = 'pokedex_walkers_settings_v1';
    const legacy = { enabled: true, count: 5, spriteSizePx: 96, chosenSpecies: ['mudkip'] };
    localStorage.setItem(key, JSON.stringify(legacy));
    const settings = loadWalkersSettings();
    expect(settings).toMatchObject({ ...legacy, placement: 'bottom' });
    saveWalkersSettings({ ...settings, placement: 'catalog' });
    expect(loadWalkersSettings()).toMatchObject({ ...legacy, placement: 'catalog' });
    localStorage.setItem(key, JSON.stringify({ ...legacy, placement: 'bad' }));
    expect(loadWalkersSettings()).toMatchObject({ ...legacy, placement: 'bottom' });
  });

  it('falls back to default asset host for untrusted URLs', () => {
    localStorage.setItem(
      'pokedex_walkers_settings_v1',
      JSON.stringify({
        assetBaseUrl: 'https://evil.example.com/assets',
      })
    );

    const settings = loadWalkersSettings();
    expect(settings.assetBaseUrl).toBe(DEFAULT_WALKERS_SETTINGS.assetBaseUrl);
  });

  it('clamps count to max range', () => {
    localStorage.setItem(
      'pokedex_walkers_settings_v1',
      JSON.stringify({
        count: 999,
      })
    );

    const settings = loadWalkersSettings();
    expect(settings.count).toBe(24);
  });

  it('sanitizes chosen species values', () => {
    localStorage.setItem(
      'pokedex_walkers_settings_v1',
      JSON.stringify({
        chosenSpecies: ['pikachu', 'Pikachu', '  eevee ', 'x<script>', 'mr mime'],
      })
    );

    const settings = loadWalkersSettings();
    expect(settings.chosenSpecies).toEqual(['pikachu', 'eevee']);
  });

  it('sanitizes and persists settings through save', () => {
    saveWalkersSettings({
      ...DEFAULT_WALKERS_SETTINGS,
      assetBaseUrl: 'http://raw.githubusercontent.com/Arudchayan/vscode-pokemon/main',
      count: 999,
      chosenSpecies: ['bulbasaur', 'x<script>'],
    });

    const saved = loadWalkersSettings();
    expect(saved.assetBaseUrl).toBe(DEFAULT_WALKERS_SETTINGS.assetBaseUrl);
    expect(saved.count).toBe(24);
    expect(saved.chosenSpecies).toEqual(['bulbasaur']);
  });
});
