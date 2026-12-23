'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Vector3 } from 'three';
import { pinElements } from './mapPins';
import { player, view } from './playerState';

/** Keeps the map's pin buttons over their spots, and hides names that would run into a more important one. */
export default function MapProjector() {
  const at = useMemo(() => new Vector3(), []), frame = useRef(0);
  useFrame(({ camera, size }) => {
    if (view.mode !== 'map' || !pinElements.size) return;
    camera.updateMatrixWorld();
    const tidy = frame.current++ % 8 === 0, spots: { el: HTMLElement; x: number; y: number; width: number }[] = [];
    for (const [id, pin] of [...pinElements].sort((a, b) => a[1].order - b[1].order)) {
      if (id === 'you') at.copy(player.pos); else at.set(...pin.pos);
      at.y = 1.2; at.project(camera);
      const x = ((at.x + 1) / 2) * size.width, y = ((1 - at.y) / 2) * size.height;
      pin.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      pin.el.style.visibility = at.z < 1 ? 'visible' : 'hidden';
      if (tidy) spots.push({ el: pin.el, x, y, width: pin.width });
    }
    // A name shows only if it clears every other pin and every name already shown.
    const names: typeof spots = [];
    for (const a of spots) {
      const right = a.x + 22 + a.width;
      const clash = spots.some(b => b !== a && Math.abs(b.y - a.y) < 27 && b.x + 16 > a.x + 18 && b.x - 16 < right)
        || names.some(b => Math.abs(b.y - a.y) < 25 && b.x + 18 < right && b.x + 22 + b.width > a.x + 18);
      a.el.classList.toggle('bare', clash);
      if (!clash) names.push(a);
    }
  });
  return null;
}
