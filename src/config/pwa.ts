import type { ManifestOptions, VitePWAOptions } from 'vite-plugin-pwa';
import { APP_SHELL_NAVIGATION_ALLOWLIST } from './routing';

/**
 * Web app manifest for the installed PWA.
 *
 * The splash uses the same graphite background as the default field guide.
 * The shipped icons are
 * full-bleed artwork without the maskable safe zone, so they are declared as
 * `any` rather than `maskable` to avoid cropping the Poké Ball.
 */
export const pwaManifest = {
  name: 'Pokédex',
  short_name: 'Pokédex',
  description: 'Explore every Pokémon in the National Dex, compare stats and plan your team.',
  theme_color: '#0f151b',
  background_color: '#0f151b',
  icons: [
    {
      src: 'pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: 'pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
  ],
} satisfies Partial<ManifestOptions>;

/**
 * Only the declared app routes may fall back to the cached app shell. Unknown
 * paths go to the network so Vercel can return its 404 instead of a soft-200
 * home screen.
 */
export const pwaWorkbox = {
  navigateFallbackAllowlist: APP_SHELL_NAVIGATION_ALLOWLIST,
  globIgnores: ['**/sprites/pokemon/official-artwork/**'],
  runtimeCaching: [
    {
      // Only cache thumbnails that have actually appeared near the viewport.
      urlPattern: ({ url }: { url: URL }) =>
        url.origin === self.location.origin &&
        /^\/sprites\/pokemon\/official-artwork\/v1\/(shiny\/)?\d+\.webp$/.test(url.pathname),
      handler: 'CacheFirst',
      options: {
        cacheName: 'catalog-thumbnails',
        cacheableResponse: { statuses: [200] },
        expiration: { maxEntries: 180, maxAgeSeconds: 60 * 60 * 24 * 30 },
        plugins: [
          {
            handlerDidError: async ({ request }) => {
              // An upgraded offline client may only have the original PNG.
              const file = new URL(request.url).pathname
                .split('/v1/')[1]
                .replace(/\.webp$/, '.png');
              const source = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${file}`;
              return (
                (await caches.match(source, { cacheName: 'pokeapi-artwork' })) ??
                caches.match(source, { cacheName: 'pokeapi-sprites' })
              );
            },
          },
        ],
      },
    },
    {
      // Pokemon walkers sprite pack (GitHub raw). Cache for smoother playback.
      urlPattern: ({ url }: { url: URL }) =>
        url.origin === 'https://raw.githubusercontent.com' &&
        url.pathname.includes('/media/') &&
        url.pathname.endsWith('_8fps.gif'),
      handler: 'CacheFirst',
      options: {
        cacheName: 'walkers-sprites',
        // Keep legacy cache hits usable. New opaque responses can consume
        // megabytes of padded storage for a one-kilobyte GIF in Chromium.
        fetchOptions: { mode: 'cors', credentials: 'omit' },
        cacheableResponse: { statuses: [200] },
        expiration: {
          maxEntries: 250,
          maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
        },
      },
    },
    {
      // GIFs are larger than the static sprites and have a separate eviction limit.
      urlPattern: ({ url }: { url: URL }) =>
        url.origin === 'https://raw.githubusercontent.com' &&
        /^\/PokeAPI\/sprites\/master\/sprites\/pokemon\/other\/showdown\/(shiny\/)?\d+\.gif$/.test(
          url.pathname
        ),
      handler: 'CacheFirst',
      options: {
        cacheName: 'species-gifs',
        fetchOptions: { mode: 'cors', credentials: 'omit' },
        cacheableResponse: { statuses: [200] },
        expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 },
      },
    },
    {
      // Workbox uses the first matching route. Keep illustrations out of the sprite budget.
      urlPattern: ({ url }: { url: URL }) =>
        url.origin === 'https://raw.githubusercontent.com' &&
        url.pathname.startsWith('/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/'),
      handler: 'CacheFirst',
      options: {
        cacheName: 'pokeapi-artwork',
        fetchOptions: { mode: 'cors', credentials: 'omit' },
        cacheableResponse: { statuses: [200] },
        expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 },
        plugins: [
          {
            // Older workers stored illustrations alongside sprites. Read only on network failure.
            handlerDidError: async ({ request }) =>
              caches.match(request, { cacheName: 'pokeapi-sprites' }),
          },
        ],
      },
    },
    {
      // Upgrade network misses only: existing opaque sprites still work with ordinary <img>s.
      urlPattern: ({ url }: { url: URL }) =>
        url.origin === 'https://raw.githubusercontent.com' &&
        url.pathname.startsWith('/PokeAPI/sprites/'),
      handler: 'CacheFirst',
      options: {
        cacheName: 'pokeapi-sprites',
        fetchOptions: { mode: 'cors', credentials: 'omit' },
        cacheableResponse: { statuses: [200] },
        expiration: {
          maxEntries: 800,
          maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
        },
        plugins: [
          {
            // A user can switch to List View or Save-Data after going offline.
            handlerDidError: async ({ request }) => {
              if (request.destination !== 'image') return;
              const match = new URL(request.url).pathname.match(
                /^\/PokeAPI\/sprites\/master\/sprites\/pokemon\/((?:shiny\/)?\d+)\.png$/
              );
              if (!match) return;
              return caches.match(`/sprites/pokemon/official-artwork/v1/${match[1]}.webp`, {
                cacheName: 'catalog-thumbnails',
              });
            },
          },
        ],
      },
    },
  ],
} satisfies VitePWAOptions['workbox'];
