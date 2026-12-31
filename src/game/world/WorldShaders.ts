import * as THREE from 'three';

export function createSunsetSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vDirection = normalize(worldPosition.xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      varying vec3 vDirection;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float value = 0.0;
        float amplitude = 0.5;
        for (int i = 0; i < 4; i++) {
          value += noise(p) * amplitude;
          p *= 2.03;
          amplitude *= 0.5;
        }
        return value;
      }
      void main() {
        vec3 direction = normalize(vDirection);
        float horizon = smoothstep(-0.45, 0.78, direction.y);
        vec3 low = vec3(0.72, 0.30, 0.15);
        vec3 middle = vec3(0.98, 0.64, 0.34);
        vec3 high = vec3(0.16, 0.54, 0.66);
        vec3 sky = mix(low, middle, smoothstep(-0.22, 0.16, direction.y));
        sky = mix(sky, high, horizon * 0.88);

        vec2 cloudUv = direction.xz / max(0.22, direction.y + 1.18);
        float cloud = fbm(cloudUv * 4.6 + vec2(uTime * 0.012, -uTime * 0.006));
        float cloudBand = smoothstep(0.47, 0.76, cloud) * (1.0 - smoothstep(0.64, 0.98, direction.y));
        sky = mix(sky, vec3(1.0, 0.78, 0.54), cloudBand * 0.42);

        vec3 sunDirection = normalize(vec3(-0.52, 0.24, -0.81));
        float sunDistance = length(direction - sunDirection);
        float sunDisc = 1.0 - smoothstep(0.028, 0.044, sunDistance);
        float sunGlow = exp(-sunDistance * 18.0) * 0.65;
        sky += vec3(1.0, 0.52, 0.18) * sunGlow;
        sky = mix(sky, vec3(1.0, 0.9, 0.68), sunDisc);

        float stars = step(0.9978, hash(floor(direction.xz * 720.0 + direction.y * 130.0)));
        stars *= smoothstep(0.18, 0.72, direction.y) * 0.3;
        sky += vec3(0.72, 0.9, 1.0) * stars;
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
}

export function createWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: false,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 displaced = position;
        float waveA = sin(position.x * 0.42 + uTime * 1.15);
        float waveB = cos(position.y * 0.34 - uTime * 0.82);
        float waveC = sin((position.x + position.y) * 0.24 + uTime * 0.58);
        vWave = waveA * 0.48 + waveB * 0.34 + waveC * 0.18;
        displaced.z += vWave * 0.16;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vec2 flow = vUv * vec2(8.0, 5.0);
        float rippleA = sin(flow.x * 2.0 + flow.y * 0.7 + uTime * 1.4);
        float rippleB = cos(flow.y * 2.3 - flow.x * 0.55 - uTime * 0.9);
        float glint = pow(max(0.0, rippleA * rippleB), 5.0);
        float foam = smoothstep(0.75, 0.96, abs(vWave + rippleA * 0.12));
        vec3 deep = vec3(0.015, 0.22, 0.30);
        vec3 shallow = vec3(0.035, 0.57, 0.61);
        vec3 color = mix(deep, shallow, 0.5 + vWave * 0.28);
        color += vec3(0.19, 0.55, 0.54) * glint * 0.36;
        color = mix(color, vec3(0.55, 0.92, 0.82), foam * 0.2);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

export function createWaterfallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.x += sin(uv.y * 10.0 + uTime * 2.2) * 0.055 * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float flow = sin(vUv.y * 42.0 + uTime * 5.2 + sin(vUv.x * 12.0) * 1.8);
        float streak = smoothstep(0.35, 0.92, flow) * 0.28;
        float edge = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
        float alpha = (0.32 + streak) * edge * (0.55 + 0.45 * sin(vUv.y * 3.14159));
        vec3 color = mix(vec3(0.08, 0.46, 0.57), vec3(0.55, 0.94, 0.9), streak);
        gl_FragColor = vec4(color, alpha);
      }
    `,
  });
}

export function createFlameMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.x += sin(uv.y * 9.0 + uTime * 4.4) * uv.y * 0.11;
        p.z += cos(uv.y * 7.0 - uTime * 3.2) * uv.y * 0.05;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float turbulence = sin(vUv.y * 12.0 - uTime * 5.0 + sin(vUv.x * 8.0 + uTime) * 1.8);
        float shape = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.72 + turbulence * 0.035, 1.0, vUv.y));
        float edge = 1.0 - abs(vUv.x - 0.5) * 2.0;
        float alpha = shape * smoothstep(0.0, 0.22, edge);
        vec3 ember = vec3(0.95, 0.16, 0.025);
        vec3 gold = vec3(1.0, 0.72, 0.13);
        vec3 whiteHot = vec3(1.0, 0.96, 0.72);
        vec3 color = mix(ember, gold, smoothstep(0.1, 0.8, vUv.y));
        color = mix(color, whiteHot, smoothstep(0.63, 0.94, vUv.y) * edge);
        gl_FragColor = vec4(color, alpha * 0.95);
      }
    `,
  });
}

export function createPortalMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float radius = length(p);
        float angle = atan(p.y, p.x);
        float twist = angle * 7.0 + radius * 24.0 - uTime * 2.3;
        float bands = sin(twist) * 0.5 + 0.5;
        float spiral = sin(angle * 3.0 - radius * 18.0 + uTime * 1.8);
        float core = exp(-radius * 6.0);
        float rim = exp(-pow((radius - 0.78) * 12.0, 2.0));
        float alpha = (0.18 + bands * 0.36 + rim * 0.58 + core * 0.46) * (1.0 - smoothstep(0.92, 1.0, radius));
        vec3 cyan = vec3(0.04, 0.85, 0.88);
        vec3 violet = vec3(0.44, 0.2, 0.92);
        vec3 gold = vec3(1.0, 0.55, 0.16);
        vec3 color = mix(cyan, violet, bands * 0.75 + 0.1);
        color = mix(color, gold, rim * 0.52);
        color += cyan * max(0.0, spiral) * 0.18;
        gl_FragColor = vec4(color, alpha);
      }
    `,
  });
}

export function attachWindToStandardMaterial(material: THREE.MeshStandardMaterial): { value: number } {
  const uniform = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAetherWindTime = uniform;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      '#include <common>\nuniform float uAetherWindTime;',
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
        transformed.x += sin(uAetherWindTime + position.y * 4.6 + position.x * 1.7) * position.y * 0.09;
        transformed.z += cos(uAetherWindTime * 0.83 + position.y * 3.2) * position.y * 0.035;`,
    );
  };
  material.customProgramCacheKey = () => 'aetherfall-wind-standard-v1';
  return uniform;
}

export function setShaderTime(material: THREE.Material, time: number): void {
  const candidate = material as THREE.ShaderMaterial;
  const uniform = candidate.uniforms?.uTime;
  if (uniform) uniform.value = time;
}
