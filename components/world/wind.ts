import type { Material } from 'three';

/** Shared by every swaying plant, so one update per frame moves them all. */
export const wind = { uTime: { value: 0 }, uWind: { value: 0.05 } };

/** Bends a material's vertices with the wind: the higher above its own base, the further it moves. Works for instanced and plain meshes. */
export function sway<T extends Material>(material: T, flex = 1): T {
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = wind.uTime; shader.uniforms.uWind = wind.uWind;
    shader.vertexShader = `uniform float uTime; uniform float uWind;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #else
        vec3 root = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #endif
      float bend = max(position.y, 0.0); bend *= bend * uWind * ${flex.toFixed(3)};
      float gust = 0.6 + 0.4 * sin(uTime * 0.6 + root.x * 0.11);
      transformed.x += bend * gust * (0.5 + sin(uTime * 1.8 + root.x * 0.7 + root.z * 0.9));
      transformed.z += bend * gust * 0.6 * cos(uTime * 1.4 + root.z * 0.8);
    `);
  };
  material.customProgramCacheKey = () => `sway${flex}`;
  return material;
}
