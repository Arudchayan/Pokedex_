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
  walkerId: string;
  pointerId: number;
  offsetX: number;
  offsetY: number;
};

const PokemonWalkersOverlay = ({ settings }: { settings: WalkersSettings }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const walkerElsRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const dragRef = useRef<DragState | null>(null);

  const [renderWalkers, setRenderWalkers] = useState<WalkerInstance[]>([]);

  const applyWalkerStyle = (
    el: HTMLImageElement,
    w: WalkerInstance,
    baseUrl: string,
    spriteSizePx: number
  ) => {
    el.style.transform = `translate3d(${Math.round(w.x)}px, ${Math.round(w.y)}px, 0) scaleX(${w.facing})`;
    el.style.width = `${spriteSizePx}px`;
    el.style.height = `${spriteSizePx}px`;
    el.style.imageRendering = 'pixelated';
    el.style.willChange = 'transform';
    el.style.userSelect = 'none';

    const entry = resolveEntryForSpecies(w.species);
    if (!entry) return;
    const nextSrc = spriteUrlFor(baseUrl, entry, w.anim);
    if (el.dataset.src !== nextSrc) {
      el.dataset.src = nextSrc;
      el.src = nextSrc;
    }
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const world = { width: rect.width, height: rect.height };
    const engine = new WalkersEngine(settings);

    const chosen =
      settings.rosterMode === 'choose' ? settings.chosenSpecies : randomRoster(settings.count);

    const entries =
      chosen.length > 0
        ? chosen.map(resolveEntryForSpecies).filter((e): e is NonNullable<typeof e> => !!e)
        : VSCODE_POKEMON_INDEX;

    const spawned = engine.spawnFromEntries(settings.count, entries, world, 'uniqueThenCycle');
    engine.setWalkers(spawned);
    setRenderWalkers(spawned);

    let frame: number;
    const loop = (ts: number) => {
      const rect = container.getBoundingClientRect();
      engine.tick(ts, { width: rect.width, height: rect.height });

      for (const w of spawned) {
        const el = walkerElsRef.current.get(w.id);
        if (!el) continue;
        applyWalkerStyle(el, w, settings.assetBaseUrl, settings.spriteSizePx);
      }

      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      dragRef.current = null;
    };
  }, [settings]);

  const onPointerDown = (w: WalkerInstance) => (e: React.PointerEvent<HTMLImageElement>) => {
    if (!settings.interactive || dragRef.current) return;
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    w.dragging = true;
    w.anim = 'idle';
    dragRef.current = {
      walkerId: w.id,
      pointerId: e.pointerId,
      offsetX: px - w.x,
      offsetY: py - w.y,
    };

    (e.currentTarget as HTMLImageElement).setPointerCapture(e.pointerId);
    e.preventDefault();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const container = containerRef.current;
    if (!container) return;
    if (e.pointerId !== drag.pointerId) return;

    const rect = container.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    const w = renderWalkers.find((x) => x.id === drag.walkerId);
    if (!w) return;

    const sprite = settings.spriteSizePx;
    w.x = Math.max(0, Math.min(rect.width - sprite, px - drag.offsetX));
    w.y = Math.max(0, Math.min(rect.height - sprite, py - drag.offsetY));
    w.anim = 'idle';
    w.vx = 0;
    w.facing = 1;

    const el = walkerElsRef.current.get(w.id);
    if (el) {
      applyWalkerStyle(el, w, settings.assetBaseUrl, sprite);
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (e.pointerId !== drag.pointerId) return;

    const w = renderWalkers.find((x) => x.id === drag.walkerId);
    if (w) {
      w.dragging = false;
      const dir = Math.random() < 0.5 ? -1 : 1;
      w.vx = dir * settings.speedPxPerSec;
      w.facing = w.vx >= 0 ? 1 : -1;
      w.anim = 'walk';
    }

    dragRef.current = null;
  };

  const inline = settings.placement === 'catalog';
  return (
    <div
      ref={containerRef}
      className={
        inline
          ? 'relative overflow-hidden bg-[var(--guide-soft)]'
          : 'fixed bottom-0 left-0 right-0 z-30 max-sm:max-h-[100px]'
      }
      style={{
        height: settings.playgroundHeightPx,
        minHeight: settings.spriteSizePx,
        pointerEvents: 'none',
      }}
    >
      {/* We render the elements, but we animate imperatively for perf. */}
      {renderWalkers.map((w) => (
        <img
          key={w.id}
          ref={(el) => {
            if (!el) {
              walkerElsRef.current.delete(w.id);
              return;
            }
            walkerElsRef.current.set(w.id, el);
            // Apply a first style so they don't flash at 0,0.
            applyWalkerStyle(el, w, settings.assetBaseUrl, settings.spriteSizePx);
          }}
          alt={w.species}
          draggable={false}
          onPointerDown={onPointerDown(w)}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onLostPointerCapture={onPointerUp}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            pointerEvents: settings.interactive ? 'auto' : 'none',
            touchAction: settings.interactive ? 'none' : 'auto',
          }}
          title={settings.interactive ? `${w.species} (drag me)` : undefined}
          onError={(e) => {
            // If an asset is missing, hide this walker rather than spam network.
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
      ))}
    </div>
  );
};

export default React.memo(PokemonWalkersOverlay);
