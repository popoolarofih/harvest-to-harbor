'use client';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Color, Fog, MeshStandardMaterial } from 'three';
import { night } from './glow';
import { bumps } from './textures';
import { wind } from './wind';

const sky = { uSky: { value: new Color('#a9cbe0') } }, DAY = new Color('#8fc0e6');

/**
 * Water that shows its depth: clear and brown at the bank, deep in the middle, broken by foam where it meets the land,
 * and mirroring the sky more the flatter you look along it. `bank` says where the land is: both long sides, all round, or nowhere near.
 */
export default function Water({ size, position, deep = '#1a5a58', shallow = '#7d8150', bank = 'none', flow = [0.35, 0.02], scale = 0.22 }: {
  size: [number, number]; position: [number, number, number]; deep?: string; shallow?: string; bank?: 'sides' | 'round' | 'none'; flow?: [number, number]; scale?: number;
}) {
  const [fx, fz] = flow, half = size[1] / 2;
  const material = useMemo(() => {
    const m = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.12, metalness: 0, envMapIntensity: 0.75, transparent: true });
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, sky, { uTime: wind.uTime, uWaves: { value: bumps(1, 1, 1.6, 6) }, uDeep: { value: new Color(deep) }, uShallow: { value: new Color(shallow) } });
      shader.vertexShader = `varying vec3 vSpot; varying vec2 vPlace;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz; vPlace = position.xy;`);
      const depth = bank === 'sides' ? `${half.toFixed(2)} - abs(vPlace.y)` : bank === 'round' ? `${half.toFixed(2)} - length(vPlace)` : '9.0';
      shader.fragmentShader = `uniform sampler2D uWaves; uniform float uTime; uniform vec3 uDeep, uShallow, uSky; varying vec3 vSpot; varying vec2 vPlace;\n${shader.fragmentShader}`
        .replace('#include <color_fragment>', `
          vec2 spot = vSpot.xz * ${scale.toFixed(3)}, along = vec2(${fx.toFixed(3)}, ${fz.toFixed(3)}) * uTime * ${scale.toFixed(3)};
          vec2 slope = (texture2D(uWaves, spot - along).xy + texture2D(uWaves, spot * 2.3 - along * 1.6 + 0.37).xy + texture2D(uWaves, spot * vec2(0.45, 0.6) + vec2(0.0, uTime * 0.008)).xy) * 2.0 - 3.0;
          float off = ${depth}, lap = off + slope.x * 0.16 + sin(uTime * 0.9 + vSpot.x * 0.8) * 0.03, body = smoothstep(0.0, 0.85, lap);
          diffuseColor.rgb = mix(uShallow, uDeep, body) * (1.0 + slope.y * 0.28);
          float foam = smoothstep(0.17, 0.05, abs(lap - 0.1)) * smoothstep(-0.1, 0.5, slope.y + slope.x * 0.6 + 0.12) + smoothstep(0.85, 1.05, slope.x + slope.y * 0.5) * 0.3;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.97, 0.95), clamp(foam, 0.0, 0.85));
          diffuseColor.a = smoothstep(-0.02, 0.1, lap) * mix(0.62, 0.95, body);`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(slope.x * 0.3, 1.0, slope.y * 0.3, 0.0)).xyz);')
        .replace('#include <opaque_fragment>', `
          float graze = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          outgoingLight = mix(outgoingLight, uSky, clamp(0.04 + graze * 0.6, 0.0, 0.42) * (1.0 - clamp(foam, 0.0, 1.0)));
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `water${bank}${half}${scale}${fx}${fz}`;
    return m;
  }, [deep, shallow, bank, half, scale, fx, fz]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ scene }) => { if (scene.fog instanceof Fog) sky.uSky.value.copy(scene.fog.color).lerp(DAY, 0.45 * (1 - night.value)); });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={position} material={material} receiveShadow renderOrder={2}>
      {bank === 'round' ? <circleGeometry args={[half, 48]} /> : <planeGeometry args={size} />}
    </mesh>
  );
}
