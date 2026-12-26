import React, { useEffect, useRef, useState } from 'react';
import { WalkersEngine } from '../../pets/walkersEngine';
import type { WalkerInstance, WalkersSettings } from '../../pets/walkersTypes';
import {
  listAvailableSpecies,
  resolveEntryForSpecies,
  spriteUrlFor,
  VSCODE_POKEMON_INDEX,
} from '../../pets/walkersPack';

function randomRoster(count: number) {
  const pool = listAvailableSpecies();
  const roster: string[] = [];
  while (pool.length && roster.length < count) {
    const index = Math.floor(Math.random() * pool.length);
    roster.push(...pool.splice(index, 1));
  }
  return roster;
}

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
  wasSelected: boolean;
};

function applyWalkerStyle(el: HTMLImageElement, w: WalkerInstance, settings: WalkersSettings) {
  const target = settings.interactive ? el.parentElement! : el;
  target.style.transform = `translate3d(${Math.round(w.x)}px, ${Math.round(w.y)}px, 0) scaleX(${w.facing})`;
  const state = w.anim === 'idle' ? 'idle' : 'walk';
  if (el.dataset.animation !== state) {
    el.dataset.animation = state;
    el.src = spriteUrlFor(settings.assetBaseUrl, w, state);
  }
}

const PokemonWalkersOverlay = ({ settings }: { settings: WalkersSettings }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const walkerElsRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const dragRef = useRef<DragState | null>(null);
  const helpId = React.useId();
  const [selection, setSelection] = useState<{
    walker: WalkerInstance;
    x: number;
    y: number;
  } | null>(null);

  const [renderWalkers, setRenderWalkers] = useState<WalkerInstance[]>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const world = { width: rect.width, height: rect.height };
    const config = {
      ...settings,
      spreadAlongBottom:
        settings.placement === 'bottom' &&
        !settings.interactive &&
        settings.rosterMode === 'random',
    };
    const engine = new WalkersEngine(config);
    // Toasts live in a body portal. Keep the save confirmation off the touch targets.
    const reserveSpace = settings.interactive && settings.placement === 'bottom';
    const updateWorld = ({ width, height }: DOMRectReadOnly) => {
      if (reserveSpace) {
        document.documentElement.style.setProperty('--walker-height', `${height}px`);
        engine.setConfig({ ...config, spriteSizePx: Math.min(settings.spriteSizePx, height) });
      }
      world.width = width;
      world.height = height;
    };
    updateWorld(rect);
    const resize =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(([entry]) => updateWorld(entry.contentRect));
    resize?.observe(container);

    const chosen =
      settings.rosterMode === 'choose' ? settings.chosenSpecies : randomRoster(settings.count);

    const entries =
      chosen.length > 0
        ? chosen.map(resolveEntryForSpecies).filter((e): e is NonNullable<typeof e> => !!e)
        : VSCODE_POKEMON_INDEX;

    const spawned = engine.spawnFromEntries(settings.count, entries, world, 'uniqueThenCycle');
    engine.setWalkers(spawned);
    setSelection(null);
    setRenderWalkers(spawned);

    let frame: number;
    const loop = (ts: number) => {
      if (!resize) {
        const bounds = container.getBoundingClientRect();
        if (world.height !== bounds.height || world.width !== bounds.width) updateWorld(bounds);
      }
      engine.tick(ts, world);

      for (const w of spawned) {
        const el = walkerElsRef.current.get(w.id);
        if (!el) continue;
        applyWalkerStyle(el, w, settings);
      }

      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      resize?.disconnect();
      if (reserveSpace) document.documentElement.style.removeProperty('--walker-height');
      dragRef.current = null;
    };
  }, [settings]);

  const select = (w: WalkerInstance) => {
    if (selection?.walker === w) return;
    setSelection({ walker: w, x: w.x, y: w.y });
    w.dragging = true;
    w.anim = 'idle';
  };

  const move = (w: WalkerInstance, x: number, y: number) => {
    const rect = containerRef.current!.getBoundingClientRect();
    const sprite = Math.min(settings.spriteSizePx, rect.height);
    w.x = Math.max(0, Math.min(rect.width - sprite, x));
    w.y = Math.max(0, Math.min(rect.height - sprite, y));
  };

  const finish = (cancel: boolean) => {
    if (!selection) return;
    const w = selection.walker;
    if (cancel) move(w, selection.x, selection.y);
    w.dragging = false;
    w.anim = 'walk';
    dragRef.current = null;
    setSelection(null);
  };

  const onKeyDown = (e: React.KeyboardEvent, w: WalkerInstance) => {
    if (e.key === 'Escape' && selection) {
      e.preventDefault();
      e.stopPropagation();
      finish(true);
      return;
    }
    if (dragRef.current || e.altKey || e.ctrlKey || e.metaKey) return;
    const steps: Record<string, number[]> = {
      ArrowLeft: [-16, 0],
      ArrowRight: [16, 0],
      ArrowUp: [0, -16],
      ArrowDown: [0, 16],
    };
    const step = steps[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    select(w);
    move(w, w.x + step[0], w.y + step[1]);
  };

  const inline = settings.placement === 'catalog';
  // Fit the strip and even the largest saved walker without changing the preference.
  const fit = (px: number) =>
    settings.interactive && !inline ? `min(${px}px, var(--walker-limit))` : px;
  const spriteSize = fit(settings.spriteSizePx);
  return (
    <div
      ref={containerRef}
      className={
        inline
          ? 'relative overflow-hidden bg-[var(--guide-soft)]'
          : 'fixed bottom-0 left-0 right-0 z-30 max-sm:max-h-[100px]'
      }
      style={{
        height: fit(settings.playgroundHeightPx),
        minHeight: spriteSize,
        pointerEvents: selection ? 'auto' : 'none',
        cursor: selection ? 'crosshair' : undefined,
        boxShadow: selection ? 'inset 0 0 0 2px currentColor' : undefined,
      }}
      onPointerDown={(e) => {
        if (selection && e.target === e.currentTarget) e.preventDefault();
      }}
      onClick={(e) => {
        if (!selection || dragRef.current || e.target !== e.currentTarget) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const half = Math.min(settings.spriteSizePx, rect.height) / 2;
        move(selection.walker, e.clientX - rect.left - half, e.clientY - rect.top - half);
        finish(false);
      }}
    >
      {settings.interactive && (
        <span id={helpId} className="sr-only">
          Drag or tap then tap the walking area. Use arrow keys to move, Enter to resume or Escape
          to cancel.
        </span>
      )}
      {selection && (
        <span className="pointer-events-none absolute inset-x-0 top-0 z-10 mx-auto w-fit rounded bg-black px-2 text-sm text-white">
          Tap to place · Arrows to move · Enter to resume · Esc to cancel
        </span>
      )}
      {/* We render the elements, but we animate imperatively for perf. */}
      {renderWalkers.map((w) => {
        const selected = selection?.walker === w;
        const sprite = (
          <img
            key={w.id}
            ref={(el) => {
              if (!el) {
                walkerElsRef.current.delete(w.id);
                return;
              }
              walkerElsRef.current.set(w.id, el);
              // Apply a first style so they don't flash at 0,0.
              applyWalkerStyle(el, w, settings);
            }}
            alt={w.species}
            draggable={false}
            style={{
              position: settings.interactive ? 'static' : 'absolute',
              left: 0,
              top: 0,
              width: spriteSize,
              height: spriteSize,
              imageRendering: 'pixelated',
              willChange: settings.interactive ? undefined : 'transform',
              userSelect: 'none',
              pointerEvents: settings.interactive && (!selection || selected) ? 'auto' : 'none',
              touchAction: settings.interactive ? 'none' : 'auto',
            }}
            onError={(e) => {
              // If an asset is missing, hide this walker rather than spam network.
              (e.currentTarget.closest('button') ?? e.currentTarget).style.display = 'none';
              if (selected) finish(true);
            }}
          />
        );
        if (!settings.interactive) return sprite;
        return (
          <button
            key={w.id}
            type="button"
            aria-label={`Move ${w.species}`}
            aria-describedby={helpId}
            aria-pressed={selected}
            title={`Move ${w.species}: drag, tap or use arrow keys`}
            className="absolute left-0 top-0 cursor-grab touch-none p-0 will-change-transform focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white focus-visible:ring-2 focus-visible:ring-black"
            style={{
              width: spriteSize,
              height: spriteSize,
              pointerEvents: selection && !selected ? 'none' : 'auto',
              boxShadow: selected ? '0 0 0 2px white, 0 0 0 4px black' : undefined,
              zIndex: selected ? 20 : undefined,
            }}
            onKeyDown={(e) => onKeyDown(e, w)}
            onBlur={() => {
              if (selected) finish(true);
            }}
            onClick={(e) => {
              // Pointer gestures finish on release. Native keyboard and AT activation use click.
              if (e.detail === 0 && !dragRef.current) {
                if (selected) finish(false);
                else select(w);
              }
            }}
            onPointerDown={(e) => {
              if (e.button !== 0 || dragRef.current) return;
              e.preventDefault();
              e.currentTarget.focus({ preventScroll: true });
              e.currentTarget.setPointerCapture(e.pointerId);
              select(w);
              dragRef.current = {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                x: w.x,
                y: w.y,
                moved: false,
                wasSelected: selected,
              };
            }}
            onPointerMove={(e) => {
              const drag = dragRef.current;
              if (!drag || drag.pointerId !== e.pointerId) return;
              const dx = e.clientX - drag.startX;
              const dy = e.clientY - drag.startY;
              if (!drag.moved && Math.hypot(dx, dy) < 4) return;
              drag.moved = true;
              move(w, drag.x + dx, drag.y + dy);
            }}
            onPointerUp={(e) => {
              const drag = dragRef.current;
              if (!drag || drag.pointerId !== e.pointerId) return;
              dragRef.current = null;
              if (drag.moved || drag.wasSelected) finish(!drag.moved);
            }}
            onPointerCancel={(e) => {
              if (dragRef.current?.pointerId === e.pointerId) finish(true);
            }}
            onLostPointerCapture={(e) => {
              if (dragRef.current?.pointerId === e.pointerId) finish(true);
            }}
          >
            {sprite}
          </button>
        );
      })}
    </div>
  );
};

export default React.memo(PokemonWalkersOverlay);
