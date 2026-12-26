import { test, expect } from '@playwright/test';
import { skipWalkthroughOnboarding } from './helpers';

test('Full Team Builder Flow: Search, Add, DnD, Undo, Export', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await skipWalkthroughOnboarding(page);
  await page.goto('/');
  const team = page.locator('aside[aria-label="Team builder"]');
  const members = team.getByRole('article');
  const cards = page.locator('[data-poke-id]');
  await expect(cards.getByRole('button', { name: /View details for Bulbasaur/i })).toBeVisible();

  for (const name of ['Pikachu', 'Charizard']) {
    await page.locator('#main-search').fill(name);
    await expect(cards).toHaveCount(1);
    await expect(
      cards.getByRole('button', { name: new RegExp(`View details for ${name}`, 'i') })
    ).toBeVisible();
    await cards.getByRole('button', { name: new RegExp(`^Add (${name} )?to team$`, 'i') }).click();
    await expect(team).toContainText(new RegExp(name, 'i'));
  }

  await expect(members).toHaveText([/Pikachu/i, /Charizard/i]);
  const handle = team.getByRole('button', { name: /Reorder Pikachu/i });
  await handle.focus();
  await expect(handle).toBeFocused();
  await page.keyboard.press('Space');
  await expect(handle).toHaveAttribute('aria-pressed', 'true');
  // Wait for dnd-kit to measure the slots and announce each target before dropping.
  const dragStatus = team.getByRole('status').filter({ hasText: /Draggable item 25/i });
  await expect(dragStatus).toContainText('over droppable area 25');
  await page.keyboard.press('ArrowDown');
  await expect(dragStatus).toContainText('over droppable area 6');
  await page.keyboard.press('Space');
  await expect(members).toHaveText([/Charizard/i, /Pikachu/i]);

  await team.getByRole('button', { name: 'Undo last action' }).click();
  await expect(members).toHaveText([/Pikachu/i, /Charizard/i]);

  await team.getByRole('button', { name: 'Export team' }).click();
  const dialog = page.getByRole('dialog', { name: /Export Team/i });
  await expect(dialog).toContainText('Copy this text to share your team');
  await expect(dialog.getByRole('textbox')).toHaveValue('Pikachu\n\nCharizard');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).not.toBeVisible();
});
