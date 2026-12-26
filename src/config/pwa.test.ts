import { describe, expect, it } from 'vitest';
import { pwaWorkbox } from './pwa';

const raw = 'https://raw.githubusercontent.com';
const sprites = `${raw}/PokeAPI/sprites/master/sprites`;
const match = (href: string) =>
  pwaWorkbox.runtimeCaching.find(({ urlPattern }) => urlPattern({ url: new URL(href) }));

describe('Workbox image routes', () => {
  it.each(['1.gif', 'shiny/10100.gif'])('keeps animated sprites separate for %s', (file) => {
    expect(match(`${sprites}/pokemon/other/showdown/${file}`)?.options).toMatchObject({
      cacheName: 'species-gifs',
      expiration: { maxEntries: 60 },
      cacheableResponse: { statuses: [200] },
    });
  });
  it.each(['1.webp', 'shiny/25.webp'])('bounds local thumbnail storage for %s', (file) => {
    const path = `/sprites/pokemon/official-artwork/v1/${file}`;
    expect(match(`${location.origin}${path}`)?.options).toMatchObject({
      cacheName: 'catalog-thumbnails',
      expiration: { maxEntries: 180 },
      cacheableResponse: { statuses: [200] },
    });
    expect(match(`https://example.org${path}`)).toBeUndefined();
  });
  it.each(['1.png', 'shiny/25.png?v=2'])('isolates official artwork %s', (file) => {
    expect(match(`${sprites}/pokemon/other/official-artwork/${file}`)).toMatchObject({
      handler: 'CacheFirst',
      options: {
        cacheName: 'pokeapi-artwork',
        expiration: { maxEntries: 60 },
        fetchOptions: { mode: 'cors', credentials: 'omit' },
        cacheableResponse: { statuses: [200] },
      },
    });
  });

  it.each(['pokemon/1.png', 'pokemon/shiny/1.png', 'items/potion.png'])(
    'keeps %s in the existing sprite cache',
    (file) => {
      expect(match(`${sprites}/${file}`)?.options).toMatchObject({
        cacheName: 'pokeapi-sprites',
        expiration: { maxEntries: 800 },
        fetchOptions: { mode: 'cors', credentials: 'omit' },
        cacheableResponse: { statuses: [200] },
      });
    }
  );

  it('caches only successful CORS responses for walker images', () => {
    expect(match(`${raw}/pack/media/1_8fps.gif`)?.options).toMatchObject({
      cacheName: 'walkers-sprites',
      fetchOptions: { mode: 'cors', credentials: 'omit' },
      cacheableResponse: { statuses: [200] },
    });
  });

  it('leaves unrelated sources alone', () => {
    expect(match(`${raw}/other/PokeAPI/sprites/1.png`)).toBeUndefined();
    expect(match('https://example.org/PokeAPI/sprites/1.png')).toBeUndefined();
  });
});
