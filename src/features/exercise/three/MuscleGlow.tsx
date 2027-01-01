import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  FramebufferTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  ShaderMaterial,
  WebGLRenderTarget,
} from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const vertexShader = /* glsl */ `
  varying vec2 coords;
  void main() {
    coords = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

// Read the visible, shaded model once. Only the muscle highlights have
// enough chroma to contribute light, so the gray body and shadow stay quiet.
function createGlow(width: number, height: number, dpr: number) {
  const frame = new FramebufferTexture(Math.floor(width * dpr), Math.floor(height * dpr));
  frame.minFilter = frame.magFilter = LinearFilter;
  const light = new WebGLRenderTarget(Math.ceil(width / 2), Math.ceil(height / 2), {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  });
  const extract = new FullScreenQuad(
    new ShaderMaterial({
      vertexShader,
      uniforms: { frame: { value: frame } },
      fragmentShader: /* glsl */ `
        uniform sampler2D frame;
        varying vec2 coords;
        void main() {
          vec3 c = texture2D(frame,coords).rgb;
          float peak = max(c.r,max(c.g,c.b));
          float chroma = peak - min(c.r,min(c.g,c.b));
          float power = smoothstep(.16,.52,chroma);
          gl_FragColor = vec4(c / max(peak,.01),1.) * power;
        }
      `,
    }),
  );
  const halo = new FullScreenQuad(
    new ShaderMaterial({
      vertexShader,
      uniforms: { lightMap: { value: light.texture } },
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
      fragmentShader: /* glsl */ `
        uniform sampler2D lightMap;
        varying vec2 coords;
        vec4 blur(float level) {
          vec2 d = .5 / vec2(textureSize(lightMap,int(level)));
          return .25 * (textureLod(lightMap,coords+d,level) + textureLod(lightMap,coords-d,level)
                      + textureLod(lightMap,coords+vec2(d.x,-d.y),level)
                      + textureLod(lightMap,coords+vec2(-d.x,d.y),level));
        }
        void main() {
          gl_FragColor = .10 * blur(2.) + .075 * blur(3.);
        }
      `,
    }),
  );
  return { frame, light, extract, halo };
}

export function MuscleGlow() {
  const { width, height } = useThree((state) => state.size);
  const dpr = useThree((state) => state.viewport.dpr);
  const glow = useMemo(() => createGlow(width, height, dpr), [width, height, dpr]);
  useEffect(
    () => () => {
      glow.frame.dispose();
      glow.light.dispose();
      for (const pass of [glow.extract, glow.halo]) {
        pass.material.dispose();
        pass.dispose();
      }
    },
    [glow],
  );

  useFrame(({ gl, scene, camera }) => {
    gl.render(scene, camera);
    if (!width || !height) return;
    const autoClear = gl.autoClear;
    try {
      gl.copyFramebufferToTexture(glow.frame);
      gl.setRenderTarget(glow.light);
      glow.extract.render(gl);
      gl.setRenderTarget(null);
      gl.autoClear = false;
      glow.halo.render(gl);
    } finally {
      gl.setRenderTarget(null);
      gl.autoClear = autoClear;
    }
  }, 1);
  return null;
}
