import * as THREE from "three";
import { ALL_REGIONS, ANATOMY_PALETTE, type MuscleRegion } from "./muscleMapping";

// The character stays on the same neutral gray in both app themes. This keeps
// the illustration close to the approved dark-side reference while preserving
// the anatomical colors as a separate highlight layer.
const MODEL_NEUTRAL = "#8f949e";

// The body and fine silhouette share a single skin transform. Both use the
// continuous normals packed by prepare-pushup.mjs at the rest surface.
const vertexShader = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  #ifdef OUTLINE
    uniform vec2 pixel;
  #else
    attribute vec4 _preziv_soft_0;
    attribute vec4 _preziv_soft_1;
    attribute vec4 _preziv_soft_2;
    uniform vec4 tint[11];
    uniform vec3 base;
    varying vec4 pigment;
    varying vec3 surfaceNormal;
    varying vec3 eye;
    varying float cavity;
  #endif

  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    #include <project_vertex>
    vec3 n = normalize(normalMatrix * objectNormal);
    #ifdef OUTLINE
      // Expand after skinning, in CSS pixels. A bounded offset avoids spikes
      // from nearly view-parallel normals, even at the fingertips.
      gl_Position.xy += n.xy * pixel * gl_Position.w;
      // Place the stroke behind the entire figure. The body's depth masks it
      // at every covered sample, including creases and overlapping limbs.
      gl_Position.z = 0.999 * gl_Position.w;
    #else
      surfaceNormal = n;
      eye = -mvPosition.xyz;
      cavity = _preziv_soft_2.w;
      // Deltas from neutral keep unselected regions inert. The soft weights
      // sum to at most 1. Their shared boundaries interpolate continuously.
      pigment = vec4(base, 0.0)
        + tint[0] * _preziv_soft_0.x + tint[1] * _preziv_soft_0.y
        + tint[2] * _preziv_soft_0.z + tint[3] * _preziv_soft_0.w
        + tint[4] * _preziv_soft_1.x + tint[5] * _preziv_soft_1.y
        + tint[6] * _preziv_soft_1.z + tint[7] * _preziv_soft_1.w
        + tint[8] * _preziv_soft_2.x + tint[9] * _preziv_soft_2.y
        + tint[10] * _preziv_soft_2.z;
    #endif
  }
`;

const fragmentShader = /* glsl */ `
  varying vec4 pigment;
  varying vec3 surfaceNormal;
  varying vec3 eye;
  varying float cavity;

  void main() {
    vec3 n = normalize(surfaceNormal);
    vec3 v = normalize(eye);
    // A key from screen upper left keeps raking across the shoulder blades
    // when looking down. A smaller world-up term grounds the moving figure.
    vec3 key = normalize(vec3(-0.64, 0.65, 0.39) + 0.18 * viewMatrix[1].xyz);
    float light = dot(n, key) - 0.20 * cavity;
    // Keep the three broad cel tones. Blend the boundaries over a small
    // range of light angles, widening the transition on foreshortened faces.
    float footprint = min(fwidth(light), 0.36);
    float aa = length(vec2(0.105, footprint));
    float mid = smoothstep(0.04-aa, 0.04+aa, light);
    float lit = smoothstep(0.58-aa*0.8, 0.58+aa*0.8, light);
    vec3 tone = mix(vec3(0.32, 0.35, 0.405), vec3(0.63, 0.66, 0.72), mid);
    tone = mix(tone, vec3(1.0), lit);
    float facing = clamp(dot(n, v), 0.0, 1.0);
    float contour = 1.0 - smoothstep(0.0, 0.32, facing);
    float fold = smoothstep(0.12, 0.95, cavity);
    // Keep the shadow side of the active muscle readable from below.
    tone = mix(tone, vec3(1.0), 0.28 * pigment.a);
    vec3 color = pigment.rgb * tone * (1.0 - 0.40 * fold);
    color = mix(color, vec3(0.035, 0.044, 0.065), 0.48 * contour);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export function installPushUpMaterial(body: THREE.SkinnedMesh, theme: "light" | "dark" = "dark") {
  const original = body.material;
  const base = new THREE.Color();
  const colors = ALL_REGIONS.map((region) => new THREE.Color(ANATOMY_PALETTE[region]));
  const tint = ALL_REGIONS.map(() => new THREE.Vector4());
  const surface = new THREE.ShaderMaterial({
    name: "Push-up cel shading",
    uniforms: { base: { value: base }, tint: { value: tint } },
    vertexShader,
    fragmentShader,
    toneMapped: false,
  });
  const size = new THREE.Vector2();
  const pixel = new THREE.Vector2();
  const outlineColor = new THREE.Color(0.017, 0.021, 0.033);
  const outlineOpacity = { value: 1 };
  const ink = new THREE.ShaderMaterial({
    name: "Push-up silhouette",
    defines: { OUTLINE: 1 },
    uniforms: {
      pixel: { value: pixel },
      outlineColor: { value: outlineColor },
      outlineOpacity,
    },
    vertexShader,
    fragmentShader: /* glsl */ `
      uniform vec3 outlineColor;
      uniform float outlineOpacity;

      void main() {
        gl_FragColor = vec4(outlineColor, outlineOpacity);
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    // At constant depth each sample gets the translucent stroke only once.
    depthFunc: THREE.LessDepth,
    depthWrite: true,
    toneMapped: false,
  });
  const edge = body.clone(false);
  edge.name = "Push-up silhouette";
  edge.layers.set(1);
  edge.material = ink;
  edge.renderOrder = body.renderOrder + 1;
  edge.castShadow = edge.receiveShadow = false;
  edge.onBeforeRender = (gl) => {
    gl.getSize(size);
    pixel.set((2 * 0.95) / size.x, (2 * 0.95) / size.y);
  };
  body.material = surface;
  body.parent?.add(edge);
  const setTheme = (nextTheme: "light" | "dark") => {
    if (nextTheme === "light") {
      // A low-contrast cool gray keeps the silhouette readable without a dark
      // sticker-like border against the light application surface.
      outlineColor.set("#a7adb7");
      outlineOpacity.value = 0.42;
    } else {
      outlineColor.set("#798598");
      outlineOpacity.value = 0.72;
    }
  };
  setTheme(theme);
  return {
    setTheme,
    highlight(active: Set<MuscleRegion>, isolated: boolean, visible: boolean) {
      base.set(MODEL_NEUTRAL).multiplyScalar(visible && isolated ? 0.67 : 1);
      ALL_REGIONS.forEach((region, i) => {
        // Color.sub clamps negatives, so store signed RGB differences in a vector.
        const c = colors[i];
        if (visible && active.has(region)) tint[i].set(c.r - base.r, c.g - base.g, c.b - base.b, 1);
        else tint[i].set(0, 0, 0, 0);
      });
    },
    dispose() {
      edge.removeFromParent();
      body.material = original;
      surface.dispose();
      ink.dispose();
    },
  };
}
