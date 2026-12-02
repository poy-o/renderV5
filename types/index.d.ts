export interface R5Settings {
  antiAlias: boolean;
  antiAliasScale: number;
  fps: number;
  logChanges: number;
  [key: string]: any;
}

export interface InitOptions {
  canvas?: HTMLCanvasElement | string | null;
  container?: HTMLElement | string | null;
  width?: number;
  height?: number;
  fit?: "container" | "window";
  autoResize?: boolean;
  settings?: Partial<R5Settings>;
  wasm?: string | URL | ArrayBuffer | ArrayBufferView | WebAssembly.Module;
  contextAttributes?: WebGLContextAttributes;
  globals?: boolean;
  urlOptions?: boolean;
  force?: boolean;
}

export interface R5Instance {
  Draw: typeof Draw;
  r5: typeof r5;
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext | WebGL2RenderingContext;
  root: Layer;
  superroot: Layer;
  resize: (width: number, height: number) => Promise<void>;
  destroy: () => void;
}

export function init(
  options?: HTMLCanvasElement | string | InitOptions
): Promise<R5Instance>;
export function resize(width: number, height: number): Promise<void>;
export function destroy(): void;

export function deg(d: number): number;
export function print(input: any, shouldReturn?: number): any;

export const r5: {
  settings: R5Settings;
  init: typeof init;
  resize: typeof resize;
  destroy: typeof destroy;
  draw: typeof Draw;
  perf: Record<string, any>;
  quality: Record<string, any>;
  matrix: typeof Matrix;
};

export class Draw {
  static ready: Promise<typeof Draw>;
  static gl: HTMLCanvasElement | null;
  static glctx: WebGLRenderingContext | WebGL2RenderingContext | null;
  static ui: OffscreenCanvas | HTMLCanvasElement | null;
  static uictx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  static root: Layer | null;
  static superroot: Layer | null;
  static dirty: boolean;
  static blurScale: number;
  static buffer: number;
  static renderScale: number;
  static perf: Record<string, any>;
  static quality: Record<string, any>;
  static GL: Record<string, any>;
  static backdrop: Record<string, any>;
  static init: typeof init;
  static resize: typeof resize;
  static destroy: typeof destroy;
  static request(reason?: string): Promise<void>;
  static refresh(layer?: Layer): Promise<void> | false;
  static setFpsCap(f: number): void;
  static setTier(i: number): void;
  static setQualityEnabled(v: boolean): void;
  static setBuffer(v: number): void;
  [key: string]: any;
}

export function initWasm(
  source?: string | URL | ArrayBuffer | ArrayBufferView | WebAssembly.Module
): Promise<WebAssembly.Instance>;
export const Matrix: {
  multMat4(a: ArrayLike<number>, b: ArrayLike<number>): number[];
  multMat3(m1: ArrayLike<number>, m2: ArrayLike<number>): number[];
  invertMat3(m: ArrayLike<number>): number[];
  transformPoint(m: ArrayLike<number>, x: number, y: number): [number, number];
  multVec4(v: ArrayLike<number>, m: ArrayLike<number>): [number, number, number, number];
  extractMat3(m: ArrayLike<number>): number[][];
  rotFromMat(m: number[][]): [number, number, number];
  createMat(opts?: {
    scale?: [number, number, number];
    rotation?: [number, number, number];
    translate?: [number, number, number];
    shear?: [number, number];
    perspective?: [number, number, number];
    fov?: number;
  }): number[];
  makeRot(axis: number, angle: number): number[][];
  applyRot(
    currentRotation: [number, number, number],
    circleRotationDelta: number,
    axis?: number
  ): { matrix: number[]; euler: [number, number, number] };
  identity4(): number[];
  makePos(x: number, y: number, z: number): number[];
  makeScale(x: number, y: number, z: number): number[];
  ortho(l: number, r: number, b: number, t: number, n: number, f: number): number[];
  perspective(fovY: number, aspect: number, n: number, f: number): number[];
  lookAt(eye: number[], target: number[], up: number[]): number[];
  from2D(m: ArrayLike<number>): number[];
  project(mat: ArrayLike<number>, point: [number, number, number?]): { x: number; y: number; z: number };
};
export function recalcPos(
  pos: [number, number],
  bounds: [number, number],
  scale: [number, number],
  fromAnchor: [number, number],
  toAnchor: [number, number]
): Promise<[number, number]>;
export function calcResizePos(
  boundsOld: [number, number],
  boundsNew: [number, number],
  thumb: [number, number],
  anchor: [number, number],
  mul: number,
  rot?: [number, number, number]
): [number, number];
export function computeMeshBounds(
  vertices: ArrayLike<number>
): Promise<{
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}>;

export class Point {
  x: number;
  y: number;
  constructor(x?: number | number[] | string, y?: number);
  [Symbol.iterator](): Generator<number>;
}

export class Point3D extends Array<number> {
  x: number;
  y: number;
  z: number;
  xy: number | null;
  constructor(x?: number | number[] | { x?: number; y?: number; z?: number }, y?: number, z?: number);
}

export class Size {
  width: number;
  height: number;
  constructor(width?: number, height?: number);
}

export class Rect {
  origin: Point;
  size: Size;
  x: number;
  y: number;
  width: number;
  height: number;
  constructor(x?: number | Point, y?: number | Size, w?: number, h?: number);
}

