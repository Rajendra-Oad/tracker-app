import * as THREE from "three";
import atlas from "../../../data/pushUpAnatomy.json";
import { anatomyColor } from "../anatomyPalette";
import type { MuscleRegion } from "./muscleMapping";

export interface AnatomySelection {
  ids: number[];
  selectedLabel?: string | null;
  primary: string[];
  secondary: string[];
  stabilizers: string[];
}

// Display contrast only. Workout shares are computed separately from the exercise data.
const emphasis = { primary: 1, secondary: 0.42, stabilizer: 0.16 };

export function muscleStrength(
  row: (typeof atlas)[number],
  active: Set<MuscleRegion>,
  isolated: boolean,
  selection?: AnatomySelection,
) {
  if (!row.faces) return 0;
  if (selection?.ids.length) return Number(selection.ids.includes(row.id));
  const label = selection?.selectedLabel?.toLowerCase();
  if (label && isolated) {
    const specific: Record<string, string> = {
      "side shoulders": "Lateral deltoid",
      "front shoulders": "Anterior deltoid",
      "upper traps": "Upper trapezius",
      "upper abs": "Rectus abdominis",
      "lower abs": "Rectus abdominis",
      obliques: "External oblique",
    };
    if (specific[label]) return Number(specific[label] === row.anatomicalName);
  }
  if (
    row.parent === "shoulders" &&
    row.anatomicalName !== "Anterior deltoid" &&
    !selection?.primary
      .concat(selection.secondary)
      .some((n) => n.toLowerCase() === row.anatomicalName.toLowerCase())
  )
    return 0;
  const group = active.has(row.parent as MuscleRegion);
  if (isolated) return Number(group);
  const matches = (name: string) =>
    name.toLowerCase() === row.anatomicalName.toLowerCase() ||
    (name === "Obliques" && row.anatomicalName === "External oblique") ||
    (name === "Rear Deltoid" && row.anatomicalName === "Posterior deltoid");
  if (!selection) return Number(group);
  if (selection.primary.some(matches)) return emphasis.primary;
  if (selection.secondary.some(matches)) return emphasis.secondary;
  const supporting = selection.stabilizers.some(
    (name) => matches(name) || name.toLowerCase() === row.parent,
  );
  return group && supporting ? emphasis.stabilizer : 0;
}

