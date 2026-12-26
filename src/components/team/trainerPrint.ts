import { TYPE_COLORS_HEX, UI_CONSTANTS } from '../../constants';
import type { TeamMember } from '../../types';
import { isSafeUrl } from '../../utils/securityUtils';

export function loadSprite(url: string, signal: AbortSignal): Promise<HTMLImageElement | null> {
  if (!url || !isSafeUrl(url) || url.startsWith('//') || signal.aborted)
    return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    const finish = (result: HTMLImageElement | null) => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      image.onload = image.onerror = null;
      if (!result) image.removeAttribute('src');
      resolve(result);
    };
    const cancel = () => finish(null);
    const timeout = setTimeout(cancel, 8000);
    signal.addEventListener('abort', cancel, { once: true });
    image.crossOrigin = 'anonymous';
    image.onload = () => finish(image);
    image.onerror = cancel;
    image.src = url;
  });
}

type CardOptions = {
  trainer: string;
  trainerId: string;
  team: TeamMember[];
  favorites: number;
  narrow: boolean;
  sprites: (HTMLImageElement | null)[];
};

// The displayed bitmap is also the exported PNG. Keep the two layouts in logical pixels.
export function drawTrainerCard(
  canvas: HTMLCanvasElement,
  { trainer, trainerId, team, favorites, narrow, sprites }: CardOptions
) {
  const columns = narrow ? 2 : 3;
  const width = narrow ? 336 : 612;
  const inset = narrow ? 12 : 20;
  const gap = 8;
  const slotWidth = (width - 2 * inset - gap * (columns - 1)) / columns;
  const slotHeight = narrow ? 120 : 144;
  const top = narrow ? 108 : 120;
  const height = top + (slotHeight + gap) * (6 / columns) + 36;
  const scale = UI_CONSTANTS.CANVAS_SCALE;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  ctx.scale(scale, scale);
  const paper = '#faf7ed';
  const ink = '#133c34';
  const mint = '#baf1d7';
  const label = (
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    align: CanvasTextAlign = 'left',
    max = width
  ) => {
    ctx.font = `700 ${size}px "Space Grotesk", Arial, sans-serif`;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, max);
  };
  const disc = (x: number, y: number, radius: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, width, height);
  disc(width - 20, 0, 108, '#194a3e');
  disc(width - 20, 0, 88, ink);
  disc(width - 20, 0, 42, '#194a3e');
  label('TRAINER   /   KANTO', inset, 26, 14, mint);
  label(`ID  ${trainerId}`, width - inset, 26, 14, mint, 'right');
  label(trainer, inset, narrow ? 65 : 72, narrow ? 32 : 42, paper, 'left', width - 2 * inset);
  label(`Money $${UI_CONSTANTS.DEFAULT_MONEY.toLocaleString('en-US')}`, inset, top - 15, 14, paper);
  label(`Favorites  ${favorites}`, width - inset, top - 15, 14, paper, 'right');

  for (let i = 0; i < 6; i++) {
    const member = team[i];
    const x = inset + (i % columns) * (slotWidth + gap);
    const y = top + Math.floor(i / columns) * (slotHeight + gap);
    const center = x + slotWidth / 2;
    ctx.fillStyle = member ? paper : '#245449';
    ctx.beginPath();
    ctx.roundRect(x, y, slotWidth, slotHeight, 10);
    ctx.fill();
    if (!member) {
      label(`Slot ${i + 1}`, center, y + slotHeight / 2 + 5, 15, mint, 'center');
      continue;
    }
    const number = `#${String(member.id).padStart(4, '0')}`;
    const sprite = sprites[i];
    const size = slotHeight - 42;
    if (sprite) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, center - size / 2, y + 2, size, size);
    } else {
      label(number, center, y + size / 2 + 8, 22, ink, 'center');
    }
    const name = member.name.replace(
      /(^|-)([a-z])/g,
      (_, separator: string, letter: string) => `${separator}${letter.toUpperCase()}`
    );
    label(
      `${member.isShiny ? '★ ' : ''}${name}`,
      center,
      y + slotHeight - 26,
      16,
      ink,
      'center',
      slotWidth - 12
    );
    label(
      member.detailsUnavailable ? 'Details unavailable' : member.types.join(' / ').toUpperCase(),
      center,
      y + slotHeight - 9,
      13,
      '#365951',
      'center',
      slotWidth - 12
    );
    member.types.forEach((type, index) =>
      disc(x + slotWidth - 12 - 14 * index, y + 13, 5, TYPE_COLORS_HEX[type] || ink)
    );
  }
  label(`${team.length} / 6`, inset, height - 14, 14, mint);
  label('pokedex.arudchayan.com', width - inset, height - 14, 14, paper, 'right');
}
