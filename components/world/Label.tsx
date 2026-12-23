'use client';
import { Text } from '@react-three/drei';
import type { ComponentProps } from 'react';

/** 3D text in a font we ship ourselves. drei's default font comes from a CDN, which fails offline and behind strict networks. */
export default function Label(props: ComponentProps<typeof Text>) {
  return <Text font="/fonts/nunito-800.woff" {...props} />;
}
