# renderV5

Apple CoreAnimation inspired rendering engine for the web, powered by WebGL and AssemblyScript.

## Install

```bash
npm i github:poy-o/renderV5
```

## Quick Start

```js
import "r5"; // registers globals (r5, Layer, Color, Shader, ...)
// import { init, Layer, Color } from "r5"; // named imports also work

await r5.init({ canvas: "#gl" });

const card = new Layer({
  backgroundColor: Color.blue,
  cornerRadius: 20,
});

card.position.x += 10;
card.position.z = 50;

document.root.append(card);
```

## Custom Shaders (`Shader.register`)

Define custom single or multi-pass WebGL shaders (`glsl`, `blur`, `gradientBlur`, `canvas`, `shader`) with typed reactive controls that automatically mark their layer dirty on update:

```js
import { init, Layer, Shader, Rect, Point } from "r5";

const { root } = await init({ canvas: "#gl" });

Shader.register({
  name: "GlowOrb",
  kind: 100,
  ignoresSource: true,
  controls: [
    { name: "color", type: "Color", default: [0.45, 0.3, 1.0, 1.0] },
    { name: "radius", type: "Double", default: 0.22 },
  ],
  getPadding: () => 90,
  passes: [{
    type: "shader",
    fragSrc: `
      precision highp float;
      varying vec2 vUv;
      uniform vec4 uGlowOrb_Color;
      uniform float uGlowOrb_Radius;
      uniform float uTime;

      void main() {
        float d = length(vUv - 0.5);
        float pulse = min(0.28, uGlowOrb_Radius + 0.025 * sin(uTime * 2.5));
        float glow = smoothstep(0.49, pulse * 0.25, d) * smoothstep(pulse + 0.20, pulse * 0.2, d);
        gl_FragColor = vec4(uGlowOrb_Color.rgb * glow * uGlowOrb_Color.a, 1.0);
      }
    `,
  }],
});

const orb = new Layer({
  bounds: new Rect(0, 0, 260, 260),
  position: new Point(window.innerWidth / 2, window.innerHeight / 2),
  blendMode: "screen",
});

const shader = Shader.create("GlowOrb", orb);
orb.shaders = [shader];
root.append(orb);
```

## Layer Hierarchy

Scenes are structured as a tree of layers:

```text
superroot (Viewport)
 └── root (Root)
      └── Layer
           └── Child Layer
```

- Attach layers with `parent.append(child)` (or pass `{ parent: parent.id }` in the constructor).
- Child layers inherit transforms, opacity, visibility, and clipping (`clip: true`) from their ancestors.
- Built-in `Layer` subclasses:
  - `Volume` — 3D perspective/orthographic transform container
  - `Model` + `Material3D` + `Light` — hardware depth-tested 3D meshes with custom GLSL materials & lighting
  - `Emitter` — GPU-batched particle emitter
  - `Label` — crisp text rendering
  - `Bridge` — DOM elements synced to 2D/3D layer transforms
- Built-in layer features: per-layer `sampleBackdrop`, `blendMode` (`"normal" | "screen" | "add"`), `contentsGravity` (`"fill" | "cover" | "contain"`), `DataTexture`, and `Motion` / `Controller` animation scrubbing.

## Development

```bash
npm install
npm run dev    # watch AssemblyScript + Vite dev server
npm run build  # compile WASM + bundle library to dist/
```

## License

Non-Commercial Attribution License: see [LICENSE](./LICENSE). Free to fork, modify, and use in non-commercial projects with credit to me (Poy). Commercial use / selling requires permission.
