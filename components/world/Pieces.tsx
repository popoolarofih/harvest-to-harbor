'use client';
import { Children, Suspense, type ReactNode } from 'react';

/**
 * Loads each child on its own. Several models waiting under one boundary sometimes never woke up,
 * which left the player standing on empty white ground.
 */
export default function Pieces({ children }: { children: ReactNode }) {
  return <>{Children.map(children, c => <Suspense fallback={null}>{c}</Suspense>)}</>;
}
