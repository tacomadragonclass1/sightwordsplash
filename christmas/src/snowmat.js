// Shared "snow settles on anything facing up" shader patch for MeshStandardMaterial.
// uSnow (0..1) grows over time so the snow visibly collects.
import * as THREE from 'three';

export const snowUniforms = {
  uSnow: { value: 0.35 },
  uTime: { value: 0 },
};

const NOISE = /* glsl */`
varying vec3 vSnowWPos;
varying vec3 vSnowWN;
uniform float uSnow;
uniform float uSnowAmt;
uniform float uSnowBias;
float snowHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float snowNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(snowHash(i), snowHash(i + vec2(1, 0)), u.x), mix(snowHash(i + vec2(0, 1)), snowHash(i + vec2(1, 1)), u.x), u.y);
}
`;

/**
 * @param {THREE.MeshStandardMaterial} mat
 * @param {{amount?:number, bias?:number, glitter?:boolean}} o
 *   amount: max coverage, bias: + makes snow stick on steeper faces
 */
export function snowify(mat, o = {}) {
  const amount = o.amount ?? 1, bias = o.bias ?? 0, glitter = o.glitter ?? true, extra = o.extra;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = snowUniforms.uSnow;
    sh.uniforms.uSnowAmt = { value: amount };
    sh.uniforms.uSnowBias = { value: bias };
    if (extra) Object.assign(sh.uniforms, extra.uniforms);
    sh.vertexShader = 'varying vec3 vSnowWPos;\nvarying vec3 vSnowWN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', /* glsl */`#include <worldpos_vertex>
      vec4 snowP = vec4(transformed, 1.0);
      vec3 snowNrm = objectNormal;
      #ifdef USE_INSTANCING
        snowP = instanceMatrix * snowP;
        snowNrm = mat3(instanceMatrix) * snowNrm;
      #endif
      vSnowWPos = (modelMatrix * snowP).xyz;
      vSnowWN = normalize(mat3(modelMatrix) * snowNrm);`);
    sh.fragmentShader = NOISE + (extra ? extra.head : '') + sh.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`${extra ? extra.body : ''}
        #include <color_fragment>
        float snowN1 = snowNoise(vSnowWPos.xz * 1.7) * 0.55 + snowNoise(vSnowWPos.xz * 7.0) * 0.3 + snowNoise(vSnowWPos.xz * 23.0) * 0.15;
        float snowUp = normalize(vSnowWN).y;
        ${extra && extra.rock ? `{
          // layered rock strata on steep faces
          float steepK = 1.0 - smoothstep(0.55, 0.85, snowUp);
          float strata = snowNoise(vec2(dot(vSnowWPos.xz, vec2(0.71, 0.71)) * 2.5, vSnowWPos.y * 16.0)) * 0.6 + snowNoise(vSnowWPos.xz * 11.0 + vSnowWPos.y * 5.0) * 0.4;
          diffuseColor.rgb *= mix(1.0, 0.55 + 0.9 * strata, steepK);
        }` : ''}
        float snowC = smoothstep(0.42, 0.62, snowUp * 0.75 + uSnowBias + (snowN1 - 0.5) * 0.55 + (uSnow - 0.5) * 0.7) * uSnowAmt;
        vec3 snowCol = mix(vec3(0.80, 0.86, 0.97), vec3(0.97, 0.98, 1.0), snowN1);
        diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, snowC);`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.62, snowC);`)
      .replace('#include <metalnessmap_fragment>', /* glsl */`#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.0, snowC);`)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        ${glitter ? `{
          vec2 gq = vSnowWPos.xz * 34.0;
          vec2 gcell = floor(gq);
          float gh = fract(sin(dot(gcell, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 vdir = normalize(vViewPosition);
          float dotMask = smoothstep(0.22, 0.05, length(fract(gq) - 0.5 - (vec2(gh, fract(gh * 7.3)) - 0.5) * 0.4));
          float gl = dotMask * smoothstep(0.985, 1.0, fract(gh * 31.7 + dot(vdir, vec3(2.3, 3.1, 1.7)) * 1.2));
          totalEmissiveRadiance += vec3(0.85, 0.92, 1.0) * gl * snowC * smoothstep(0.55, 0.8, snowUp) * 2.2;
        }` : ''}`);
  };
  mat.customProgramCacheKey = () => 'snow' + (glitter ? 'g' : '') + (extra ? extra.key : '');
  return mat;
}