export class Transform3D {
  matrix: number[];
  constructor(props?: Record<string, any>, b?: string);
  static identity(): number[];
  toMatrix(): number[];
  Transform2D(): Transform2D;
  [key: string]: any;
}

export class Transform2D {
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
  constructor(a?: number, b?: number, c?: number, d?: number, tx?: number, ty?: number);
}

export class Color {
  r: number;
  g: number;
  b: number;
  a: number;
  readonly rgb: string;
  readonly rgba: string;
  readonly hex: string;
  readonly hsl: string;
  readonly hsla: string;
  constructor(...args: any[]);
  [Symbol.iterator](): Generator<number>;
  static readonly transparent: Color;
  static readonly clear: Color;
  static readonly black: Color;
  static readonly white: Color;
  static readonly red: Color;
  static readonly green: Color;
  static readonly lime: Color;
  static readonly blue: Color;
  static readonly yellow: Color;
  static readonly orange: Color;
  static readonly pink: Color;
  static readonly brown: Color;
  static readonly purple: Color;
  static readonly magenta: Color;
  static readonly cyan: Color;
  static readonly gray: Color;
  static readonly silver: Color;
  static readonly maroon: Color;
  static readonly olive: Color;
  static readonly navy: Color;
  static readonly teal: Color;
  static readonly gold: Color;
  static hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number };
  static hslToHex(h: number, s: number, l: number): string;
  static rgbToHsl(r: number, g: number, b: number, a?: number): { h: number; s: number; l: number; a: number };
}

export class Controller {
  value: number;
  constructor(initialValue?: number);
  close(): void;
}

export class Motion {
  static animations: Map<string, any>;
  static defaultDuration: number;
  static enabled: boolean;
  static suspendAll: boolean;
  static to(layer: Layer, keypath: string, to: any, opts?: Record<string, any>): any;
  static track(controller: Controller): {
    to(layer: Layer, keypath: string, to: any, range?: [number, number], opts?: Record<string, any>): any;
  };
  static get(layer: Layer, keypath: string): any;
  static kill(layer: Layer, keypath: string): void;
  static suspend(layer: Layer, keypath: string): void;
  static resume(layer: Layer, keypath: string): void;
  static setDuration(duration: number): void;
}

export class Layer {
  static idCounter: number;
  static all: Map<number, Layer>;
  static childrenMap: Map<number, Set<number>>;
  id: number;
  name: string;
  parent: number | null;
  root: boolean;
  position: Point3D;
  bounds: Rect;
  frame: Rect;
  anchorPoint: Point;
  backgroundColor: Color;
  transform: Transform3D;
  opacity: number;
  cornerRadius: number;
  hidden: boolean;
  clip: boolean;
  shaders: Shader[];
  contentsGravity: 'fill' | 'cover' | 'contain';
  blendMode: 'normal' | 'screen' | 'add';
  constructor(opts?: Record<string, any>);
  append<T extends Layer>(ref: T): T;
  addLight(opts?: Light | Record<string, any>): Light;
  addShader(shaderOrType: Shader | string, amount?: number): Shader;
  removeShader(shaderOrIndex: Shader | number): boolean;
  clearShaders(): void;
  delete(recursive?: boolean): void;
  [key: string]: any;
}

export class Volume extends Layer {
  constructor(opts?: Record<string, any>);
}

export class Emitter extends Layer {
  constructor(opts?: Record<string, any>);
}

export class Label extends Layer {
  constructor(opts?: Record<string, any>);
}

export class Bridge extends Layer {
  constructor(opts?: Record<string, any>);
}

export class Model extends Layer {
  constructor(opts?: Record<string, any>);
}

export class Light extends Layer {
  static all: Set<Light>;
  constructor(opts?: Record<string, any>);
}

export class View {
  constructor(opts?: Record<string, any>);
  [key: string]: any;
}

export class Material3D {
  constructor(opts?: Record<string, any>);
  static resetGL(): void;
  [key: string]: any;
}

export const GL3D: Record<string, any>;

export class Track {
  static listeners: Set<(change: any) => void>;
  static [key: string]: any;
}

export function trackObject<T>(obj: T): T;

export class Shader {
  type: string;
  amount: number;
  constructor(type?: string, amount?: number);
  static resetGL(): void;
  [key: string]: any;
}

export class ShaderInstance {
  constructor(...args: any[]);
  [key: string]: any;
}

export class DataTexture {
  constructor(data: ArrayBufferView, width: number, height?: number, opts?: { format?: 'ubyte' | 'float'; filter?: 'nearest' | 'linear' });
  update(data?: ArrayBufferView, width?: number, height?: number): void;
  destroy(gl: WebGLRenderingContext | WebGL2RenderingContext): void;
  [key: string]: any;
}

export class AssetStore {
  static assets: Map<string, any>;
  static [key: string]: any;
}

export class SearchResult extends Array<Layer> {
  readonly first: Layer | null;
  readonly last: Layer | null;
  readonly all: Layer[];
  readonly count: number;
  readonly single: Layer | null;
  static find(query: string | number | RegExp | Record<string, any>): Layer | SearchResult | null;
}

export function search(query: string | number): Layer | null;
export function search(query: RegExp | Record<string, any>): SearchResult;
