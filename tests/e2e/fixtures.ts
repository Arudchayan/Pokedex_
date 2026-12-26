import { test as base } from '@playwright/test';
import { mockPokeApi } from './pokeapi';

export { expect, type Locator, type Page } from '@playwright/test';

// Install routes before any page opens, including first visits with empty storage.
export const test = base.extend({
  context: async ({ context, baseURL }, provide) => {
    await mockPokeApi(context, new URL(baseURL!).origin);
    await provide(context);
  },
});
