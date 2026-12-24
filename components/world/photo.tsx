'use client';
import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { ACESFilmicToneMapping, PerspectiveCamera, Vector2, type Scene, type WebGLRenderer } from 'three';
import { useGameStore } from '../../stores/gameStore';

let booth: { gl: WebGLRenderer; scene: Scene; camera: { position: { x: number; y: number; z: number }; quaternion: PerspectiveCamera['quaternion'] } } | null = null;

/** Lets the interface take a picture of the farm. Lives inside the canvas, draws nothing. */
export function PhotoBooth() {
  const gl = useThree(s => s.gl), scene = useThree(s => s.scene), camera = useThree(s => s.camera);
  useEffect(() => {
    booth = { gl, scene, camera };
    return () => { booth = null; };
  }, [gl, scene, camera]);
  return null;
}

/** Draws one frame at the given size and copies it out. Null when there is no 3D scene to photograph. */
export function photographFarm(width: number, height: number): HTMLCanvasElement | null {
  if (!booth) return null;
  const { gl, scene, camera: eye } = booth;
  const s = useGameStore.getState();
  const camera = new PerspectiveCamera(38, width / height, 0.4, 320);
  if (s.place === 'port') { camera.position.copy(eye.position); camera.quaternion.copy(eye.quaternion); }
  else { camera.position.set(-11, 10.5, 15); camera.lookAt(1.5, 0.6, -3); }
  camera.updateMatrixWorld();
  const size = gl.getSize(new Vector2()), ratio = gl.getPixelRatio(), tone = gl.toneMapping, target = gl.getRenderTarget();
  const out = document.createElement('canvas');
  out.width = width; out.height = height;
  try {
    gl.setRenderTarget(null);
    gl.setPixelRatio(1);
    gl.setSize(width, height, false);
    gl.toneMapping = ACESFilmicToneMapping;
    gl.render(scene, camera);
    // Copied in the same task as the render: the browser clears the drawing buffer afterwards.
    out.getContext('2d')!.drawImage(gl.domElement, 0, 0, width, height);
    return out;
  } catch {
    return null;
  } finally {
    gl.toneMapping = tone;
    gl.setPixelRatio(ratio);
    gl.setSize(size.x, size.y, false);
    gl.setRenderTarget(target);
  }
}