const vertexShader = /* glsl */ `
  #include <common>
  #include <morphtarget_pars_vertex>
  #include <skinning_pars_vertex>
  attribute vec4 _preziv_soft_2;
  varying vec2 coords;
  varying vec3 surfaceNormal;
  varying vec3 eye;
  varying vec3 rest;
  varying float cavity;
  void main() {
    #include <beginnormal_vertex>
    #include <morphnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    #include <skinning_vertex>
    #include <project_vertex>
    surfaceNormal = normalize(normalMatrix * objectNormal);
    eye = -mvPosition.xyz;
    coords = uv;
    rest = position;
    cavity = _preziv_soft_2.w;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D anatomy;
  uniform vec4 colors[71];
  uniform vec3 ink;
  uniform float ratio;
  varying vec2 coords;
  varying vec3 surfaceNormal;
  varying vec3 eye;
  varying vec3 rest;
  varying float cavity;
  // R and G are exact winner and runner-up labels. B is bind-space distance.
  // Orient each distance to the nearest texel's label BEFORE filtering.
  float orient(vec3 sampleData,float region) {
    return sampleData.r == region ? sampleData.b : -sampleData.b;
  }
  void main() {
    ivec2 size = textureSize(anatomy,0);
    vec2 tex = coords * vec2(size) - 0.5;
    ivec2 lo = ivec2(floor(tex));
    vec2 w = fract(tex);
    vec3 a = texelFetch(anatomy,clamp(lo,ivec2(0),size-1),0).rgb;
    vec3 b = texelFetch(anatomy,clamp(lo+ivec2(1,0),ivec2(0),size-1),0).rgb;
    vec3 c = texelFetch(anatomy,clamp(lo+ivec2(0,1),ivec2(0),size-1),0).rgb;
    vec3 d = texelFetch(anatomy,clamp(lo+ivec2(1),ivec2(0),size-1),0).rgb;
    vec3 center = w.y < .5 ? (w.x < .5 ? a : b) : (w.x < .5 ? c : d);
    float id = center.r;
    float dist = .024 * mix(mix(orient(a,id),orient(b,id),w.x),
                            mix(orient(c,id),orient(d,id),w.x),w.y);
    float pixel = max(0.0001,min(length(dFdx(rest)),length(dFdy(rest))));
    float aa = min(.006,pixel * .68);
    vec4 region = colors[int(id*255.+.5)];
    vec4 neighbor = colors[int(center.g*255.+.5)];
    float edgeFocus = max(region.a, neighbor.a);
    // Feather across the label boundary, within the atlas distance range.
    float feather = mix(aa,clamp(pixel * ratio * 2.4,.009,.021),edgeFocus);
    // The paired muscles meet at bind-space X = 0. Taper the blend there
    // to avoid tinting the opposite side when inspecting a single muscle.
    feather = min(feather,max(aa,abs(rest.x)*.5));
    float coverage = smoothstep(-feather,feather,dist);
    vec4 pigment = mix(neighbor,region,coverage);
    vec3 n = normalize(surfaceNormal);
    float facing = max(0., dot(n,normalize(eye)));
    vec3 key = normalize(vec3(-.64,.65,.39) + .18 * viewMatrix[1].xyz);
    // Three flat paint values. Only soften the light breaks by about one pixel.
    float light = dot(n,key) - .12*cavity;
    float band = clamp(fwidth(light)*.85,.022,.15);
    float mid = smoothstep(.02-band,.02+band,light);
    float lit = smoothstep(.60-band,.60+band,light);
    // A small reflected-light plane keeps facial features readable in shadow.
    vec3 shadow = mix(vec3(.17,.20,.26),vec3(.27,.30,.37),smoothstep(-.42-band,-.42+band,light));
    vec3 tone = mix(shadow,vec3(.56,.61,.70),mid);
    tone = mix(tone,vec3(1.),lit);
    // Keep the muscle hue legible in shadow without printing atlas seams on the body.
    float focus = smoothstep(.48,1.,pigment.a);
    tone = mix(tone,vec3(1.),.23*pigment.a+.38*focus);
    vec3 color = pigment.rgb * tone;
    // Restrict contour accents to the shadow side. On the lit side, grazing
    // normals along the shoulders would otherwise leave broken dark strokes.
    float rim = (1.-mid)*(1.-smoothstep(.02,.18+min(.12,fwidth(facing)),facing));
    // A soft, local glow in the muscle's own hue. Fade to zero before the
    // distance field saturates, keeping inactive regions and the silhouette clean.
    float halo = 1.-smoothstep(0.,.024,abs(dist));
    vec3 glow = mix(neighbor.rgb * neighbor.a,region.rgb * region.a,coverage);
    color += glow * (.035*focus + .10*halo);
    color = mix(color,ink,.52*rim*(1.-pigment.a));
    gl_FragColor = vec4(color,1.);
    #include <colorspace_fragment>
  }
`;

export function installAnatomyMaterial(body: THREE.SkinnedMesh, map: THREE.Texture) {
  const original = body.material;
  const previous = body.onBeforeRender;
  const colors = Array.from({ length: 71 }, () => new THREE.Vector4());
  const ink = new THREE.Color();
  const ratio = { value: 1 };
  const material = new THREE.ShaderMaterial({
    name: "Push-up anatomy",
    vertexShader,
    fragmentShader,
    uniforms: { anatomy: { value: map }, colors: { value: colors }, ink: { value: ink }, ratio },
    toneMapped: false,
  });
  body.material = material;
  body.onBeforeRender = (renderer) => {
    ratio.value = renderer.getPixelRatio();
  };
  return {
    setTheme(theme: "dark" | "light") {
      ink.set(theme === "dark" ? "#303644" : "#353c4b");
    },
    highlight(
      active: Set<MuscleRegion>,
      isolated: boolean,
      visible: boolean,
      selection?: AnatomySelection,
    ) {
      const base = new THREE.Color("#b4bac5").multiplyScalar(visible && isolated ? 0.76 : 1);
      colors[0].set(base.r, base.g, base.b, 0);
      for (const row of atlas) {
        const strength = visible ? muscleStrength(row, active, isolated, selection) : 0;
        const color = base.clone().lerp(new THREE.Color(anatomyColor(row.parent)), strength);
        colors[row.id].set(color.r, color.g, color.b, strength);
      }
    },
    dispose() {
      body.material = original;
      body.onBeforeRender = previous;
      material.dispose();
    },
  };
}
