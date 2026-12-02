import { r5, Draw } from "./main.js";
import { Matrix, computeMeshBounds as wasmComputeMeshBounds } from "./wasm.js";


// primitives
export class Point {
  constructor(x = 0, y = 0) {
    if (Array.isArray(x)) [x, y] = x;
    else if (typeof x === 'string') {
      [x, y] = x.split(',').map(v => +v.trim());
    }
    this.x = +x;
    this.y = +y;
  }

  get [0]() { return this.x }
  set [0](v) { this.x = +v }
  get [1]() { return this.y }
  set [1](v) { this.y = +v }

  *[Symbol.iterator]() {
    yield this.x;
    yield this.y;
  }

  toString() { return `Point(${this.x}, ${this.y})` }
  get [Symbol.toStringTag]() { return 'Point' }
}

export class Point3D extends Array {
  constructor(x = 0, y = 0, z = 0) {
    if (Array.isArray(x)) super(...x)
    else if (typeof x === 'object' && x !== null) super(x.x || 0, x.y || 0, x.z || 0)
    else if (y === 0 && z === 0 && arguments.length === 1) super(x, x, x)
    else super(x, y, z)
  }

  get x() { return this[0] }
  set x(v) { this[0] = v }

  get y() { return this[1] }
  set y(v) { this[1] = v }

  get z() { return this[2] }
  set z(v) { this[2] = v }

  get xy() { return this[0] === this[1] ? this[0] : null }
  set xy(v) { this[0] = this[1] = v }

  toString() { return `Point3D(${this.x}, ${this.y}, ${this.z})` }
  get [Symbol.toStringTag]() { return 'Point3D' }
}

export class Rect {
  constructor(x, y, w, h) {
    if (x instanceof Point && y instanceof Size) {
      this.origin = x;
      this.size = y;
    } else {
      this.origin = new Point(x ?? 0, y ?? 0);
      this.size = new Size(w ?? 0, h ?? 0);
    }
  }

  get x() { return this.origin.x; }
  get y() { return this.origin.y; }
  get width() { return this.size.width; }
  get height() { return this.size.height; }

  set x(v) { this.origin.x = v; }
  set y(v) { this.origin.y = v; }
  set width(v) { this.size.width = v; }
  set height(v) { this.size.height = v; }

  toString() {
    return `Rect(${this.origin.x}, ${this.origin.y}, ${this.size.width}, ${this.size.height})`;
  }

  get [Symbol.toStringTag]() {
    return 'Rect';
  }
}

export class Size {
  constructor(width, height) {
    this.width = width;
    this.height = height;
  }

  toString() {
    return `Size(${this.width}, ${this.height})`;
  }

  get [Symbol.toStringTag]() {
    return 'Size';
  }
}

export class Transform3D {
  constructor(props = {}, b = 'matrix') {
    const identity = Transform3D.identity();

    this[b] = Array.isArray(props[b]) ? props[b].slice() : identity.slice();

    Object.assign(this, props);
  }

  static identity() {
    return [
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1
    ];
  }

  toMatrix() {
    if (typeof this._resolveMatrix === 'function') {
      const resolved = this._resolveMatrix();
      if (Array.isArray(resolved) && resolved.length === 16) return resolved.slice();
    }
    return Array.isArray(this.matrix) && this.matrix.length === 16
      ? this.matrix.slice()
      : Transform3D.identity();
  }

  Transform2D() {
    const m = this.toMatrix();
    return new Transform2D(m[0], m[1], m[4], m[5], m[12], m[13]);
  }

  toString() {
    return `Transform3D(${this.toMatrix().join(', ')})`;
  }

  get [Symbol.toStringTag]() {
    return 'Transform3D';
  }
}


export class Transform2D {
  constructor(a = 1, b = 0, c = 0, d = 1, tx = 0, ty = 0) {
    this.a = a;
    this.b = b;
    this.c = c;
    this.d = d;
    this.tx = tx;
    this.ty = ty;
  }

  toString() {
    return `Transform2D(${this.a}, ${this.b}, ${this.c}, ${this.d}, ${this.tx}, ${this.ty})`;
  }

  get [Symbol.toStringTag]() {
    return 'Transform2D';
  }
}


export class Color {
  constructor(...a) {
    let v = a[0];
    if (v == null) v = 0;

    if (typeof v == 'object') {
      if ('h' in v) {
        let { h, s, l, a: alpha = 1 } = v;
        let [r, g, b] = Color.hslToRgb(h, s, l);
        this[0] = r; this[1] = g; this[2] = b; this[3] = alpha;
      } else {
        let [r, g, b, a2] = Object.values(v);
        this[0] = r || 0; this[1] = g || 0; this[2] = b || 0; this[3] = a2 ?? 1;
      }
    } else if (a.length === 3 || a.length === 4) {
      let [r, g, b, a2] = a;
      this[0] = r || 0; this[1] = g || 0; this[2] = b || 0; this[3] = a2 ?? 1;
    } else {
      this[0] = v; this[1] = 0; this[2] = 0; this[3] = 1;
    }
  }

  get r() { return this[0] } get g() { return this[1] } get b() { return this[2] } get a() { return this[3] }
  set r(v) { this[0] = v } set g(v) { this[1] = v } set b(v) { this[2] = v } set a(v) { this[3] = v }

  clamp255(n) { return Math.max(0, Math.min(255, Math.round(n * 255))) }
  clampHex(n) { return this.clamp255(n).toString(16).padStart(2, '0') }

  get rgb() { return `rgb(${this.clamp255(this.r)},${this.clamp255(this.g)},${this.clamp255(this.b)})` }
  get rgba() { return `rgba(${this.clamp255(this.r)},${this.clamp255(this.g)},${this.clamp255(this.b)},${this.a})` }
  get hex() { return `#${this.clampHex(this.r)}${this.clampHex(this.g)}${this.clampHex(this.b)}${this.clampHex(this.a)}` }

  get hsl() {
    let [h, s, l] = Color.rgbToHsl(this.r, this.g, this.b);
    return `hsl(${Math.round(h)},${Math.round(s * 100)}%,${Math.round(l * 100)}%)`
  }
  get hsla() {
    let [h, s, l] = Color.rgbToHsl(this.r, this.g, this.b);
    return `hsla(${Math.round(h)},${Math.round(s * 100)}%,${Math.round(l * 100)}%,${this.a})`
  }

  toString() { return `Color(${this.r}, ${this.g}, ${this.b}, ${this.a})` }
  *[Symbol.iterator]() { yield this.r; yield this.g; yield this.b; yield this.a; }
  get [Symbol.toStringTag]() { return 'Color' }

  // static helpers
  static _solid(r, g, b, a = 1) { return new Color(r / 255, g / 255, b / 255, a) }

  static get transparent() { return new Color(0, 0, 0, 0) }
  static get clear() { return new Color(0, 0, 0, 0) }
  static get black() { return Color._solid(0, 0, 0) }
  static get white() { return Color._solid(255, 255, 255) }
  static get red() { return Color._solid(255, 0, 0) }
  static get green() { return Color._solid(0, 128, 0) }
  static get lime() { return Color._solid(0, 255, 0) }
  static get blue() { return Color._solid(0, 0, 255) }
  static get yellow() { return Color._solid(255, 255, 0) }
  static get orange() { return Color._solid(255, 165, 0) }
  static get pink() { return Color._solid(255, 192, 203) }
  static get brown() { return Color._solid(165, 42, 42) }
  static get purple() { return Color._solid(128, 0, 128) }
  static get magenta() { return Color._solid(255, 0, 255) }
  static get cyan() { return Color._solid(0, 255, 255) }
  static get gray() { return Color._solid(128, 128, 128) }
  static get silver() { return Color._solid(192, 192, 192) }
  static get maroon() { return Color._solid(128, 0, 0) }
  static get olive() { return Color._solid(128, 128, 0) }
  static get navy() { return Color._solid(0, 0, 128) }
  static get teal() { return Color._solid(0, 128, 128) }
  static get gold() { return Color._solid(255, 215, 0) }

  static hslToRgb(h, s, l) {
    s /= 100; l /= 100
    const a = s * Math.min(l, 1 - l)
    const f = n => {
      const k = (n + h / 30) % 12
      const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)
      return Math.round(255 * color)
    }
    return { r: f(0), g: f(8), b: f(4) }
  }

  static hslToHex(h, s, l) {
    const rgb = Color.hslToRgb(h, s, l)
    return `#${rgb.r.toString(16).padStart(2, '0')}${rgb.g.toString(16).padStart(2, '0')}${rgb.b.toString(16).padStart(2, '0')}`.toUpperCase()
  }

  static rgbToHsl(r, g, b, a = 1) {
    r /= 255; g /= 255; b /= 255
    const max = Math.max(r, g, b), min = Math.min(r, g, b)
    let h, s, l = (max + min) / 2
    if (max === min) { h = s = 0 } else {
      const d = max - min
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
      switch (max) { case r: h = (g - b) / d + (g < b ? 6 : 0); break; case g: h = (b - r) / d + 2; break; case b: h = (r - g) / d + 4; break }
      h /= 6
    }
    return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100), a }
  }

}

// controller
// animation scrubber
export class Controller {
  constructor(initialValue = 0) {
    this._value = initialValue
    this._listeners = new Set()
    this._closed = false
  }

  get value() {
    return this._value
  }

  set value(v) {
    if (this._closed) return
    this._value = v
    for (const fn of this._listeners) fn(v)
  }

  _subscribe(fn) {
    this._listeners.add(fn)
    return () => this._listeners.delete(fn)
  }

  close() {
    this._closed = true
    this._listeners.clear()
  }
}


// animations and stuff
export class Motion {
  static animations = new Map()
  static defaultDuration = 0.25

  static rafId = null
  static rafRunning = false

  static enabled = false
  static suspendAll = false

  static to(layer, keypath, to, opts = {}) {
    if (this.enabled || this.suspendAll) {
      this._set(layer, keypath, to)
      return null
    }

    const anim = {
      layer,
      keypath,

      from: opts.from ?? this.get(layer, keypath),
      to,

      duration: opts.duration ?? this.defaultDuration,
      timing: opts.timing ?? "linear",

      controller: opts.controller ?? null,
      range: opts.range ?? [0, 1],

      smoothing: opts.smoothing ?? 0,

      suspended: false,
      progress: 0,

      startTime: performance.now()
    }

    const key = this._key(layer, keypath)
    this.kill(layer, keypath)
    this.animations.set(key, anim)

    if (anim.controller instanceof Controller) this._attachController(anim)
    if (!this.rafRunning) this._tick()

    return anim
  }

  static track(controller) {
    return {
      to: (layer, keypath, to, range, opts = {}) => {
        return Motion.to(layer, keypath, to, {
          ...opts,
          controller,
          range
        })
      }
    }
  }

  static get(layer, keypath) {
    const key = this._key(layer, keypath)
    const anim = this.animations.get(key)

    if (anim) return anim.currentValue ?? anim.to

    return this._get(layer, keypath)
  }

  static kill(layer, keypath) {
    const key = this._key(layer, keypath)

    const anim = this.animations.get(key)

    if (!anim) return

    if (anim.unsubscribe) anim.unsubscribe()

    this.animations.delete(key)
  }

  static suspend(layer, keypath) {
    const anim = this.animations.get(this._key(layer, keypath))
    if (anim) anim.suspended = true
  }

  static resume(layer, keypath) {
    const anim = this.animations.get(this._key(layer, keypath))
    if (anim) anim.suspended = false
  }

  static _attachController(anim) {
    anim.unsubscribe = anim.controller._subscribe(progress => {
      if (anim.suspended) return
      const [start, end] = anim.range
      let t = (progress - start) / (end - start)

      t = Math.max(0, Math.min(1, t))
      const eased = this._ease(t, anim.timing)
      const value = this._interpolate(
        anim.from,
        anim.to,
        eased
      )

      anim.currentValue = value

      if (anim.smoothing > 0)
        this._animateValue(
          anim.layer,
          anim.keypath,
          value,
          anim.smoothing
        )
        else {
          this._set(anim.layer, anim.keypath, value)
          Draw.request("Motion.controller")
        }
    })
  }

  static _animateValue(layer, keypath, to, duration) {
    const key = this._key(layer, keypath)
    const existing = this.animations.get(key)

    const anim = {
      layer, keypath,
      from: this.get(layer, keypath),
      to, duration, timing: "linear",
      controller: null, suspended: false,
      progress: 0, startTime: performance.now()
    }

    if (existing?.unsubscribe) existing.unsubscribe()
    this.animations.set(key, anim)
    if (!this.rafRunning) this._tick()
  }

  static _tick() {
    this.rafRunning = true

    const frame = (time) => {
      const completed = []

      for (const [key, anim] of this.animations) {
        if (anim.suspended) continue
        if (anim.controller) continue

        const elapsed = time - anim.startTime

        const t = Math.min(
          elapsed / (anim.duration * 1000),
          1
        )

        anim.progress = t
        const eased = this._ease(t, anim.timing)
        const value = this._interpolate(
          anim.from,
          anim.to,
          eased
        )

        anim.currentValue = value
        this._set(anim.layer, anim.keypath, value)

        if (t >= 1) completed.push(key)
      }

      for (const key of completed) {
        const anim = this.animations.get(key)

        if (anim?.unsubscribe) {
          anim.unsubscribe()
        }

        this.animations.delete(key)
      }

      Draw.request("Motion")

      if (this.animations.size > 0) this.rafId = requestAnimationFrame(frame)
      else {
        this.rafRunning = false
        this.rafId = null
      }
    }

    this.rafId = requestAnimationFrame(frame)
  }

  static _interpolate(from, to, t) {
    if (typeof from === "number" && typeof to === "number") return from + (to - from) * t

    if (from instanceof Point3D && to instanceof Point3D)
      return new Point3D(
        this._interpolate(from.x, to.x, t),
        this._interpolate(from.y, to.y, t),
        this._interpolate(from.z, to.z, t)
      )

    if (from instanceof Point && to instanceof Point)
      return new Point(
        this._interpolate(from.x, to.x, t),
        this._interpolate(from.y, to.y, t)
      )

    if (from instanceof Color && to instanceof Color)
      return new Color(
        this._interpolate(from.r, to.r, t),
        this._interpolate(from.g, to.g, t),
        this._interpolate(from.b, to.b, t),
        this._interpolate(from.a, to.a, t)
      )

    return to
  }

  static _ease(t, type) {
    switch (type) {
      case "easeIn":
        return t * t
      case "easeOut":
        return t * (2 - t)
      case "easeInOut":
        return t < 0.5
          ? 2 * t * t
          : -1 + (4 - 2 * t) * t
      case "easeOutBack": {
        const c1 = 1.70158
        const c3 = c1 + 1

        return (
          1 +
          c3 * Math.pow(t - 1, 3) +
          c1 * Math.pow(t - 1, 2)
        )
      }
      case "linear":
      default:
        return t
    }
  }

  static _key(layer, keypath) {
    return `${layer.id}.${keypath}`
  }

  static _get(obj, keypath) {
    return keypath
      .split(".")
      .reduce((o, k) => o[k], obj)
  }

  static _set(obj, keypath, value) {
    const parts = keypath.split(".")
    const finalKey = parts.pop()

    const target = parts.reduce(
      (o, k) => o[k],
      obj
    )

    const desc = Object.getOwnPropertyDescriptor(
      target,
      finalKey
    )

    if (!desc || desc.writable || typeof desc.set === 'function') {
      target[finalKey] = value
    }
  }

  static setDuration(duration) {
    this.defaultDuration = duration
  }
}

//
// silly liquid glass stuff
//
export class Layer {
  static idCounter = -1;
  static all = new Map();
  static childrenMap = new Map();

  static properties = {
    "position": ["Point3D", "Round", new Point3D(0, 0, 0)],
    "position.x": ["Double", "Round", 0],
    "position.y": ["Double", "Round", 0],
    "position.z": ["Double", "Round", 0],

    "bounds": ["Rect", "Round", new Rect(0, 0, 100, 100)],
    "bounds.origin": ["Point", "Round", new Point(0, 0)],
    "bounds.origin.x": ["Double", "Round", 0],
    "bounds.origin.y": ["Double", "Round", 0],
    "bounds.size": ["Size", "Round", new Size(100, 100)],
    "bounds.size.width": ["Double", "Round", 100],
    "bounds.size.height": ["Double", "Round", 100],

    "frame": ["Rect", "Round", new Rect(0, 0, 100, 100)],
    "frame.origin": ["Point", "Round", new Point(0, 0)],
    "frame.origin.x": ["Double", "Round", 0],
    "frame.origin.y": ["Double", "Round", 0],

    "frame.size": ["Rect", "Round", new Rect(0, 0, 100, 100)],
    "frame.size.width": ["Double", "Round", 100],
    "frame.size.height": ["Double", "Round", 100],
    "anchorPoint": ["Point", "Round", new Point(0.5, 0.5)],
    "anchorPoint.x": ["Double", "Round", 0.5],
    "anchorPoint.y": ["Double", "Round", 0.5],

    "transform": ["Transform3D", "Matrix", new Transform3D()],

    "transform.scale.x": ["Double", "Percent", 1],
    "transform.scale.xy": ["Double", "Percent", 1],
    "transform.scale.y": ["Double", "Percent", 1],
    "transform.scale.z": ["Double", "Percent", 1],

    "transform.rotation.x": ["Double", "Degree", 0],
    "transform.rotation.y": ["Double", "Degree", 0],
    "transform.rotation.z": ["Double", "Degree", 0],

    "transform.shear.x": ["Double", "Degree", 0],
    "transform.shear.y": ["Double", "Degree", 0],

    "transform.translate.x": ["Double", "Round", 0],
    "transform.translate.y": ["Double", "Round", 0],
    "transform.translate.z": ["Double", "Round", 0],

    "transform.perspective.x": ["Double", "Round", 0],
    "transform.perspective.y": ["Double", "Round", 0],
    "transform.perspective.z": ["Double", "Round", 0],
    "transform.fov": ["Double", "Degree", 0],

    "opacity": ["Double", "Percent", 1],
    "src": ["Image", "Image", null],
    "backgroundColor": ["Color", "Color", new Color(0, 0, 0, 0)],
    "cornerRadius": ["Double", "Round", 0],
  };

  // fallbacks for when Track.installLayer() blows up
  get transform() {
    return this._transform;
  }

  set transform(value) {
    this._transform = this.normalizeTransformValue(value);
  }

  get position() {
    return this._position;
  }

  set position(value) {
    this._position = this.normalizePositionValue(value);
  }

  normalizePositionValue(position) {
    const p = position && typeof position === 'object' ? position : {};
    const z = p.z ?? p[2] ?? this._position?.z ?? 0;
    return new Point3D(
      p.x ?? p[0] ?? 0,
      p.y ?? p[1] ?? 0,
      z
    );
  }

  constructor({
    position = new Point(0, 0), backgroundColor = new Color(0, 0, 0, 0),
    bounds = new Rect(0, 0, 100, 100), parent = null,
    root = false, hidden = false,
    anchorPoint = new Point(0.5, 0.5), transform = {}, name = null, opacity = 1, shaders = [], cornerRadius = 0,
    clip = false, contentsGravity = 'fill', blendMode = 'normal'
  } = {}) {
    // Assign unique ID
    this.id = Layer.idCounter++;
    this.name = name ?? 'New ' + this[Symbol.toStringTag].replace(/([a-z])([A-Z])/g, '$1 $2');;
    this.parent = parent;
    this.root = root;

    // Core properties
    this.position = position;
    this.bounds = bounds;
    this.anchorPoint = anchorPoint;
    this.backgroundColor = backgroundColor;
    this.sampleBackdrop = false;
    this.dirty = false;
    this.hidden = hidden;
    this.cheapHidden = false;
    this.clip = !!clip;
    this.contentsGravity = contentsGravity || 'fill';
    this.blendMode = blendMode || 'normal';
    // cull opt
    this.cullable = true;
    this.opacity = opacity;
    this.cornerRadius = Number.isFinite(cornerRadius) ? cornerRadius : 0;
    this.shaders = Array.isArray(shaders) ? shaders : [shaders];

    this.transform = transform;

    // internal
    this.currentMatrix = [1, 0, 0, 1, 0, 0];
    this.currentAbsoluteTransformMatrix = null;

    this.content = this.createContentTexture();

    Layer.all.set(this.id, this);
    this._ready = true;
  }


  get [Symbol.toStringTag]() {
    return 'Layer'
  }

  get parentLayer() {
    return search(this.parent)
  }

  append(ref) {
    ref.parent = this.id
    ref._localTransformVersion = (ref._localTransformVersion || 0) + 1
    if (ref instanceof Light && this._ready) Draw.request()
    return ref
  }

  addLight(opts = {}) {
    const l = opts instanceof Light ? opts : new Light(opts)
    return this.append(l)
  }

  get lights() {
    return [...Light.all].filter(l => l.parent === this.id)
  }

  addShader(shaderOrType, amount = 1) {
    const shader = shaderOrType instanceof Shader ? shaderOrType : new Shader(shaderOrType, amount);
    this.shaders ??= [];
    this.shaders.push(shader);
    this.dirty = true;
    Draw.request();
    return shader;
  }

  removeShader(shaderOrIndex) {
    if (!this.shaders?.length) return false;
    if (typeof shaderOrIndex === 'number') {
      if (shaderOrIndex < 0 || shaderOrIndex >= this.shaders.length) return false;
      this.shaders.splice(shaderOrIndex, 1);
      this.dirty = true;
      return true;
    }
    const idx = this.shaders.indexOf(shaderOrIndex);
    if (idx === -1) return false;
    this.shaders.splice(idx, 1);
    this.dirty = true;
    return true;
  }

  clearShaders() {
    this.shaders = [];
    this.dirty = true;
  }

  get frame() {
    return new Rect(
      this.position.x,
      this.position.y,
      this.bounds.width,
      this.bounds.height
    )
  }

  set frame(r) {
    const layer = this
    if (!r) return
    if (r.x != null) layer.position.x = r.x
    if (r.y != null) layer.position.y = r.y
    if (r.width != null) layer.bounds.width = r.width
    if (r.height != null) layer.bounds.height = r.height
  }



  delete(recursive = false) {
    // `children` is null (not []) for leaf layers.
    const kids = this.children ?? [];
    if (recursive) kids.forEach(c => c.delete(true));
    else kids.forEach(c => { c.parent = null; }); // orphan them

    // remove from parent’s children map
    if (this.parentLayer !== null) {
      const set = Layer.childrenMap.get(this.parent);
      if (set) {
        set.delete(this.id);
        if (set.size === 0) Layer.childrenMap.delete(this.parent);
      }
    }

    Layer.all.delete(this.id);
    Layer.childrenMap.delete(this.id);
  }


  normalizeTransformValue(transform) {
    const source = transform && typeof transform === 'object' ? transform : {};
    const hasExplicitMatrix = Array.isArray(source.matrix) && source.matrix.length === 16;
    const normalized = new Transform3D({
      scale: new Point3D(source.scale ?? [1, 1, 1]),
      rotation: new Point3D(source.rotation ?? [0, 0, 0]),
      translate: new Point3D(source.translate ?? [0, 0, 0]),
      shear: new Point(source.shear ?? [0, 0]),
      perspective: new Point3D(source.perspective ?? [0, 0, 0]),
      fov: source.fov ?? 0,
      matrix: hasExplicitMatrix
        ? source.matrix.slice()
        : Transform3D.identity()
    });
    normalized._resolveMatrix = () => {
      const isIdentityProps =
        normalized.scale[0] === 1 && normalized.scale[1] === 1 && normalized.scale[2] === 1 &&
        normalized.rotation[0] === 0 && normalized.rotation[1] === 0 && normalized.rotation[2] === 0 &&
        normalized.translate[0] === 0 && normalized.translate[1] === 0 && normalized.translate[2] === 0 &&
        normalized.shear[0] === 0 && normalized.shear[1] === 0 &&
        normalized.perspective[0] === 0 && normalized.perspective[1] === 0 && normalized.perspective[2] === 0 &&
        normalized.fov === 0;
      if (hasExplicitMatrix && isIdentityProps) return normalized.matrix.slice();
      return Matrix.createMat(normalized);
    };
    return normalized;
  }
  projectLayerQuad(world4, x, y, width, height, zOffset = 0) {
    // for basic 3d support
    return [
      Matrix.project(world4, [x, y, zOffset]),
      Matrix.project(world4, [x + width, y, zOffset]),
      Matrix.project(world4, [x + width, y + height, zOffset]),
      Matrix.project(world4, [x, y + height, zOffset])
    ];
  }

  createCheckerboard(gl, width, height, color1 = [222, 222, 222, 255], color2 = [181, 181, 181, 255], squareSize = 16, scale = 0.5) {
    const w = Math.max(1, width * scale | 0);
    const h = Math.max(1, height * scale | 0);

    if (this._cachedCheckerboard && this._cachedCheckerboardW === w && this._cachedCheckerboardH === h) {
      return this._cachedCheckerboard;
    }

    if (this._cachedCheckerboard) Draw.glctx.deleteTexture(this._cachedCheckerboard);

    const sq = Math.max(1, squareSize * scale | 0);
    const data = new Uint8Array(w * h * 4);

    // precompute row patterns
    const rowPatterns = [];
    for (let y = 0; y < h; y++) {
      const row = new Uint8Array(w * 4);
      const yBlock = (y / sq | 0) % 2;
      for (let x = 0; x < w; x++) {
        const useFirst = (x / sq | 0) % 2 === yBlock;
        const c = useFirst ? color1 : color2;
        const idx = x * 4;
        row[idx] = c[0]; row[idx + 1] = c[1]; row[idx + 2] = c[2]; row[idx + 3] = c[3];
      }
      rowPatterns.push(row);
    }

    // copy rowPatterns into data
    for (let y = 0; y < h; y++) {
      data.set(rowPatterns[y], y * w * 4);
    }

    const tex = Draw.glctx.createTexture();
    Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, tex);
    Draw.glctx.texImage2D(Draw.glctx.TEXTURE_2D, 0, Draw.glctx.RGBA, w, h, 0, Draw.glctx.RGBA, Draw.glctx.UNSIGNED_BYTE, data);
    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_MIN_FILTER, Draw.glctx.NEAREST);
    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_MAG_FILTER, Draw.glctx.NEAREST);
    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_WRAP_S, Draw.glctx.CLAMP_TO_EDGE);
    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_WRAP_T, Draw.glctx.CLAMP_TO_EDGE);
    Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, null);

    this._cachedCheckerboard = tex;
    this._cachedCheckerboardW = w;
    this._cachedCheckerboardH = h;
    return tex;
  }

  createContentTexture() {
    const w = this.bounds.size.width
    const h = this.bounds.size.height
    const col = this.backgroundColor
    const r = col ? Math.round(col.r * 255) : 0
    const g = col ? Math.round(col.g * 255) : 0
    const b = col ? Math.round(col.b * 255) : 0
    const a = col ? Math.round(col.a * 255) : 0
    const data = new Uint8Array([r, g, b, a])
    const tex = Draw.glctx.createTexture()

    Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, tex)
    Draw.glctx.texImage2D(Draw.glctx.TEXTURE_2D, 0, Draw.glctx.RGBA, 1, 1, 0, Draw.glctx.RGBA, Draw.glctx.UNSIGNED_BYTE, data)
    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_MIN_FILTER, Draw.glctx.NEAREST)
    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_MAG_FILTER, Draw.glctx.NEAREST)
    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_WRAP_S, Draw.glctx.CLAMP_TO_EDGE)
    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_WRAP_T, Draw.glctx.CLAMP_TO_EDGE)
    Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, null)

    // 1x1 bgcolor
    this._contentIsColor = true
    this._colorTexCache = [r, g, b, a]

    return tex
  }

  // trigger reupload
  syncColorTexture() {
    const col = this.backgroundColor
    const r = col ? Math.round(col.r * 255) : 0
    const g = col ? Math.round(col.g * 255) : 0
    const b = col ? Math.round(col.b * 255) : 0
    const a = col ? Math.round(col.a * 255) : 0

    const c = this._colorTexCache
    if (c && c[0] === r && c[1] === g && c[2] === b && c[3] === a) return

    Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, this.content)
    Draw.glctx.texImage2D(Draw.glctx.TEXTURE_2D, 0, Draw.glctx.RGBA, 1, 1, 0, Draw.glctx.RGBA, Draw.glctx.UNSIGNED_BYTE,
      new Uint8Array([r, g, b, a]))
    Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, null)
    this._colorTexCache = [r, g, b, a]
  }

  updateContent(fn) {
    if (this.content.width !== this.bounds.size.width || this.content.height !== this.bounds.size.height) {
      this.content = new OffscreenCanvas(this.bounds.size.width, this.bounds.size.height);
      this._contentIsColor = false;
    }
    const ctx = this.content.getContext('2d');
    ctx.clearRect(0, 0, this.bounds.size.width, this.bounds.size.height);
    fn(ctx);
    // this.dirty = true;
  }

  getLocalTransformMatrix() {
    const isIdentity =
      this.transform.scale[0] === 1 && this.transform.scale[1] === 1 && this.transform.scale[2] === 1 &&
      this.transform.rotation[0] === 0 && this.transform.rotation[1] === 0 && this.transform.rotation[2] === 0 &&
      this.transform.translate[0] === 0 && this.transform.translate[1] === 0 && this.transform.translate[2] === 0 &&
      this.transform.shear[0] === 0 && this.transform.shear[1] === 0 &&
      this.transform.perspective[0] === 0 && this.transform.perspective[1] === 0 && this.transform.perspective[2] === 0 &&
      this.transform.fov === 0;

    if (isIdentity) {
      return [1, 0, 0, 1, 0, 0];
    }

    const matrix = Matrix.createMat(this.transform);

    // concert 4x4 column-major to 2D canvas format
    return [
      matrix[0],   // a (m11)
      matrix[1],   // b (m21)
      matrix[4],   // c (m12)
      matrix[5],   // d (m22)
      matrix[12],  // e (dx)
      matrix[13]   // f (dy)
    ];
  }

  // world 2D affine transform (position + local transform + anchor offset)
  getWorldTransformMatrix() {
    let parentWorld = [1, 0, 0, 1, 0, 0];
    let parentVersion = 0;

    // if layer has parent, inherit their transform too
    if (this.parent !== null && !this.root) {
      const parentLayer = Layer.all.get(this.parent);
      if (parentLayer) {
        parentWorld = parentLayer.getWorldTransformMatrix();
        parentVersion = parentLayer._worldTransformVersion2D || 0;
      }
    }

    if (this._cachedWorldMatrix2D &&
      this._lastLocalVersion2D === (this._localTransformVersion || 0) &&
      this._parentWorldTransformVersion2D === parentVersion) {
      return this._cachedWorldMatrix2D;
    }

    let worldMatrix = parentWorld;

    const anchorOffsetX = this.anchorPoint.x * this.bounds.size.width;
    const anchorOffsetY = this.anchorPoint.y * this.bounds.size.height;
    const positionMatrix = [1, 0, 0, 1, this.position.x - this.bounds.origin.x, this.position.y - this.bounds.origin.y];
    const localMatrix = this.getLocalTransformMatrix();
    const anchorMatrix = [1, 0, 0, 1, -anchorOffsetX, -anchorOffsetY];

    worldMatrix = Matrix.multMat3(worldMatrix, positionMatrix);
    worldMatrix = Matrix.multMat3(worldMatrix, localMatrix);
    worldMatrix = Matrix.multMat3(worldMatrix, anchorMatrix);

    this._cachedWorldMatrix2D = worldMatrix;
    this._lastLocalVersion2D = this._localTransformVersion || 0;
    this._parentWorldTransformVersion2D = parentVersion;
    this._worldTransformVersion2D = (this._worldTransformVersion2D || 0) + 1;

    return worldMatrix;
  }

  getWorldTransformMatrix4() {
    let parentWorld = Matrix.identity4();
    let parentVersion = 0;

    if (this.parent !== null && !this.root) {
      const parentLayer = Layer.all.get(this.parent);
      if (parentLayer) {
        parentWorld = parentLayer.getWorldTransformMatrix4
          ? parentLayer.getWorldTransformMatrix4()
          : Matrix.from2D(parentLayer.getWorldTransformMatrix());
        parentVersion = parentLayer._worldTransformVersion || 0;
      }
    }

    if (this._cachedWorldMatrix4 &&
      this._lastLocalVersion === (this._localTransformVersion || 0) &&
      this._parentWorldTransformVersion === parentVersion)
      return this._cachedWorldMatrix4;

    let worldMatrix = parentWorld;
    const anchorOffsetX = this.anchorPoint.x * this.bounds.size.width;
    const anchorOffsetY = this.anchorPoint.y * this.bounds.size.height;

    const zPos = this.position.z || 0;
    worldMatrix = Matrix.multMat4(worldMatrix, Matrix.makePos(this.position.x - this.bounds.origin.x, this.position.y - this.bounds.origin.y, zPos));
    worldMatrix = Matrix.multMat4(worldMatrix, this.getLocalTransformMatrix4());
    worldMatrix = Matrix.multMat4(worldMatrix, Matrix.makePos(-anchorOffsetX, -anchorOffsetY, 0));

    this._cachedWorldMatrix4 = worldMatrix;
    this._lastLocalVersion = this._localTransformVersion || 0;
    this._parentWorldTransformVersion = parentVersion;
    this._worldTransformVersion = (this._worldTransformVersion || 0) + 1;

    return worldMatrix;
  }

  getLocalTransformMatrix4() {
    if (!this.transform.scale) {
      this.transform = this.transform;
    }
    const isIdentity =
      this.transform.scale[0] === 1 && this.transform.scale[1] === 1 && this.transform.scale[2] === 1 &&
      this.transform.rotation[0] === 0 && this.transform.rotation[1] === 0 && this.transform.rotation[2] === 0 &&
      this.transform.translate[0] === 0 && this.transform.translate[1] === 0 && this.transform.translate[2] === 0 &&
      this.transform.shear[0] === 0 && this.transform.shear[1] === 0 &&
      this.transform.perspective[0] === 0 && this.transform.perspective[1] === 0 && this.transform.perspective[2] === 0 &&
      this.transform.fov === 0;

    if (isIdentity) {
      return Matrix.identity4();
    }

    const m = this instanceof Volume
      ? Matrix.createMat(this.transform)
      : Matrix.createMat({ ...this.transform, scale: [this.transform.scale.x, this.transform.scale.y, 0] });
    Track.derived(() => { this.transform.matrix = m; });

    return m;
  }

  async worldToLocal(worldX, worldY) {
    if (!this._worldMatrix2DCache || this._worldMatrix2DCacheFrame !== Draw.lastTime) {
      this._worldMatrix2DCache = this.getWorldTransformMatrix();
      this._worldMatrix2DCacheFrame = Draw.lastTime;
    }
    if (!this._worldMatrix2DInverseCache || this._worldMatrix2DInverseCacheFrame !== Draw.lastTime) {
      this._worldMatrix2DInverseCache = Matrix.invertMat3(this._worldMatrix2DCache);
      this._worldMatrix2DInverseCacheFrame = Draw.lastTime;
    }
    return Matrix.transformPoint(this._worldMatrix2DInverseCache, worldX, worldY);
  }

  async localToWorld(localX, localY) {  // mat convert
    if (!this._worldMatrix2DCache || this._worldMatrix2DCacheFrame !== Draw.lastTime) {
      this._worldMatrix2DCache = this.getWorldTransformMatrix();
      this._worldMatrix2DCacheFrame = Draw.lastTime;
    }
    return Matrix.transformPoint(this._worldMatrix2DCache, localX, localY);
  }

  get absolutePosition() {
    if (this.root)
      return { x: this.position.x - this.bounds.origin.x, y: this.position.y - this.bounds.origin.y };
    const p = Layer.all.get(this.parent);
    if (!p)
      return { x: this.position.x - this.bounds.origin.x, y: this.position.y - this.bounds.origin.y };
    const parentAbs = p.absolutePosition;
    return {
      x: parentAbs.x + this.position.x - this.bounds.origin.x,
      y: parentAbs.y + this.position.y - this.bounds.origin.y
    };
  }

  get children() {
    const arr = [...Layer.all.values()].filter(l => l.parent === this.id);
    if (!arr.length) return null;
    arr.toString = () => `[ ${arr.join(", ")} ]`;
    return arr;
  }

  get everyChild() {
    const collect = l => l.children?.flatMap(c => [c, ...collect(c)]) ?? [];
    const arr = collect(this);
    if (!arr.length) return null;
    arr.toString = () => `[ ${arr.join(", ")} ]`;
    return arr;
  }

  getFullWorldMatrix4() {
    // Just return the local world matrix, parents are already included
    return this.getWorldTransformMatrix4();
  }

  _visiblePass() {
    if (this.hidden) { this.cheapHidden = true; return false; }
    let a = Layer.all.get(this.parent);
    while (a) { if (a.hidden || a.cheapHidden) { this.cheapHidden = true; return false; } a = a.parent ? Layer.all.get(a.parent) : null; }
    this.cheapHidden = false;
    return true;
  }

  // used for culling
  getScreenBounds(zBase = 0) {
    const w = this.bounds.size.width, h = this.bounds.size.height;
    if (!(w > 0) || !(h > 0)) return null;

    const hasShaders = !!this.shaders?.length;
    let padX = 0, padY = 0;
    if (hasShaders) {
      const normalized = this.shaders.map(s => Shader._normalize(s)).filter(Boolean);
      const pad = Shader._getPadding(normalized);
      padX = pad.paddingX;
      padY = pad.paddingY;
    }

    const world4 = this.getFullWorldMatrix4();
    const version = this._worldTransformVersion || 0;

    if (!hasShaders && this._sbCache && this._sbVersion === version && this._sbZ === zBase) {
      return this._sbCache;
    }

    const isBackgroundRoot = this.root || this.id === 0 || this.id === -1;
    const zOffset = isBackgroundRoot ? -5000 : zBase;
    const x0 = -padX, y0 = -padY, x1 = w + padX, y1 = h + padY;
    const m = world4;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    for (let i = 0; i < 4; i++) {
      const x = i === 0 || i === 3 ? x0 : x1;
      const y = i < 2 ? y0 : y1;
      const W = m[3] * x + m[7] * y + m[11] * zOffset + m[15];
      const iw = 1 / (W || 1);
      const sx = (m[0] * x + m[4] * y + m[8] * zOffset + m[12]) * iw;
      const sy = (m[1] * x + m[5] * y + m[9] * zOffset + m[13]) * iw;
      if (sx < minX) minX = sx;
      if (sy < minY) minY = sy;
      if (sx > maxX) maxX = sx;
      if (sy > maxY) maxY = sy;
    }
    const bounds = { minX, minY, maxX, maxY };
    if (!hasShaders) {
      this._sbCache = bounds;
      this._sbVersion = version;
      this._sbZ = zBase;
    }
    return bounds;
  }

  // layer not visible?
  isOffscreen(zBase, viewW, viewH, margin = 2) {
    if (this.cullable === false) return false;
    const b = this.getScreenBounds(zBase);
    if (!b) return true;
    return b.maxX < -margin || b.minX > viewW + margin ||
      b.maxY < -margin || b.minY > viewH + margin;
  }

  // layer perhaps visible?
  isOnScreen(viewW, viewH, margin = 2) {
    for (let n = this; n; n = n.parent ? Layer.all.get(n.parent) : null) {
      if (n.root || n.id <= 0) return true;
      if (!n._visiblePass()) return false;
      if ((n.opacity ?? 1) <= 0) return false;
      const b = n.getScreenBounds(0);
      if (b) {
        return !(b.maxX < -margin || b.minX > viewW + margin ||
                 b.maxY < -margin || b.minY > viewH + margin);
      }
    }
    return false;
  }

  async getLayerTexture() {
    if (!this.content || this.bounds.size.width === 0 || this.bounds.size.height === 0) return null;

    if (this.content instanceof WebGLTexture) {
      if (this._contentIsColor) this.syncColorTexture();
      return this.content;
    }

    if (this._cachedContentTexture && this._cachedContentSource === this.content && !this.dirty)
      return this._cachedContentTexture;

    let tex = this._cachedContentTexture;
    if (!tex) {
      tex = Draw.glctx.createTexture();
      this._cachedContentTexture = tex;
    }

    Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, tex);

    if (this.content instanceof OffscreenCanvas || this.content instanceof HTMLCanvasElement)
      Draw.glctx.texImage2D(Draw.glctx.TEXTURE_2D, 0, Draw.glctx.RGBA, Draw.glctx.RGBA, Draw.glctx.UNSIGNED_BYTE, this.content);
    else if (this.content instanceof ImageData)
      Draw.glctx.texImage2D(Draw.glctx.TEXTURE_2D, 0, Draw.glctx.RGBA, this.content.width, this.content.height, 0, Draw.glctx.RGBA, Draw.glctx.UNSIGNED_BYTE, this.content.data);

    else {
      //console.warn("[r5]: Unsupported layer.content type", this.content);
      return null;
    }

    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_MIN_FILTER, Draw.glctx.LINEAR);
    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_MAG_FILTER, Draw.glctx.LINEAR);
    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_WRAP_S, Draw.glctx.CLAMP_TO_EDGE);
    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_WRAP_T, Draw.glctx.CLAMP_TO_EDGE);
    Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, null);

    this._cachedContentSource = this.content;
    this.dirty = false;
    return tex;
  }

  _shadeQuad(lights, m, p0, p1, p2, p3, base, textured, out) {
    const iw = m[15] ? 1 / m[15] : 0;
    const ox = m[12] * iw, oy = m[13] * iw, oz = m[14] * iw;
    const ax = m[0] - ox * m[3], ay = m[1] - oy * m[3], az = m[2] - oz * m[3];
    const bx = m[4] - ox * m[7], by = m[5] - oy * m[7], bz = m[6] - oz * m[7];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const nl = Math.hypot(nx, ny, nz);
    if (nl > 1e-8) { nx /= nl; ny /= nl; nz /= nl; } else { nx = 0; ny = 0; nz = 1; }
    if ((p1.x - p0.x) * (p3.y - p0.y) - (p1.y - p0.y) * (p3.x - p0.x) < 0) {
      nx = -nx; ny = -ny; nz = -nz;
    }

    const n = Math.min(8, lights.length);
    const cen = {
      x: (p0.x + p2.x) * 0.5,
      y: (p0.y + p2.y) * 0.5,
      z: (p0.z + p2.z) * 0.5
    };
    let maxAmb = 0;
    for (let i = 0; i < n; i++) {
      const L = lights[i];
      const w = (L.opacity ?? 1) * (L.color?.a ?? 1);
      if ((L.ambient ?? 0) * w > maxAmb) maxAmb = (L.ambient ?? 0) * w;
    }
    const amb = this.ambient ?? Math.min(1, maxAmb);
    const cam = GL3D.cameraPosition;
    const pts = [p0, p1, p2, p3];

    for (let c = 0; c < 4; c++) {
      const pt = pts[c];
      let dr = amb, dg = amb, db = amb;
      let sr = 0, sg = 0, sb = 0;
      let vx = cam[0] - pt.x, vy = cam[1] - pt.y, vz = cam[2] - pt.z;
      const vl = Math.hypot(vx, vy, vz) || 1;
      vx /= vl; vy /= vl; vz /= vl;

      for (let i = 0; i < n; i++) {
        const L = lights[i];
        const w = (L.opacity ?? 1) * (L.color?.a ?? 1);
        const raw = L.intensity * w;
        const lr0 = L.color?.r ?? 1, lg0 = L.color?.g ?? 1, lb0 = L.color?.b ?? 1;
        const neg = lr0 === 0 && lg0 === 0 && lb0 === 0 && raw > 0;
        const cr = neg ? -raw : lr0 * raw;
        const cg = neg ? -raw : lg0 * raw;
        const cb = neg ? -raw : lb0 * raw;

        let lx, ly, lz, atten = 1;
        if (L.point) {
          const lp = L.getWorldPosition(cen, m);
          const dx = lp[0] - pt.x, dy = lp[1] - pt.y, dz = lp[2] - pt.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist > 1e-4) { lx = dx / dist; ly = dy / dist; lz = dz / dist; }
          else { lx = 0; ly = 0; lz = 1; }
          if (L.range > 0) {
            const d = dist / L.range;
            atten = 1 / (1 + d * d);
          }
        } else {
          const d = L.getDirection(m);
          lx = d[0]; ly = d[1]; lz = d[2];
        }

        const ndotl = nx * lx + ny * ly + nz * lz;
        if (ndotl > 0) {
          const da = ndotl * atten;
          dr += cr * da; dg += cg * da; db += cb * da;
          const specAmt = neg || raw <= 0 ? 0 : (L.specular ?? 0) * raw;
          if (specAmt > 0) {
            let hx = lx + vx, hy = ly + vy, hz = lz + vz;
            const hl = Math.hypot(hx, hy, hz) || 1;
            const nh = Math.max(0, (nx * hx + ny * hy + nz * hz) / hl);
            const s = Math.pow(nh, Math.max(1, L.shininess ?? 32)) * specAmt * atten;
            sr += cr * s; sg += cg * s; sb += cb * s;
          }
        }
      }

      dr = Math.max(0, dr); dg = Math.max(0, dg); db = Math.max(0, db);

      const k = c * 4;
      out[k] = base[0] * dr + sr;
      out[k + 1] = base[1] * dg + sg;
      out[k + 2] = base[2] * db + sb;
      out[k + 3] = base[3];
    }
    return out;
  }

  // Layer.refresh 
  async refresh(zBase = 0, skipDepth = false, renderTex = true, backdropCapture = null, isRecursive = true) {
    if (!this._visiblePass(this)) return null;
    const opacity = this.opacity ?? 1;
    if (opacity <= 0) return null;

    const world4 = this.getFullWorldMatrix4();
    const w = this.bounds.size.width, h = this.bounds.size.height;

    const isBackgroundRoot = this.root || this.id === 0 || this.id === -1;
    const zOffset = isBackgroundRoot ? -5000 : zBase;

    const [p0, p1, p2, p3] = this.projectLayerQuad(world4, 0, 0, w, h, zOffset);

    const baseColor = this._baseColor || (this._baseColor = [0, 0, 0, 0]);
    const bg = this.backgroundColor;
    if (bg) { baseColor[0] = bg[0]; baseColor[1] = bg[1]; baseColor[2] = bg[2]; baseColor[3] = bg[3]; }
    else { baseColor[0] = 0; baseColor[1] = 0; baseColor[2] = 0; baseColor[3] = 0; }
    baseColor[3] *= opacity;

    const hasShaders = !!this.shaders?.length;
    const gravity = this.contentsGravity || 'fill';
    const shouldCompositeInShader = hasShaders || this.cornerRadius > 0 || !!this.sampleBackdrop || gravity !== 'fill';
    const lights = renderTex && !isBackgroundRoot ? Light.forLayer(this) : null;

    let tex = null;
    let sourceSize = null;
    let compositeOffsetX = 0, compositeOffsetY = 0;
    let compositeWidth = w, compositeHeight = h;

    if (this.src) {
      const assetEntry = AssetStore.assets.get(this.src);
      tex = assetEntry?.resource ?? null;
      if (assetEntry && assetEntry.width > 0 && assetEntry.height > 0) {
        sourceSize = [assetEntry.width, assetEntry.height];
      }
    }
    if (!tex && this.content && !(lights && this._contentIsColor && !shouldCompositeInShader)) {
      tex = await this.getLayerTexture();
    }

    const skipSolidForTintedTex = !!tex && !!this.tint;
    const depthWrite = !isBackgroundRoot && !shouldCompositeInShader && (baseColor[3] >= 0.999 || (skipSolidForTintedTex && opacity >= 0.999)) && !skipDepth;

    if (renderTex && !shouldCompositeInShader && !skipSolidForTintedTex && baseColor[3] > 0) {
      const bgCol = lights
        ? this._shadeQuad(lights, world4, p0, p1, p2, p3, baseColor, false, this._litBg || (this._litBg = new Array(16)))
        : baseColor;
      Draw.GL.pushQuad(p0, p1, p2, p3, bgCol, null, depthWrite, null, this.blendMode);
    }

    // Backdrop / Shader Logic
    if (shouldCompositeInShader) {
      // always recompute because dont want delay
      if (!this.dirty && this._cachedCompositeTexture && !backdropCapture && !this.sampleBackdrop) {
        tex = this._cachedCompositeTexture;
        compositeOffsetX = this._cachedCompositeOffsetX;
        compositeOffsetY = this._cachedCompositeOffsetY;
        compositeWidth = this._cachedCompositeWidth;
        compositeHeight = this._cachedCompositeHeight;
      } else {
        if (this._cachedCompositeTexture) {
          if (!Shader.recycleTexture(this._cachedCompositeTexture)) Draw.glctx.deleteTexture(this._cachedCompositeTexture);
          this._cachedCompositeTexture = null;
        }

        let shaderSourceTex = tex;
        let shaderBaseColor = baseColor;

        if (backdropCapture) {
          shaderSourceTex = Draw.backdrop.merge(backdropCapture, tex, baseColor, w, h);
          shaderBaseColor = [0, 0, 0, 0];
        }

        const composite = await Shader.apply(shaderSourceTex, this.shaders, w, h, {
          baseColor: shaderBaseColor,
          cornerRadius: this.cornerRadius,
          contentsGravity: backdropCapture ? 'fill' : gravity,
          sourceSize: backdropCapture ? null : sourceSize,
        });

        if (shaderSourceTex && shaderSourceTex !== tex && composite?.texture !== shaderSourceTex
            && !Draw.backdrop.owns(shaderSourceTex)) {
          Draw.GL.queueTextureCleanup(shaderSourceTex);
        }

        const compositeIsFresh = !!composite?.texture && composite.texture !== shaderSourceTex;
        tex = composite?.texture ?? null;

        if (!this.sampleBackdrop && !Draw.backdrop.owns(tex)) {
          this._cachedCompositeTexture = tex;
          this._cachedCompositeOffsetX = composite?.offsetX ?? 0;
          this._cachedCompositeOffsetY = composite?.offsetY ?? 0;
          this._cachedCompositeWidth = composite?.width ?? w;
          this._cachedCompositeHeight = composite?.height ?? h;
        } else if (compositeIsFresh) Draw.GL.queueTextureCleanup(tex)

        this.dirty = false;
      }
    }

    if (tex) {
      const texColor = this._texColor || (this._texColor = [1, 1, 1, 1]);
      if (this.tint) {
        texColor[0] = this.tint[0] ?? 1;
        texColor[1] = this.tint[1] ?? 1;
        texColor[2] = this.tint[2] ?? 1;
      } else {
        texColor[0] = 1;
        texColor[1] = 1;
        texColor[2] = 1;
      }
      texColor[3] = opacity;
      const [tp0, tp1, tp2, tp3] = this.projectLayerQuad(
        world4, compositeOffsetX, compositeOffsetY,
        compositeWidth, compositeHeight, zOffset
      );

      let customUV = null;
      if (backdropCapture) {
        const bc = backdropCapture;
        const arr = this._customUV || (this._customUV = new Array(12));
        const sx0 = (tp0.x - bc.minX) / bc.w, sy0 = (tp0.y - bc.minY) / bc.h;
        const sx1 = (tp1.x - bc.minX) / bc.w, sy1 = (tp1.y - bc.minY) / bc.h;
        const sx2 = (tp2.x - bc.minX) / bc.w, sy2 = (tp2.y - bc.minY) / bc.h;
        const sx3 = (tp3.x - bc.minX) / bc.w, sy3 = (tp3.y - bc.minY) / bc.h;
        arr[0] = sx0; arr[1] = sy0; arr[2] = sx1; arr[3] = sy1; arr[4] = sx2; arr[5] = sy2;
        arr[6] = sx0; arr[7] = sy0; arr[8] = sx2; arr[9] = sy2; arr[10] = sx3; arr[11] = sy3;
        customUV = arr;
      }

      const tc = lights
        ? this._shadeQuad(lights, world4, tp0, tp1, tp2, tp3, texColor, true, this._litTex || (this._litTex = new Array(16)))
        : texColor;
      Draw.GL.pushQuad(tp0, tp1, tp2, tp3, tc, tex, depthWrite, customUV, this.blendMode);
    }

    // gate to prevent sublayer from drawing two time
    if (isRecursive) {
      for (const child of Layer.all.values()) {
        if (child.parent !== this.id) continue;
        await child.refresh(zBase, skipDepth, renderTex, null, true);
      }
    }

    this.currentAbsoluteTransformMatrix = world4;
    return null;
  }





}

export class Volume extends Layer {
  constructor(opts = {}) {
    super(opts); //inherit
    this.cullable = false;
  }

  get [Symbol.toStringTag]() {
    return 'Volume'
  }

  getWorldTransformMatrix(use3D = false) {
    if (!use3D) {
      let m = [1, 0, 0, 1, 0, 0]
      let parentVersion = 0;
      if (this.parent && !this.root) {
        const p = Layer.all.get(this.parent)
        m = p.getWorldTransformMatrix(false)
        parentVersion = p._worldTransformVersion2D || 0;
      }

      if (this._cachedWorldMatrix2D &&
        this._lastLocalVersion2D === (this._localTransformVersion || 0) &&
        this._parentWorldTransformVersion2D === parentVersion) {
        return this._cachedWorldMatrix2D;
      }

      const ax = this.anchorPoint.x * this.bounds.size.width
      const ay = this.anchorPoint.y * this.bounds.size.height
      m = Matrix.multMat3(m, [1, 0, 0, 1, this.position.x - this.bounds.origin.x, this.position.y - this.bounds.origin.y])
      m = Matrix.multMat3(m, this.getLocalTransformMatrix()) // 2D-only
      m = Matrix.multMat3(m, [1, 0, 0, 1, -ax, -ay])

      this._cachedWorldMatrix2D = m;
      this._lastLocalVersion2D = this._localTransformVersion || 0;
      this._parentWorldTransformVersion2D = parentVersion;
      this._worldTransformVersion2D = (this._worldTransformVersion2D || 0) + 1;
      return m;
    }

    // use3D
    let world = Matrix.identity4()
    let parentVersion = 0;
    if (this.parent && !this.root) {
      const p = Layer.all.get(this.parent)
      world = p instanceof Volume
        ? p.getWorldTransformMatrix(true)
        : Matrix.from2D(p.getWorldTransformMatrix())
      parentVersion = p._worldTransformVersion || 0;
    }

    if (this._cachedWorldMatrix4Alt &&
      this._lastLocalVersion4Alt === (this._localTransformVersion || 0) &&
      this._parentWorldTransformVersion4Alt === parentVersion) {
      return this._cachedWorldMatrix4Alt;
    }

    const ax = this.anchorPoint.x * this.bounds.size.width
    const ay = this.anchorPoint.y * this.bounds.size.height
    const zPos = this.position.z || 0
    world = Matrix.multMat4(world, Matrix.makePos(this.position.x, this.position.y, zPos))
    world = Matrix.multMat4(world, Matrix.createMat(this.transform))
    world = Matrix.multMat4(world, Matrix.makePos(-ax, -ay, 0))

    this._cachedWorldMatrix4Alt = world;
    this._lastLocalVersion4Alt = this._localTransformVersion || 0;
    this._parentWorldTransformVersion4Alt = parentVersion;
    this._worldTransformVersion = (this._worldTransformVersion || 0) + 1;

    return world
  }


  getWorldTransformMatrix4() {
    let parentWorld = Matrix.identity4();
    let parentVersion = 0;

    if (this.parent !== null && !this.root) {
      const p = Layer.all.get(this.parent);
      if (p) {
        parentWorld = p instanceof Volume
          ? p.getWorldTransformMatrix4()
          : Matrix.from2D(p.getWorldTransformMatrix());
        parentVersion = p._worldTransformVersion || 0;
      }
    }

    if (this._cachedWorldMatrix4 &&
      this._lastLocalVersion === (this._localTransformVersion || 0) &&
      this._parentWorldTransformVersion === parentVersion) {
      return this._cachedWorldMatrix4;
    }

    let world = parentWorld;
    const ax = this.anchorPoint.x * this.bounds.size.width;
    const ay = this.anchorPoint.y * this.bounds.size.height;

    const zPos = this.position.z || 0;
    world = Matrix.multMat4(world, Matrix.makePos(this.position.x, this.position.y, zPos));
    world = Matrix.multMat4(world, Matrix.createMat(this.transform));
    world = Matrix.multMat4(world, Matrix.makePos(-ax, -ay, 0));

    this._cachedWorldMatrix4 = world;
    this._lastLocalVersion = this._localTransformVersion || 0;
    this._parentWorldTransformVersion = parentVersion;
    this._worldTransformVersion = (this._worldTransformVersion || 0) + 1;

    return world;
  }

  // Volume.refresh
  async refresh(zBase = 0, skipDepth = false, renderTex = true, backdropCapture = null, isRecursive = true) {
    if (!this._visiblePass(this)) return null;

    const w = this.bounds.size.width;
    const h = this.bounds.size.height;
    const opacity = this.opacity ?? 1;
    if (opacity <= 0) return null;

    // same z-offset logic as standard Layer to keep on same plane
    const isBackgroundRoot = this.root || this.id === 0 || this.id === -1;
    const zOffset = isBackgroundRoot ? -5000 : zBase;

    if (w > 0 && h > 0) {
      // first build matrix
      const world4 = Matrix.multMat4(
        Matrix.makePos(this.position.x - this.bounds.origin.x, this.position.y - this.bounds.origin.y, zOffset),
        this.getLocalTransformMatrix4()
      );

      // then project corner
      const [p0, p1, p2, p3] = this.projectLayerQuad(world4, 0, 0, w, h, 0);

      const color = this.backgroundColor ? [...this.backgroundColor] : [0, 0, 0, 0];
      color[3] *= opacity;

      // last consider writing depth
      const depthWrite = !isBackgroundRoot && color[3] > 0 && !skipDepth;

      if (renderTex) {
        Draw.GL.pushQuad(p0, p1, p2, p3, color, null, depthWrite);
      }

      this.currentAbsoluteTransformMatrix = world4;
    }

    if (isRecursive) {
      for (const child of Layer.all.values()) {
        if (child.parent !== this.id) continue;
        await child.refresh(zBase, skipDepth, renderTex, null, true);
      }
    }

    return null;
  }
}

export class Emitter extends Layer {
  static active = new Set();
  static rafId = null;
  static rafRunning = false;
  static lastTick = null;

  constructor(opts = {}) {
    super({
      ...opts,
      bounds: opts.bounds ?? new Rect(0, 0, 0, 0),
    });
    this.cullable = false;

    this.rate = opts.rate ?? 20;
    this.lifetime = opts.lifetime ?? 1;
    this.speed = opts.speed ?? [60, 140];
    this.angle = opts.angle ?? [0, 360];
    this.tilt = opts.tilt ?? 0;
    this.spread = opts.spread ? new Point3D(opts.spread) : new Point3D(0, 0, 0);
    this.gravity = opts.gravity ? new Point3D(opts.gravity) : new Point3D(0, 0, 0);
    this.drag = opts.drag ?? 0;

    this.size = opts.size ?? { from: 12, to: 0 };
    this.spin = opts.spin ?? 0;
    this.color = opts.color ?? {
      from: new Color(1, 1, 1, 1),
      to: new Color(1, 1, 1, 0),
    };
    this.timing = opts.timing ?? "linear";
    this.src = opts.src ?? null;

    this.controller = opts.controller instanceof Controller ? opts.controller : null;
    this.suspended = !!opts.suspended;

    this.particles = [];
    this._carry = 0;

    if (this.controller) {
      this._unsubscribe = this.controller._subscribe(() => Emitter._ensureTick());
    }

    if (!this.suspended && this.rate > 0) {
      Emitter.active.add(this);
      Emitter._ensureTick();
    }
  }

  createContentTexture() { return null; }

  get [Symbol.toStringTag]() { return 'Emitter'; }

  static _sample(spec, fallback = 0) {
    if (typeof spec === "number") return spec;
    if (Array.isArray(spec) && spec.length >= 2) {
      return spec[0] + Math.random() * (spec[1] - spec[0]);
    }
    return fallback;
  }

  static _endpoints(spec, defaultVal) {
    if (spec && typeof spec === "object" && ("from" in spec || "to" in spec)) {
      const from = spec.from ?? defaultVal;
      const to = spec.to ?? from;
      return [from, to];
    }
    return [spec, spec];
  }

  burst(count = 20) {
    for (let i = 0; i < count; i++) this._spawn();
    Emitter.active.add(this);
    Emitter._ensureTick();
    return this;
  }

  suspend() {
    this.suspended = true;
    return this;
  }

  resume() {
    this.suspended = false;
    if (this.rate > 0 || this.particles.length > 0) {
      Emitter.active.add(this);
      Emitter._ensureTick();
    }
    return this;
  }

  clear() {
    this.particles.length = 0;
    this._carry = 0;
    Draw.request("Emitter.clear");
    return this;
  }

  delete(recursive = false) {
    if (this._unsubscribe) {
      this._unsubscribe();
      this._unsubscribe = null;
    }
    this.particles.length = 0;
    Emitter.active.delete(this);
    super.delete(recursive);
  }

  static suspendAll() {
    for (const e of this.active) e.suspended = true;
  }

  static resumeAll() {
    for (const e of Layer.all.values()) {
      if (e instanceof Emitter) e.resume();
    }
  }

  static killAll() {
    for (const e of this.active) {
      e.particles.length = 0;
      e.suspended = true;
    }
    this.active.clear();
  }

  static _ensureTick() {
    if (!this.rafRunning && this.active.size > 0) {
      this._tick();
    }
  }

  static _tick() {
    this.rafRunning = true;
    this.lastTick = null;

    const frame = (time) => {
      const dt = this.lastTick == null
        ? 1 / 60
        : Math.min(0.1, Math.max(0, (time - this.lastTick) / 1000));
      this.lastTick = time;

      const idle = [];
      let anyUpdated = false;

      for (const emitter of this.active) {
        if (!Layer.all.has(emitter.id)) {
          idle.push(emitter);
          continue;
        }
        const alive = emitter._step(dt);
        if (alive) anyUpdated = true;
        else idle.push(emitter);
      }

      for (const emitter of idle) this.active.delete(emitter);

      if (anyUpdated) Draw.request("Emitter");

      if (this.active.size > 0) {
        this.rafId = requestAnimationFrame(frame);
      } else {
        this.rafRunning = false;
        this.rafId = null;
        this.lastTick = null;
      }
    };

    this.rafId = requestAnimationFrame(frame);
  }

  _spawn() {
    const maxAge = Math.max(0.01, Emitter._sample(this.lifetime, 1));
    const spd = Emitter._sample(this.speed, 100);
    const az = (Emitter._sample(this.angle, 0) * Math.PI) / 180;
    const el = (Emitter._sample(this.tilt, 0) * Math.PI) / 180;
    const cosEl = Math.cos(el);

    const [sizeFromRaw, sizeToRaw] = Emitter._endpoints(this.size, 10);
    const sizeFrom = Emitter._sample(sizeFromRaw, 10);
    const sizeTo = sizeToRaw === sizeFromRaw ? sizeFrom : Emitter._sample(sizeToRaw, 0);

    const [colFromRaw, colToRaw] = Emitter._endpoints(this.color, Color.white);
    const colFrom = colFromRaw instanceof Color ? colFromRaw : new Color(colFromRaw);
    const colTo = colToRaw instanceof Color ? colToRaw : new Color(colToRaw);

    const sx = (Math.random() - 0.5) * (this.spread.x || 0);
    const sy = (Math.random() - 0.5) * (this.spread.y || 0);
    const sz = (Math.random() - 0.5) * (this.spread.z || 0);

    this.particles.push({
      x: sx, y: sy, z: sz,
      vx: spd * cosEl * Math.cos(az),
      vy: spd * cosEl * Math.sin(az),
      vz: spd * Math.sin(el),
      age: 0,
      maxAge,
      rot: 0,
      spin: (Emitter._sample(this.spin, 0) * Math.PI) / 180,
      sizeFrom,
      sizeTo,
      size: sizeFrom,
      colFrom,
      colTo,
      r: colFrom.r, g: colFrom.g, b: colFrom.b, a: colFrom.a,
    });
  }

  _step(dt) {
    const ctrlScale = this.controller ? Math.max(0, this.controller.value) : 1;
    const effectiveRate = this.suspended ? 0 : Math.max(0, this.rate * ctrlScale);

    if (effectiveRate > 0 && this._visiblePass()) {
      this._carry += effectiveRate * dt;
      const count = Math.floor(this._carry);
      this._carry -= count;
      for (let i = 0; i < count; i++) this._spawn();
    }

    if (this.particles.length === 0) {
      return effectiveRate > 0;
    }

    const gx = this.gravity.x || 0;
    const gy = this.gravity.y || 0;
    const gz = this.gravity.z || 0;
    const damp = this.drag > 0 ? Math.max(0, 1 - this.drag * dt) : 1;

    let write = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) continue;

      const t = Motion._ease(Math.min(1, p.age / p.maxAge), this.timing);

      p.vx = (p.vx + gx * dt) * damp;
      p.vy = (p.vy + gy * dt) * damp;
      p.vz = (p.vz + gz * dt) * damp;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += p.spin * dt;

      p.size = p.sizeFrom + (p.sizeTo - p.sizeFrom) * t;
      p.r = p.colFrom.r + (p.colTo.r - p.colFrom.r) * t;
      p.g = p.colFrom.g + (p.colTo.g - p.colFrom.g) * t;
      p.b = p.colFrom.b + (p.colTo.b - p.colFrom.b) * t;
      p.a = p.colFrom.a + (p.colTo.a - p.colFrom.a) * t;

      this.particles[write++] = p;
    }
    this.particles.length = write;

    return this.particles.length > 0 || effectiveRate > 0;
  }

  async refresh(zBase = 0, skipDepth = false, renderTex = true) {
    if (!this._visiblePass() || !renderTex) return null;
    const layerOpacity = this.opacity ?? 1;
    if (layerOpacity <= 0 || this.particles.length === 0) return null;

    const world4 = this.getFullWorldMatrix4();
    const baseZ = zBase + (this.position.z || 0);
    const tex = this.src && typeof AssetStore !== "undefined" ? (AssetStore.get(this.src) ?? null) : null;
    const depthWrite = !skipDepth && !tex;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const hs = p.size * 0.5;
      if (hs <= 0 || p.a <= 0) continue;

      const pz = baseZ + p.z;
      let c0x, c0y, c1x, c1y, c2x, c2y, c3x, c3y;

      if (p.rot !== 0) {
        const cos = Math.cos(p.rot), sin = Math.sin(p.rot);
        const dx = hs * cos, dy = hs * sin;
        c0x = p.x - dx + dy; c0y = p.y - dy - dx;
        c1x = p.x + dx + dy; c1y = p.y + dy - dx;
        c2x = p.x + dx - dy; c2y = p.y + dy + dx;
        c3x = p.x - dx - dy; c3y = p.y - dy + dx;
      } else {
        c0x = p.x - hs; c0y = p.y - hs;
        c1x = p.x + hs; c1y = p.y - hs;
        c2x = p.x + hs; c2y = p.y + hs;
        c3x = p.x - hs; c3y = p.y + hs;
      }

      const p0 = Matrix.project(world4, [c0x, c0y, pz]);
      const p1 = Matrix.project(world4, [c1x, c1y, pz]);
      const p2 = Matrix.project(world4, [c2x, c2y, pz]);
      const p3 = Matrix.project(world4, [c3x, c3y, pz]);

      Draw.GL.pushQuad(p0, p1, p2, p3, [p.r, p.g, p.b, p.a * layerOpacity], tex, depthWrite);
    }

    this.currentAbsoluteTransformMatrix = world4;
    return null;
  }
}

export class View {
  constructor(opts = {}) {
    const target = search(-1);
    Object.assign(target, opts);

    return new Proxy({}, {
      get(_, prop) {
        return target[prop];
      },
      set(_, prop, value) {
        target[prop] = value;
        return true;
      },
      has(_, prop) {
        return prop in target;
      },
      ownKeys() {
        return Reflect.ownKeys(target);
      },
      getOwnPropertyDescriptor(_, prop) {
        return Object.getOwnPropertyDescriptor(target, prop) || { configurable: true, enumerable: true, writable: true, value: undefined };
      }
    });
  }

  get [Symbol.toStringTag]() {
    return 'View';
  }
}

const MATERIAL3D_DEFAULT_VS = `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec2 aUV;
uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;
uniform mat3 uNormalMatrix;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec2 vUV;
void main(){
  vec4 wp = uModel * vec4(aPosition, 1.0);
  float iw = 1.0 / max(wp.w, 0.0001);
  vWorldPos = vec3(wp.xy * iw, wp.z);
  vNormal = normalize(uNormalMatrix * aNormal);
  vUV = aUV;
  gl_Position = uProjection * uView * vec4(vWorldPos, 1.0);
}`;

const MATERIAL3D_DEFAULT_FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec2 vUV;
uniform sampler2D uTexture;
uniform vec4 uBaseColor;
uniform float uOpacity;
uniform vec3 uCameraPos;
uniform vec3 uLightDirection;
void main(){
  vec4 tex = texture2D(uTexture, vUV);
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 l = normalize(uLightDirection);
  float diff = max(dot(n, l), 0.0) * 0.7 + 0.3;
  gl_FragColor = vec4(tex.rgb * uBaseColor.rgb * diff, tex.a * uBaseColor.a * uOpacity);
}`;

const MATERIAL3D_LIT_FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec2 vUV;
uniform sampler2D uTexture;
uniform vec4 uBaseColor;
uniform float uOpacity;
uniform vec3 uCameraPos;
uniform int uLightCount;
uniform float uAmbient;
uniform vec3 uLightDirs[8];
uniform vec3 uLightPos[8];
uniform vec3 uLightColors[8];
uniform vec4 uLightParams[8];
void main(){
  vec4 tex = texture2D(uTexture, vUV);
  vec3 baseRGB = tex.rgb * uBaseColor.rgb;
  float outAlpha = tex.a * uBaseColor.a * uOpacity;

  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(uCameraPos - vWorldPos);

  vec3 totalDiffuse = vec3(uAmbient);
  vec3 totalSpec = vec3(0.0);

  for (int i = 0; i < 8; i++) {
    if (i >= uLightCount) break;
    vec4 params = uLightParams[i];
    vec3 l;
    float atten = 1.0;
    if (params.w > 0.5) {
      vec3 toLight = uLightPos[i] - vWorldPos;
      float dist = length(toLight);
      l = dist > 0.0001 ? toLight / dist : vec3(0.0, 0.0, 1.0);
      if (params.z > 0.0) {
        float d = dist / params.z;
        atten = 1.0 / (1.0 + d * d);
      }
    } else {
      l = normalize(uLightDirs[i]);
    }

    float ndotl = max(dot(n, l), 0.0);
    totalDiffuse += uLightColors[i] * (ndotl * atten);

    if (ndotl > 0.0 && params.x > 0.0) {
      vec3 h = normalize(l + v);
      float spec = pow(max(dot(n, h), 0.0), max(params.y, 1.0));
      totalSpec += uLightColors[i] * (spec * params.x * atten);
    }
  }

  gl_FragColor = vec4(baseRGB * max(totalDiffuse, vec3(0.0)) + max(totalSpec, vec3(0.0)), outAlpha);
}`;

export class Material3D {
  static _programs = new Map();

  static resetGL() {
    Material3D._programs.clear();
  }

  constructor({ vertexShader = null, fragmentShader = null, uniforms = null,
    wantsBackdrop = false, name = null } = {}) {
    this.vertexShader = vertexShader;      // null --> default VS (provides varyings above)
    this.fragmentShader = fragmentShader;  // null --> default FS (lambert + texture)
    this.uniforms = uniforms || {};
    this.wantsBackdrop = !!wantsBackdrop; // material samples uScene (scene behind object)
    this.name = name ?? 'Material3D';
  }

  get [Symbol.toStringTag]() { return 'Material3D'; }

  toString() { return `Material3D(${this.name}${this.wantsBackdrop ? ', backdrop' : ''})`; }

  static _compile(type, src) {
    const s = Draw.glctx.createShader(type);
    Draw.glctx.shaderSource(s, src);
    Draw.glctx.compileShader(s);
    if (!Draw.glctx.getShaderParameter(s, Draw.glctx.COMPILE_STATUS)) {
      const log = Draw.glctx.getShaderInfoLog(s);
      Draw.glctx.deleteShader(s);
      throw new Error(`Material3D shader compile error:\n${log}\n--- source ---\n${src}`);
    }
    return s;
  }

  getProgram() {
    const vsSrc = this.vertexShader ?? MATERIAL3D_DEFAULT_VS;
    const fsSrc = this.fragmentShader ?? MATERIAL3D_DEFAULT_FS;
    const key = vsSrc + '\u0000' + fsSrc;

    let entry = Material3D._programs.get(key);
    if (entry) return entry;

    const vs = Material3D._compile(Draw.glctx.VERTEX_SHADER, vsSrc);
    const fs = Material3D._compile(Draw.glctx.FRAGMENT_SHADER, fsSrc);
    const program = Draw.glctx.createProgram();
    Draw.glctx.attachShader(program, vs);
    Draw.glctx.attachShader(program, fs);
    Draw.glctx.linkProgram(program);
    Draw.glctx.deleteShader(vs);
    Draw.glctx.deleteShader(fs);
    if (!Draw.glctx.getProgramParameter(program, Draw.glctx.LINK_STATUS)) {
      const log = Draw.glctx.getProgramInfoLog(program);
      Draw.glctx.deleteProgram(program);
      throw new Error(`Material3D program link error: ${log}`);
    }

    // lazy cache on first query (name > location|null)
    entry = {
      program,
      uniforms: new Map(),
      aPos: Draw.glctx.getAttribLocation(program, 'aPosition'),
      aNorm: Draw.glctx.getAttribLocation(program, 'aNormal'),
      aUV: Draw.glctx.getAttribLocation(program, 'aUV'),
    };
    Material3D._programs.set(key, entry);
    return entry;
  }

  uniform(entry, name) {
    if (!entry.uniforms.has(name))
      entry.uniforms.set(name, Draw.glctx.getUniformLocation(entry.program, name));
    return entry.uniforms.get(name);
  }

  // bind js value to uniform, inferring GL call from type.
  static _bindValue(loc, value, units) {
    if (value === null || value === undefined || loc === null) return;
    if (typeof value === 'number') { Draw.glctx.uniform1f(loc, value); return; }
    if (typeof value === 'boolean') { Draw.glctx.uniform1i(loc, value ? 1 : 0); return; }
    if (value instanceof Color) {
      Draw.glctx.uniform4f(loc, value.r, value.g, value.b, value.a); return;
    }
    if (value instanceof DataTexture) {
      value.upload(Draw.glctx);
      value = value._glTex;
    }
    if (value instanceof WebGLTexture) {
      const unit = units.next++;
      Draw.glctx.activeTexture(Draw.glctx.TEXTURE0 + unit);
      Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, value);
      Draw.glctx.uniform1i(loc, unit);
      return;
    }
    if (Array.isArray(value)) {
      if (value.length === 2) Draw.glctx.uniform2f(loc, value[0], value[1]);
      else if (value.length === 3) Draw.glctx.uniform3f(loc, value[0], value[1], value[2]);
      else if (value.length === 4) Draw.glctx.uniform4f(loc, value[0], value[1], value[2], value[3]);
      else if (value.length === 9) Draw.glctx.uniformMatrix3fv(loc, false, value);
      else if (value.length === 16) Draw.glctx.uniformMatrix4fv(loc, false, value);
      else Draw.glctx.uniform1fv(loc, value);
    }
  }
}

export let GL3D = (() => {
  let meshCache = new WeakMap();      // mesh object > { posBuf, normBuf, uvBuf, count }
  const _mat = new Float32Array(16);
  const _nrm = new Float32Array(9);
  const _lightDirs = new Float32Array(24);
  const _lightPos = new Float32Array(24);
  const _lightColors = new Float32Array(24);
  const _lightParams = new Float32Array(32);

  let _whiteTex = null, _blackTex = null;

  const getFallbackTex = (r, g, b) => {
    const tex = Draw.glctx.createTexture();
    Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, tex);
    Draw.glctx.texImage2D(Draw.glctx.TEXTURE_2D, 0, Draw.glctx.RGBA, 1, 1, 0, Draw.glctx.RGBA,
      Draw.glctx.UNSIGNED_BYTE, new Uint8Array([r, g, b, 255]));
    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_MIN_FILTER, Draw.glctx.NEAREST);
    Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_MAG_FILTER, Draw.glctx.NEAREST);
    Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, null);
    return tex;
  };

  const getMeshBuffers = (mesh) => {
    let b = meshCache.get(mesh);
    if (b) return b;
    const verts = mesh.vertices;
    const count = verts.length / 3;

    // flat face normals when asset no normals
    let normals = mesh.normals;
    if (!normals || normals.length !== verts.length) {
      normals = new Float32Array(verts.length);
      for (let i = 0; i < count; i += 3) {
        const i0 = i * 3;
        const ax = verts[i0], ay = verts[i0 + 1], az = verts[i0 + 2];
        const bx = verts[i0 + 3], by = verts[i0 + 4], bz = verts[i0 + 5];
        const cx = verts[i0 + 6], cy = verts[i0 + 7], cz = verts[i0 + 8];
        const ux = bx - ax, uy = by - ay, uz = bz - az;
        const vx = cx - ax, vy = cy - ay, vz = cz - az;
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len; ny /= len; nz /= len;
        for (let v = 0; v < 3; v++) {
          normals[i0 + v * 3] = nx;
          normals[i0 + v * 3 + 1] = ny;
          normals[i0 + v * 3 + 2] = nz;
        }
      }
    }

    const uvs = (mesh.uvs && mesh.uvs.length === verts.length / 3 * 2)
      ? mesh.uvs : new Float32Array(count * 2);

    b = { count, posBuf: Draw.glctx.createBuffer(), normBuf: Draw.glctx.createBuffer(), uvBuf: Draw.glctx.createBuffer() };
    Draw.glctx.bindBuffer(Draw.glctx.ARRAY_BUFFER, b.posBuf);
    Draw.glctx.bufferData(Draw.glctx.ARRAY_BUFFER, verts instanceof Float32Array ? verts : new Float32Array(verts), Draw.glctx.STATIC_DRAW);
    Draw.glctx.bindBuffer(Draw.glctx.ARRAY_BUFFER, b.normBuf);
    Draw.glctx.bufferData(Draw.glctx.ARRAY_BUFFER, normals instanceof Float32Array ? normals : new Float32Array(normals), Draw.glctx.STATIC_DRAW);
    Draw.glctx.bindBuffer(Draw.glctx.ARRAY_BUFFER, b.uvBuf);
    Draw.glctx.bufferData(Draw.glctx.ARRAY_BUFFER, uvs instanceof Float32Array ? uvs : new Float32Array(uvs), Draw.glctx.STATIC_DRAW);
    Draw.glctx.bindBuffer(Draw.glctx.ARRAY_BUFFER, null);

    meshCache.set(mesh, b);
    return b;
  };

  const normalMatrix = (m, out) => {
    const iw = m[15] ? 1 / m[15] : 0;
    const ox = m[12] * iw, oy = m[13] * iw, oz = m[14] * iw;
    const ax = m[0] - ox * m[3], ay = m[1] - oy * m[3], az = m[2] - oz * m[3];
    const bx = m[4] - ox * m[7], by = m[5] - oy * m[7], bz = m[6] - oz * m[7];
    const cx = m[8] - ox * m[11], cy = m[9] - oy * m[11], cz = m[10] - oz * m[11];
    const bcx = by * cz - bz * cy, bcy = bz * cx - bx * cz, bcz = bx * cy - by * cx;
    const cax = cy * az - cz * ay, cay = cz * ax - cx * az, caz = cx * ay - cy * ax;
    const abx = ay * bz - az * by, aby = az * bx - ax * bz, abz = ax * by - ay * bx;
    const det = ax * bcx + ay * bcy + az * bcz;
    if (!det || !Number.isFinite(det)) {
      out.set([1, 0, 0, 0, 1, 0, 0, 0, 1]);
      return out;
    }
    const id = 1 / det;
    out[0] = bcx * id; out[1] = bcy * id; out[2] = bcz * id;
    out[3] = cax * id; out[4] = cay * id; out[5] = caz * id;
    out[6] = abx * id; out[7] = aby * id; out[8] = abz * id;
    return out;
  };

  return {
    camera: null,

    _w: 1, _h: 1,
    _view: null,
    _projection: null,
    beginFrame(w, h) {
      this._w = w; this._h = h;
      const cam = this.camera;
      if (cam && cam.fov > 0) {
        this._view = Matrix.lookAt(cam.position, cam.target, cam.up || [0, 1, 0]);
        this._projection = Matrix.perspective(cam.fov, w / h,
          cam.near ?? 1, cam.far ?? 10000);
      } else {
        this._view = Matrix.identity4();
        this._projection = Matrix.ortho(0, w, 0, h, -10000, 10000);
      }
    },

    get cameraPosition() {
      const cam = this.camera;
      if (cam && cam.fov > 0) return cam.position;
      return [this._w / 2, this._h / 2, 10000];
    },


    drawMesh(mesh, opts) {
      if (!mesh || !mesh.vertices?.length || !opts?.material) return;

      Draw.GL.flush();  // draw pending 2D quads first, keep paint order good

      const gl = Draw.glctx;
      const buffers = getMeshBuffers(mesh);
      const entry = opts.material.getProgram();
      const program = entry.program;

      const prevProgram = gl.getParameter(gl.CURRENT_PROGRAM);
      const prevActiveTex = gl.getParameter(gl.ACTIVE_TEXTURE);

      gl.useProgram(program);

      const u = (name) => opts.material.uniform(entry, name);
      const aPos = entry.aPos;
      const aNorm = entry.aNorm;
      const aUV = entry.aUV;

      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.posBuf);
      if (aPos >= 0) { gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0); }
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.normBuf);
      if (aNorm >= 0) { gl.enableVertexAttribArray(aNorm); gl.vertexAttribPointer(aNorm, 3, gl.FLOAT, false, 0, 0); }
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.uvBuf);
      if (aUV >= 0) { gl.enableVertexAttribArray(aUV); gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, 0, 0); }

      const model = opts.model ?? Matrix.identity4();
      const view = this._view ?? Matrix.identity4();
      const proj = this._projection ?? Matrix.ortho(0, this._w, 0, this._h, -10000, 10000);
      const modelView = Matrix.multMat4(view, model);

      _mat.set(modelView);
      let loc = u('uModelView');
      if (loc) gl.uniformMatrix4fv(loc, false, _mat);
      _mat.set(model);
      loc = u('uModel');
      if (loc) gl.uniformMatrix4fv(loc, false, _mat);
      _mat.set(view);
      loc = u('uView');
      if (loc) gl.uniformMatrix4fv(loc, false, _mat);
      _mat.set(proj);
      loc = u('uProjection');
      if (loc) gl.uniformMatrix4fv(loc, false, _mat);
      loc = u('uNormalMatrix');
      if (loc) gl.uniformMatrix3fv(loc, false, normalMatrix(model, _nrm));
      loc = u('uResolution');
      if (loc) gl.uniform2f(loc, this._w, this._h);
      loc = u('uCameraPos');
      if (loc) { const p = this.cameraPosition; gl.uniform3f(loc, p[0], p[1], p[2]); }
      loc = u('uOpacity');
      if (loc) gl.uniform1f(loc, opts.opacity ?? 1);
      loc = u('uTime');
      if (loc) gl.uniform1f(loc, performance.now() / 1000);
      const base = opts.baseColor ?? [1, 1, 1, 1];
      loc = u('uBaseColor');
      if (loc) gl.uniform4f(loc, base[0], base[1], base[2], base[3]);
      loc = u('uTexture');
      if (loc) {
        if (!_whiteTex) _whiteTex = getFallbackTex(255, 255, 255);
        gl.activeTexture(gl.TEXTURE0);
        const sourceTexture = opts.texture instanceof WebGLTexture && opts.texture !== Draw.texScene
          ? opts.texture : _whiteTex;
        gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
        gl.uniform1i(loc, 0);
      }
      loc = u('uScene');
      if (loc) {
        if (!_blackTex) _blackTex = getFallbackTex(0, 0, 0);
        gl.activeTexture(gl.TEXTURE1);
        // Draw.texScene is the current FBO attachment. Only the texPing snapshot is
        // safe to sample while drawing this pass.
        const sceneSource = opts.sceneTexture instanceof WebGLTexture && opts.sceneTexture !== Draw.texScene
          ? opts.sceneTexture : _blackTex;
        gl.bindTexture(gl.TEXTURE_2D, sceneSource);
        gl.uniform1i(loc, 1);
      }

      const lights = opts.lights || null;
      const lightCount = lights ? Math.min(8, lights.length) : 0;
      loc = u('uLightDirection');
      if (loc) {
        if (lightCount > 0) {
          const d0 = lights[0].dir;
          gl.uniform3f(loc, d0[0], d0[1], d0[2]);
        } else {
          gl.uniform3f(loc, 0.3, 0.5, 0.8);
        }
      }
      loc = u('uLightCount');
      if (loc) gl.uniform1i(loc, lightCount);
      loc = u('uAmbient');
      if (loc) gl.uniform1f(loc, opts.ambient ?? 0.25);
      if (lightCount > 0) {
        _lightDirs.fill(0);
        _lightPos.fill(0);
        _lightColors.fill(0);
        _lightParams.fill(0);
        for (let i = 0; i < lightCount; i++) {
          const L = lights[i];
          const i3 = i * 3, i4 = i * 4;
          _lightDirs[i3] = L.dir[0]; _lightDirs[i3 + 1] = L.dir[1]; _lightDirs[i3 + 2] = L.dir[2];
          _lightPos[i3] = L.pos[0]; _lightPos[i3 + 1] = L.pos[1]; _lightPos[i3 + 2] = L.pos[2];
          _lightColors[i3] = L.color[0]; _lightColors[i3 + 1] = L.color[1]; _lightColors[i3 + 2] = L.color[2];
          _lightParams[i4] = L.specular;
          _lightParams[i4 + 1] = L.shininess;
          _lightParams[i4 + 2] = L.range;
          _lightParams[i4 + 3] = L.point ? 1 : 0;
        }
        loc = u('uLightDirs[0]') ?? u('uLightDirs');
        if (loc) gl.uniform3fv(loc, _lightDirs);
        loc = u('uLightPos[0]') ?? u('uLightPos');
        if (loc) gl.uniform3fv(loc, _lightPos);
        loc = u('uLightColors[0]') ?? u('uLightColors');
        if (loc) gl.uniform3fv(loc, _lightColors);
        loc = u('uLightParams[0]') ?? u('uLightParams');
        if (loc) gl.uniform4fv(loc, _lightParams);
      }

      const units = { next: 2 };
      for (const [name, value] of Object.entries({ ...(opts.material.uniforms || {}), ...(opts.uniforms || {}) })) {
        Material3D._bindValue(u(name), value, units);
      }

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(opts.depthWrite === false ? false : true);
      if (opts.cullFace) {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
      }
      gl.drawArrays(gl.TRIANGLES, 0, buffers.count);
      if (opts.cullFace) {
        gl.disable(gl.CULL_FACE);
      }

      if (aPos >= 0) gl.disableVertexAttribArray(aPos);
      if (aNorm >= 0) gl.disableVertexAttribArray(aNorm);
      if (aUV >= 0) gl.disableVertexAttribArray(aUV);
      gl.depthMask(true);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.useProgram(prevProgram);
      gl.activeTexture(prevActiveTex);
    },

    disposeMesh(mesh) {
      const b = meshCache.get(mesh);
      if (!b) return;
      meshCache.delete(mesh);
      Draw.glctx.deleteBuffer(b.posBuf);
      Draw.glctx.deleteBuffer(b.normBuf);
      Draw.glctx.deleteBuffer(b.uvBuf);
    },

    resetGL() {
      meshCache = new WeakMap();
      _whiteTex = null;
      _blackTex = null;
    }
  };
})();

export class Light extends Layer {
  static all = new Set();

  static properties = {
    "position": ["Point3D", "Round", new Point3D(0, 0, 0)],
    "angle": ["Double", "Degree", 0],
    "tilt": ["Double", "Degree", 45],
    "color": ["Color", "Color", new Color(1, 1, 1, 1)],
    "intensity": ["Double", "Round", 1],
    "ambient": ["Double", "Percent", 0.3],
    "specular": ["Double", "Percent", 0.35],
    "shininess": ["Double", "Round", 32],
    "range": ["Double", "Round", 0],
    "point": ["Boolean", "Toggle", false],
    "local": ["Boolean", "Toggle", false],
    "opacity": ["Double", "Percent", 1],
    "suspended": ["Boolean", "Toggle", false],
  };

  static forLayer(layer) {
    if (!Light.all.size || layer.lit === false) return null;
    let out = null;
    for (const l of Light.all) {
      if (l.parent == null || l.hidden || l.suspended || (l.opacity ?? 1) <= 0 || l.intensity === 0) continue;
      for (let id = layer.id; id != null;) {
        if (id === l.parent) { (out ??= []).push(l); break; }
        const n = Layer.all.get(id);
        if (!n || n.root) break;
        id = n.parent;
      }
    }
    return out;
  }

  constructor(opts = {}) {
    super({
      ...opts,
      bounds: new Rect(0, 0, 0, 0),
    });
    this._ready = false;

    this.angle = opts.angle ?? 0;
    this.tilt = opts.tilt ?? 45;
    this.color = opts.color ?? new Color(1, 1, 1, 1);
    this.intensity = opts.intensity ?? 1;
    this.ambient = opts.ambient ?? 0.3;
    this.specular = opts.specular ?? 0.35;
    this.shininess = opts.shininess ?? 32;
    this.point = !!opts.point;
    this.range = opts.range ?? 0;
    this.local = !!opts.local;
    this.suspended = !!opts.suspended;

    Light.all.add(this);
    this._ready = true;
  }

  createContentTexture() { return null; }

  get [Symbol.toStringTag]() { return 'Light'; }

  aim(angle, tilt = this.tilt) {
    this.angle = angle;
    this.tilt = tilt;
    return this;
  }

  suspend() {
    this.suspended = true;
    return this;
  }

  resume() {
    this.suspended = false;
    return this;
  }

  delete(recursive = false) {
    Light.all.delete(this);
    super.delete(recursive);
    if (typeof Draw !== 'undefined') Draw.request();
  }

  getDirection(modelWorld4 = null) {
    const el = ((this.tilt || 0) * Math.PI) / 180;
    const az = ((this.angle || 0) * Math.PI) / 180;
    const cel = Math.cos(el);

    let lx = cel * Math.sin(az);
    let ly = Math.sin(el);
    let lz = cel * Math.cos(az);

    if (this.local) {
      const p = this.parent != null ? Layer.all.get(this.parent) : null;
      const m = (p && !(p instanceof Model)) ? p.getFullWorldMatrix4() : modelWorld4;
      if (m) {
        const iw = m[15] ? 1 / m[15] : 0;
        const ox = m[12] * iw, oy = m[13] * iw, oz = m[14] * iw;
        const rx = (m[0] - ox * m[3]) * lx + (m[4] - ox * m[7]) * ly + (m[8] - ox * m[11]) * lz;
        const ry = (m[1] - oy * m[3]) * lx + (m[5] - oy * m[7]) * ly + (m[9] - oy * m[11]) * lz;
        const rz = (m[2] - oz * m[3]) * lx + (m[6] - oz * m[7]) * ly + (m[10] - oz * m[11]) * lz;
        const len = Math.hypot(rx, ry, rz) || 1;
        return [rx / len, ry / len, rz / len];
      }
    }
    return [lx, ly, lz];
  }

  getWorldPosition(modelCenter = null, modelWorld4 = null) {
    const px = this.position?.x ?? 0;
    const py = this.position?.y ?? 0;
    const pz = this.position?.z ?? 0;
    const p = this.parent != null ? Layer.all.get(this.parent) : null;
    if (p && !(p instanceof Model)) {
      const pt = Matrix.project(p.getFullWorldMatrix4(), [px, py, pz]);
      return [pt.x, pt.y, pt.z];
    }
    if (this.local && modelWorld4) {
      const pt = Matrix.project(modelWorld4, [px, py, pz]);
      return [pt.x, pt.y, pt.z];
    }
    return [
      (modelCenter?.x ?? 0) + px,
      (modelCenter?.y ?? 0) + py,
      (modelCenter?.z ?? 0) + pz,
    ];
  }

  isOnScreen() {
    return this._visiblePass();
  }

  async refresh() { return null; }
}

export class Model extends Layer {
  static MESH_EXTS = new Set(['obj', 'gltf', 'glb', 'bin']);
  static _litMaterial = null;

  static async loadFile(file) {
    const dot = file.name.lastIndexOf('.');
    const ext = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : '';
    const mesh = ext === 'glb'
      ? Model.parseMeshAssetBinary(await file.arrayBuffer(), ext)
      : Model.parseMeshAsset(await file.text(), ext);
    return Model.computeBounds(mesh);
  }

  static async computeBounds(mesh) {
    const bounds = await wasmComputeMeshBounds(mesh.vertices);
    mesh.bounds = bounds;
    mesh.center = {
      x: (bounds.minX + bounds.maxX) / 2,
      y: (bounds.minY + bounds.maxY) / 2,
      z: (bounds.minZ + bounds.maxZ) / 2,
    };
    mesh.size = {
      x: bounds.maxX - bounds.minX,
      y: bounds.maxY - bounds.minY,
      z: bounds.maxZ - bounds.minZ,
    };
    return mesh;
  }

  static parseMeshAsset(text, ext) {
    if (ext === 'obj') return Model.parseOBJ(text);
    const json = JSON.parse(text);
    if (json.asset) return Model.parseGLTF(json, null);
    throw new Error('Unknown mesh format');
  }

  static parseMeshAssetBinary(buffer, ext) {
    if (ext === 'glb') return Model.parseGLB(buffer);
    throw new Error('Unknown binary mesh format');
  }

  static parseOBJ(text) {
    const posPool = [], uvPool = [], normPool = [];
    const outVerts = [], outUVs = [], outNorms = [];

    for (const rawLine of text.split('\n')) {
      const line = rawLine.trim();
      if (!line || line[0] === '#') continue;
      const parts = line.split(/\s+/);

      if (parts[0] === 'v') {
        posPool.push(parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3]));
      } else if (parts[0] === 'vt') {
        uvPool.push(parseFloat(parts[1]), parseFloat(parts[2]));
      } else if (parts[0] === 'vn') {
        normPool.push(parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3]));
      } else if (parts[0] === 'f') {
        const corners = parts.slice(1).map(tok => {
          const segs = tok.split('/');
          const vi = segs[0] ? parseInt(segs[0]) - 1 : -1;
          const ti = segs[1] ? parseInt(segs[1]) - 1 : -1;
          const ni = segs[2] ? parseInt(segs[2]) - 1 : -1;
          return { vi, ti, ni };
        });
        for (let i = 1; i < corners.length - 1; i++) {
          for (const c of [corners[0], corners[i], corners[i + 1]]) {
            const bi = c.vi * 3;
            outVerts.push(posPool[bi], posPool[bi + 1], posPool[bi + 2]);
            if (c.ti >= 0) outUVs.push(uvPool[c.ti * 2], uvPool[c.ti * 2 + 1]);
            else outUVs.push(0, 0);
            if (c.ni >= 0) {
              const bn = c.ni * 3;
              outNorms.push(normPool[bn], normPool[bn + 1], normPool[bn + 2]);
            } else outNorms.push(0, 1, 0);
          }
        }
      }
    }

    return {
      vertices: new Float32Array(outVerts),
      uvs: new Float32Array(outUVs),
      normals: new Float32Array(outNorms),
    };
  }

  static parseGLTF(json, binaryChunk) {
    const prim = json.meshes[0].primitives[0];

    function accessorData(index) {
      const acc = json.accessors[index];
      const bv = json.bufferViews[acc.bufferView];
      const buf = json.buffers[bv.buffer];

      let raw;
      if (binaryChunk && buf.uri === undefined) {
        raw = binaryChunk;
      } else if (buf.uri && buf.uri.startsWith('data:')) {
        const b64 = buf.uri.split(',')[1];
        const bin = atob(b64);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        raw = arr.buffer;
      } else if (buf.uri) {
        const binName = buf.uri.split('/').pop();
        const binAsset = AssetStore.assets.get(binName);
        if (!binAsset || binAsset.type !== 'bin')
          throw new Error(`Missing .bin asset: "${binName}" — upload it alongside the .gltf`);
        raw = binAsset.resource;
      }

      const byteOffset = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
      const compCount = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type];
      const TypedArray = acc.componentType === 5126 ? Float32Array
        : acc.componentType === 5125 ? Uint32Array
          : Uint16Array;
      return new TypedArray(raw, byteOffset, acc.count * compCount);
    }

    const indexData = prim.indices !== undefined ? accessorData(prim.indices) : null;
    const posData = accessorData(prim.attributes.POSITION);
    const uvData = prim.attributes.TEXCOORD_0 !== undefined
      ? accessorData(prim.attributes.TEXCOORD_0) : null;
    const normData = prim.attributes.NORMAL !== undefined
      ? accessorData(prim.attributes.NORMAL) : null;

    const outVerts = [], outUVs = [], outNorms = [];

    function pushVert(i) {
      outVerts.push(posData[i * 3], posData[i * 3 + 1], posData[i * 3 + 2]);
      outUVs.push(uvData ? uvData[i * 2] : 0, uvData ? uvData[i * 2 + 1] : 0);
      outNorms.push(normData ? normData[i * 3] : 0, normData ? normData[i * 3 + 1] : 1, normData ? normData[i * 3 + 2] : 0);
    }

    if (indexData) {
      for (let i = 0; i < indexData.length; i++) pushVert(indexData[i]);
    } else {
      for (let i = 0; i < posData.length / 3; i++) pushVert(i);
    }

    let textureUri = null;
    try {
      const texIndex = json.materials?.[0]?.pbrMetallicRoughness?.baseColorTexture?.index;
      if (texIndex !== undefined) {
        const imgIndex = json.textures[texIndex].source;
        const img = json.images[imgIndex];
        if (img.uri) textureUri = img.uri.split('/').pop();
        else if (img.bufferView !== undefined) textureUri = '__embedded__';
      }
    } catch (e) { }

    return {
      vertices: new Float32Array(outVerts),
      uvs: new Float32Array(outUVs),
      normals: new Float32Array(outNorms),
      textureUri,
    };
  }

  static parseGLB(buffer) {
    const view = new DataView(buffer);
    const jsonLen = view.getUint32(12, true);
    const jsonText = new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLen));
    const json = JSON.parse(jsonText);
    const binOffset = 20 + jsonLen + 8;
    const binChunk = buffer.slice(binOffset);

    return Model.parseGLTF(json, binChunk);
  }

  static _getLitMaterial() {
    if (!this._litMaterial) {
      this._litMaterial = new Material3D({
        fragmentShader: MATERIAL3D_LIT_FS,
        name: "ModelLit",
      });
    }
    return this._litMaterial;
  }

  constructor(opts = {}) {
    super(opts);
    this.modelName = null;
    this.modelTexture = null;
    this.modelColor = [1, 1, 1, 1];
    this.modelScale = 10;
    this.modelOffset = new Point3D(0, 0, 0);
    this.material = null;
    this.materialUniforms = {};
    this.ambient = null;
    this.cullable = false;
  }

  createContentTexture() { return null; }

  get [Symbol.toStringTag]() { return 'Model'; }

  get activeLights() {
    return Light.forLayer(this) || [];
  }

  get hasLights() {
    return !!Light.forLayer(this);
  }

  usesGL3D() {
    return this.material instanceof Material3D || this.hasLights;
  }

  isOnScreen(viewW, viewH, margin = 2) {
    if (!this._visiblePass() || (this.opacity ?? 1) <= 0) return false;
    return !this.isOffscreen(0, viewW, viewH, margin);
  }


  getWorldTransformMatrix4() {
    let parentWorld = Matrix.identity4();
    let parentVersion = 0;

    if (this.parent !== null && !this.root) {
      const p = Layer.all.get(this.parent);
      if (p) {
        parentWorld = p instanceof Volume
          ? p.getWorldTransformMatrix4()
          : Matrix.from2D(p.getWorldTransformMatrix());
        parentVersion = p._worldTransformVersion || 0;
      }
    }

    if (this._cachedWorldMatrix4 &&
      this._lastLocalVersion === (this._localTransformVersion || 0) &&
      this._parentWorldTransformVersion === parentVersion) {
      return this._cachedWorldMatrix4;
    }

    let world = parentWorld;
    const ax = this.anchorPoint.x * this.bounds.size.width;
    const ay = this.anchorPoint.y * this.bounds.size.height;
    const zPos = this.position.z || 0;

    world = Matrix.multMat4(world, Matrix.makePos(this.position.x, this.position.y, zPos));
    world = Matrix.multMat4(world, Matrix.createMat(this.transform));
    world = Matrix.multMat4(world, Matrix.makePos(-ax, -ay, 0));

    this._cachedWorldMatrix4 = world;
    this._lastLocalVersion = this._localTransformVersion || 0;
    this._parentWorldTransformVersion = parentVersion;
    this._worldTransformVersion = (this._worldTransformVersion || 0) + 1;

    return world;
  }

  _transformPoint(world4, mx, my, mz, mesh, fitScale) {
    let nx = mx, ny = my, nz = mz;
    if (mesh && mesh.size) {
      nx = (mx - mesh.center.x) * fitScale;
      ny = (my - mesh.center.y) * fitScale;
      nz = (mz - mesh.center.z) * fitScale;
    }

    nx += this.bounds.size.width / 2 + (this.modelOffset?.x ?? 0);
    ny += this.bounds.size.height / 2 + (this.modelOffset?.y ?? 0);
    nz += (this.modelOffset?.z ?? 0);

    const s = this.modelScale;
    const m = world4;
    const x = m[0] * (nx * s) + m[4] * (ny * s) + m[8] * (nz * s) + m[12];
    const y = m[1] * (nx * s) + m[5] * (ny * s) + m[9] * (nz * s) + m[13];
    const z = m[2] * (nx * s) + m[6] * (ny * s) + m[10] * (nz * s) + m[14];
    const w = m[3] * (nx * s) + m[7] * (ny * s) + m[11] * (nz * s) + m[15];
    const iw = 1 / (w || 1);
    return { x: x * iw, y: y * iw, z };
  }

  _getModelMatrix(world4, mesh) {
    let fitScale = 1;
    if (mesh && mesh.size) {
      const s = mesh.size;
      fitScale = Math.min(
        this.bounds.size.width / (s.x || 1),
        this.bounds.size.height / (s.y || 1)
      );
    }
    const base = [
      this.bounds.size.width / 2 + (this.modelOffset?.x ?? 0),
      this.bounds.size.height / 2 + (this.modelOffset?.y ?? 0),
      (this.modelOffset?.z ?? 0)
    ];
    const c = mesh?.center ?? { x: 0, y: 0, z: 0 };
    let g = Matrix.multMat4(world4, Matrix.makeScale(this.modelScale, this.modelScale, this.modelScale));
    g = Matrix.multMat4(g, Matrix.makePos(base[0], base[1], base[2]));
    g = Matrix.multMat4(g, Matrix.makeScale(fitScale, fitScale, fitScale));
    g = Matrix.multMat4(g, Matrix.makePos(-c.x, -c.y, -c.z));
    return g;
  }

  isOffscreen(zBase, viewW, viewH, margin = 2) {
    const asset = this.modelName ? AssetStore.assets.get(this.modelName) : null;
    const mesh = asset?.type === 'mesh' ? asset.resource : null;
    const bb = mesh?.bounds;
    if (!bb || !mesh.size) return false;

    const world4 = this.getWorldTransformMatrix4();
    const fitScale = Math.min(
      this.bounds.size.width / (mesh.size.x || 1),
      this.bounds.size.height / (mesh.size.y || 1)
    );
    const bx = this.bounds.size.width / 2 + (this.modelOffset?.x ?? 0);
    const by = this.bounds.size.height / 2 + (this.modelOffset?.y ?? 0);
    const bz = this.modelOffset?.z ?? 0;
    const s = this.modelScale;
    const cx = mesh.center.x, cy = mesh.center.y, cz = mesh.center.z;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < 8; i++) {
      const nx = ((i & 1 ? bb.maxX : bb.minX) - cx) * fitScale + bx;
      const ny = ((i & 2 ? bb.maxY : bb.minY) - cy) * fitScale + by;
      const nz = ((i & 4 ? bb.maxZ : bb.minZ) - cz) * fitScale + bz;
      const w = world4[3] * (nx * s) + world4[7] * (ny * s) + world4[11] * (nz * s) + world4[15];
      if (!(w > 0)) return false;
      const px = (world4[0] * (nx * s) + world4[4] * (ny * s) + world4[8] * (nz * s) + world4[12]) / w;
      const py = (world4[1] * (nx * s) + world4[5] * (ny * s) + world4[9] * (nz * s) + world4[13]) / w;
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    return maxX < -margin || minX > viewW + margin ||
      maxY < -margin || minY > viewH + margin;
  }

  async refresh(zBase = 0, skipDepth = false, renderTex = true, backdropCapture = null, isRecursive = true, sceneTex = null) {
    if (!this._visiblePass(this)) return null;

    const opacity = this.opacity ?? 1;
    if (opacity <= 0) return null;

    const isBackgroundRoot = this.root || this.id === 0 || this.id === -1;
    const zOffset = isBackgroundRoot ? -5000 : zBase;

    const world4 = this.getWorldTransformMatrix4();

    this.currentAbsoluteTransformMatrix = world4;

    const activeLights = renderTex && this.modelName ? this.activeLights : [];
    const activeMaterial = this.material instanceof Material3D
      ? this.material
      : (activeLights.length > 0 ? Model._getLitMaterial() : null);

    if (renderTex && this.modelName && activeMaterial) {
      const asset = AssetStore.assets.get(this.modelName);
      if (asset?.type === 'mesh') {
        const mesh = asset.resource;
        const tex = this.modelTexture ? AssetStore.get(this.modelTexture) ?? null : null;
        const color = [
          this.modelColor[0],
          this.modelColor[1],
          this.modelColor[2],
          this.modelColor[3],
        ];
        const depthWrite = !isBackgroundRoot && color[3] > 0 && !skipDepth;

        let lightDescs = null;
        let ambient = this.ambient ?? 0.25;
        if (activeLights.length > 0) {
          let fitScale = 1;
          if (mesh.size) {
            fitScale = Math.min(
              this.bounds.size.width / (mesh.size.x || 1),
              this.bounds.size.height / (mesh.size.y || 1)
            );
          }
          const c = mesh.center ?? { x: 0, y: 0, z: 0 };
          const modelCenter = this._transformPoint(world4, c.x, c.y, c.z, mesh, fitScale);
          let maxAmbient = 0;
          lightDescs = [];
          const limit = Math.min(8, activeLights.length);
          for (let i = 0; i < limit; i++) {
            const L = activeLights[i];
            const weight = (L.opacity ?? 1) * (L.color?.a ?? 1);
            const rawIntensity = L.intensity * weight;
            const cr = L.color?.r ?? 1, cg = L.color?.g ?? 1, cb = L.color?.b ?? 1;
            const isBlackFill = cr === 0 && cg === 0 && cb === 0 && rawIntensity > 0;
            const lightRGB = isBlackFill
              ? [-rawIntensity, -rawIntensity, -rawIntensity]
              : [cr * rawIntensity, cg * rawIntensity, cb * rawIntensity];
            maxAmbient = Math.max(maxAmbient, (L.ambient ?? 0) * weight);
            lightDescs.push({
              dir: L.getDirection(world4),
              pos: L.point ? L.getWorldPosition(modelCenter, world4) : [0, 0, 0],
              color: lightRGB,
              point: !!L.point,
              specular: isBlackFill || rawIntensity <= 0 ? 0 : Math.max(0, (L.specular ?? 0) * rawIntensity),
              shininess: Math.max(1, L.shininess ?? 32),
              range: Math.max(0, L.range ?? 0),
            });
          }
          if (this.ambient == null) {
            ambient = Math.min(1, maxAmbient);
          }
        }

        GL3D.drawMesh(mesh, {
          model: this._getModelMatrix(world4, mesh),
          material: activeMaterial,
          uniforms: this.materialUniforms,
          texture: tex,
          baseColor: color,
          opacity,
          sceneTexture: sceneTex || null,
          depthWrite,
          cullFace: !!this.cullFace,
          lights: lightDescs,
          ambient,
        });
      }
    } else if (renderTex && this.modelName) {
      const asset = AssetStore.assets.get(this.modelName);
      if (asset?.type === 'mesh') {
        const mesh = asset.resource;
        const verts = mesh.vertices;
        const uvArr = mesh.uvs;
        const faceCount = verts.length / 9;

        const tex = this.modelTexture ? AssetStore.get(this.modelTexture) ?? null : null;
        const color = this._unlitColor || (this._unlitColor = [1, 1, 1, 1]);
        color[0] = this.modelColor[0];
        color[1] = this.modelColor[1];
        color[2] = this.modelColor[2];
        color[3] = this.modelColor[3] * opacity;
        const depthWrite = !isBackgroundRoot && color[3] > 0 && !skipDepth;

        let fitScale = 1;
        let cx = 0, cy = 0, cz = 0;
        if (mesh.size) {
          fitScale = Math.min(
            this.bounds.size.width / (mesh.size.x || 1),
            this.bounds.size.height / (mesh.size.y || 1)
          );
          cx = mesh.center.x; cy = mesh.center.y; cz = mesh.center.z;
        }
        const bx = this.bounds.size.width * 0.5 + (this.modelOffset?.x ?? 0);
        const by = this.bounds.size.height * 0.5 + (this.modelOffset?.y ?? 0);
        const bz = this.modelOffset?.z ?? 0;
        const s = this.modelScale;
        const m0 = world4[0], m1 = world4[1], m2 = world4[2], m3 = world4[3];
        const m4 = world4[4], m5 = world4[5], m6 = world4[6], m7 = world4[7];
        const m8 = world4[8], m9 = world4[9], m10 = world4[10], m11 = world4[11];
        const m12 = world4[12], m13 = world4[13], m14 = world4[14], m15 = world4[15];

        const p0 = this._tp0 || (this._tp0 = { x: 0, y: 0, z: 0 });
        const p1 = this._tp1 || (this._tp1 = { x: 0, y: 0, z: 0 });
        const p2 = this._tp2 || (this._tp2 = { x: 0, y: 0, z: 0 });
        const triUV = this._triUV || (this._triUV = new Array(6));

        for (let f = 0; f < faceCount; f++) {
          const base = f * 9;
          const uvBase = f * 6;

          let nx = ((verts[base] - cx) * fitScale + bx) * s;
          let ny = ((verts[base + 1] - cy) * fitScale + by) * s;
          let nz = ((verts[base + 2] - cz) * fitScale + bz) * s;
          let iw = 1 / ((m3 * nx + m7 * ny + m11 * nz + m15) || 1);
          p0.x = (m0 * nx + m4 * ny + m8 * nz + m12) * iw;
          p0.y = (m1 * nx + m5 * ny + m9 * nz + m13) * iw;
          p0.z = m2 * nx + m6 * ny + m10 * nz + m14;

          nx = ((verts[base + 3] - cx) * fitScale + bx) * s;
          ny = ((verts[base + 4] - cy) * fitScale + by) * s;
          nz = ((verts[base + 5] - cz) * fitScale + bz) * s;
          iw = 1 / ((m3 * nx + m7 * ny + m11 * nz + m15) || 1);
          p1.x = (m0 * nx + m4 * ny + m8 * nz + m12) * iw;
          p1.y = (m1 * nx + m5 * ny + m9 * nz + m13) * iw;
          p1.z = m2 * nx + m6 * ny + m10 * nz + m14;

          nx = ((verts[base + 6] - cx) * fitScale + bx) * s;
          ny = ((verts[base + 7] - cy) * fitScale + by) * s;
          nz = ((verts[base + 8] - cz) * fitScale + bz) * s;
          iw = 1 / ((m3 * nx + m7 * ny + m11 * nz + m15) || 1);
          p2.x = (m0 * nx + m4 * ny + m8 * nz + m12) * iw;
          p2.y = (m1 * nx + m5 * ny + m9 * nz + m13) * iw;
          p2.z = m2 * nx + m6 * ny + m10 * nz + m14;

          triUV[0] = uvArr[uvBase]; triUV[1] = uvArr[uvBase + 1];
          triUV[2] = uvArr[uvBase + 2]; triUV[3] = uvArr[uvBase + 3];
          triUV[4] = uvArr[uvBase + 4]; triUV[5] = uvArr[uvBase + 5];

          Draw.GL.pushTriangle(p0, p1, p2, color, tex, depthWrite, triUV, this.blendMode);
        }
      }
    }

    if (isRecursive) {
      for (const child of Layer.all.values()) {
        if (child.parent !== this.id) continue;
        await child.refresh(zBase, skipDepth, renderTex, null, true);
      }
    }

    return null;
  }
}

export class Bridge extends Layer {
  constructor(element, opts = {}) {
    super(opts);
    this.domElement = element;
    this.cullable = false; // must write css transform every frame

    if (this.domElement) {
      this.domElement.style.position = 'absolute';
      this.domElement.style.transformOrigin = '0 0';
      this.domElement.style.willChange = 'transform'; // something something gpu/cpu rendering
    }
  }

  createContentTexture() { return null; }

  get [Symbol.toStringTag]() {
    return 'Bridge';
  }

  async refresh(zBase = 0, skipDepth = false, renderTex = true, backdropCapture = null, isRecursive = true) {
  if (!this.domElement) return null;

  let opacity = this.opacity ?? 1;
  for (let pid = this.parent; pid != null && opacity > 0;) {
    const p = Layer.all.get(pid);
    if (!p || p.root || p.id <= 0) break;
    opacity *= p.opacity ?? 1;
    pid = p.parent;
  }

  if (!this._visiblePass(this) || opacity <= 0) {
    this.domElement.style.display = 'none';
    return null;
  }

  this.domElement.style.display = 'block';
  this.domElement.style.opacity = opacity;
  const m = this.getFullWorldMatrix4();
  this.domElement.style.left      = '0px';
  this.domElement.style.top       = '0px';
  this.domElement.style.transform =
  `matrix(${m[0]}, ${-m[1]}, ${-m[4]}, ${m[5]}, ${m[12]}, ${-m[13]})`;
  this.domElement.style.width  = `${this.bounds.size.width}px`;
  this.domElement.style.height = `${this.bounds.size.height}px`;

  if (isRecursive) {
    for (const child of Layer.all.values()) {
      if (child.parent === this.id) {
        await child.refresh(zBase, skipDepth, renderTex, null, true);
      }
    }
  }

  return null;
}
}

const _loadedFonts = new Map();

async function _resolveFontFamily(fontKey) {
  if (!fontKey) return "sans-serif";
  const res = typeof AssetStore !== "undefined" ? AssetStore.get(fontKey) : null;
  if (res) {
    if (!_loadedFonts.has(fontKey)) {
      const buf = res instanceof ArrayBuffer ? res : (typeof res.arrayBuffer === "function" ? await res.arrayBuffer() : null);
      if (buf) {
        const url = URL.createObjectURL(new Blob([buf], { type: "font/otf" }));
        const face = new FontFace(fontKey, `url(${url})`);
        await face.load();
        document.fonts.add(face);
        _loadedFonts.set(fontKey, `"${face.family.replace(/"/g, '\\"')}"`);
      }
    }
    if (_loadedFonts.has(fontKey)) return _loadedFonts.get(fontKey);
  }
  const safe = String(fontKey).replace(/"/g, '\\"');
  return safe.includes(" ") ? `"${safe}"` : safe;
}

export class Label extends Layer {
  constructor(opts = {}) {
    super(opts);
    this._text = opts.text ?? "";
    this._color = opts.color instanceof Color ? opts.color : new Color(opts.color ?? [1, 1, 1, 1]);
    this._font = opts.font ?? null;
    this._fontSize = opts.fontSize ?? 16;
    this._align = opts.align ?? "left";
    this._wrap = opts.wrap !== undefined ? !!opts.wrap : true;
    this._truncate = opts.truncate ?? "none";
    this._autoHeight = !!opts.autoHeight;
    this._textDirty = true;
    this._lastTextW = 0;
    this._lastTextH = 0;

    if (this._font) this._preloadFont();
  }

  get [Symbol.toStringTag]() { return "Label"; }

  async _preloadFont() {
    await _resolveFontFamily(this._font);
    this._markTextDirty();
  }

  _markTextDirty() {
    this._textDirty = true;
    this.dirty = true;
    if (this._ready && typeof Draw !== "undefined") Draw.refresh(this);
  }

  get text() { return this._text; }
  set text(v) { this._text = String(v ?? ""); this._markTextDirty(); }

  get color() { return this._color; }
  set color(v) {
    this._color = v instanceof Color ? v : new Color(v ?? [1, 1, 1, 1]);
    this._markTextDirty();
  }

  get font() { return this._font; }
  set font(v) { this._font = v; this._preloadFont(); }

  get fontSize() { return this._fontSize; }
  set fontSize(v) { this._fontSize = Number(v) || 16; this._markTextDirty(); }

  get align() { return this._align; }
  set align(v) { this._align = v || "left"; this._markTextDirty(); }

  get wrap() { return this._wrap; }
  set wrap(v) { this._wrap = !!v; this._markTextDirty(); }

  get truncate() { return this._truncate; }
  set truncate(v) { this._truncate = v || "none"; this._markTextDirty(); }

  get autoHeight() { return this._autoHeight; }
  set autoHeight(v) { this._autoHeight = !!v; this._markTextDirty(); }

  async getLayerTexture() {
    if (!this._text) return null;

    const W = Math.max(1, Math.round(this.bounds.size.width));
    let H = Math.max(1, Math.round(this.bounds.size.height));

    if (!this._textDirty && this._lastTextW === W && this._lastTextH === H && this._cachedContentTexture) {
      return this._cachedContentTexture;
    }

    const fontFamily = await _resolveFontFamily(this._font);
    const size = Number.isFinite(this._fontSize) ? this._fontSize : 16;
    const canvas = this._textCanvas || (this._textCanvas = document.createElement("canvas"));
    const ctx = this._textCtx || (this._textCtx = canvas.getContext("2d"));

    ctx.font = `${size}px ${fontFamily}`;

    if (this._autoHeight) {
      if (!this._wrap) {
        H = Math.max(1, Math.ceil(size));
      } else {
        const words = this._text.split(" ");
        let lines = 1, line = "";
        for (const word of words) {
          const candidate = line + word + " ";
          if (ctx.measureText(candidate).width > W && line) {
            lines++;
            line = word + " ";
          } else {
            line = candidate;
          }
        }
        H = Math.max(1, Math.ceil(lines * size));
      }
      if (this.bounds.size.height !== H) {
        Track.silent(() => { this.bounds.size.height = H; });
      }
    }

    canvas.width = W;
    canvas.height = H;

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    // flip y again
    ctx.translate(0, H);
    ctx.scale(1, -1);

    ctx.font = `${size}px ${fontFamily}`;
    ctx.fillStyle = this._color?.rgba ?? "white";
    ctx.textAlign = this._align || "left";
    ctx.textBaseline = "alphabetic";

    const trunc = this._truncate || "none";
    const truncateLine = (line) => {
      if (trunc === "none" || ctx.measureText(line).width <= W) return line;
      const e = "…";
      if (trunc === "end") {
        while (line.length && ctx.measureText(line + e).width > W) line = line.slice(0, -1);
        return line + e;
      }
      if (trunc === "start") {
        while (line.length && ctx.measureText(e + line).width > W) line = line.slice(1);
        return e + line;
      }
      if (trunc === "middle") {
        let a = line, b = "";
        while ((a.length || b.length) && ctx.measureText(a + e + b).width > W) {
          if (a.length > b.length) a = a.slice(0, -1);
          else b = b.slice(1);
        }
        return a + e + b;
      }
      return line;
    };

    const x = this._align === "center" ? W / 2 : this._align === "right" ? W : 0;
    let y = size;

    if (!this._wrap) {
      ctx.fillText(truncateLine(this._text), x, y);
    } else {
      const words = this._text.split(" ");
      let line = "";
      for (const word of words) {
        const candidate = line + word + " ";
        if (ctx.measureText(candidate).width > W && line) {
          ctx.fillText(truncateLine(line.trim()), x, y);
          line = word + " ";
          y += size;
          if (y > H) break;
        } else {
          line = candidate;
        }
      }
      if (line && y <= H) ctx.fillText(truncateLine(line.trim()), x, y);
    }
    ctx.restore();

    this.content = canvas;
    this._contentIsColor = false;
    this.dirty = true;
    this._textDirty = false;
    this._lastTextW = W;
    this._lastTextH = H;

    return super.getLayerTexture();
  }
}

export class Track {
  static owners = new WeakMap();
  static owned = new WeakSet();
  static listeners = new Set();
  static suppress = 0;
  static enabled = true;
  static _derived = 0;

  static NAMES = {
    Point3D: ['x', 'y', 'z'],
    Color: ['r', 'g', 'b', 'a'],
  };

  static SLOTS = {
    Point: { x: null, y: null },
    Point3D: { 0: null, 1: null, 2: null },
    Size: { width: null, height: null },
    Color: { 0: null, 1: null, 2: null, 3: null },
    Rect: { origin: 'Point', size: 'Size' },
    Transform3D: {
      scale: 'Point3D',
      rotation: 'Point3D',
      translate: 'Point3D',
      shear: 'Point',
      perspective: 'Point3D',
      fov: null,
      matrix: null,
    },
  };

  static onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  static watch(layer, fn) {
    const prev = layer.onChange;
    layer.onChange = prev
      ? (change) => { prev(change); fn(change); }
      : fn;
    return () => { layer.onChange = prev; };
  }

  static silent(fn) {
    this.suppress++;
    try { return fn(); } finally { this.suppress--; }
  }

  // derived matrix writes skip dirty/listeners
  static derived(fn) {
    this._derived++;
    try { return fn(); } finally { this._derived--; }
  }

  static value(type, raw) {
    if (raw == null) return raw;
    switch (type) {
      case 'Point':
        if (raw instanceof Point) return new Point(raw.x, raw.y);
        if (Array.isArray(raw)) return new Point(raw);
        if (typeof raw === 'object') return new Point(raw.x ?? 0, raw.y ?? 0);
        return new Point(raw);
      case 'Point3D':
        if (raw instanceof Point3D) return new Point3D(raw.x, raw.y, raw.z);
        if (Array.isArray(raw)) return new Point3D(raw);
        if (typeof raw === 'object') return new Point3D(raw.x ?? raw[0] ?? 0, raw.y ?? raw[1] ?? 0, raw.z ?? raw[2] ?? 0);
        return new Point3D(raw);
      case 'Size':
        if (raw instanceof Size) return new Size(raw.width, raw.height);
        if (Array.isArray(raw)) return new Size(raw[0], raw[1]);
        if (typeof raw === 'object') return new Size(raw.width ?? raw[0] ?? 0, raw.height ?? raw[1] ?? 0);
        return new Size(raw);
      case 'Rect':
        if (raw instanceof Rect) return new Rect(new Point(raw.origin.x, raw.origin.y), new Size(raw.size.width, raw.size.height));
        if (Array.isArray(raw)) return new Rect(raw[0], raw[1], raw[2], raw[3]);
        if (typeof raw === 'object') {
          if (raw.origin && raw.size) return new Rect(new Point(raw.origin.x ?? 0, raw.origin.y ?? 0), new Size(raw.size.width ?? 0, raw.size.height ?? 0));
          return new Rect(raw.x ?? 0, raw.y ?? 0, raw.width ?? 0, raw.height ?? 0);
        }
        return raw;
      case 'Color':
        return new Color(raw);
      default:
        return raw;
    }
  }

  static adopt(v, parent, key) {
    if (!v || typeof v !== 'object' || this.owned.has(v)) return v;
    const tag = v[Symbol.toStringTag];

    if (Array.isArray(v) && !this.SLOTS[tag]) {
      this.owners.set(v, { parent, key });
      this.owned.add(v);
      this._trackArray(v);
      return v;
    }

    const slots = this.SLOTS[tag];
    if (!slots) return v;

    this.owners.set(v, { parent, key });
    this.owned.add(v);

    for (const slot of Object.keys(slots)) {
      const store = '_' + slot;
      const cur = v[slot];
      const slotType = slots[slot];

      Object.defineProperty(v, slot, {
        configurable: true,
        enumerable: true,
        get() { return this[store]; },
        set(x) {
          const o = this[store];
          let nv = slotType ? Track.value(slotType, x) : x;
          if (nv && typeof nv === 'object') nv = Track.adopt(nv, this, slot);
          this[store] = nv;
          Track._notify(this, slot, o, nv);
        }
      });

      Object.defineProperty(v, store, {
        value: cur,
        writable: true,
        enumerable: false,
        configurable: true
      });

      if (cur && typeof cur === 'object') this.adopt(cur, v, slot);
    }

    if (tag === 'Transform3D') this._trackMatrix(v);

    return v;
  }

  static _trackMatrix(t) {
    for (let i = 0; i < 16; i++) {
      Object.defineProperty(t, i, {
        configurable: true,
        enumerable: false,
        get() { return this.matrix[i]; },
        set(x) {
          const o = this.matrix[i];
          if (o === x) return;
          this.matrix[i] = x;
          Track._notify(this, String(i), o, x);
        }
      });
    }
  }

  static _trackArray(arr) {
    for (const m of ['push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse']) {
      Object.defineProperty(arr, m, {
        configurable: true,
        enumerable: false,
        value: function (...args) {
          const before = arr.slice();
          const result = Array.prototype[m].apply(arr, args);
          const own = Track.owners.get(arr);
          if (own && own.parent instanceof Layer) Track._emit(own.parent, own.key, before, arr.slice());
          return result;
        }
      });
    }
  }

  static _notify(obj, key, from, to) {
    if (!this.enabled || from === to) return;
    let seg = key;
    const names = this.NAMES[obj[Symbol.toStringTag]];
    if (names && /^\d+$/.test(String(key))) seg = names[+key];

    let node = obj;
    let path = seg;
    while (true) {
      const own = this.owners.get(node);
      if (!own) return;
      if (own.parent instanceof Layer) {
        this._emit(own.parent, own.key + '.' + path, from, to);
        return;
      }
      path = own.key + '.' + path;
      node = own.parent;
    }
  }

  static _emit(layer, keypath, from, to) {
    if (from === to) return;
    if (this._derived) return;

    layer.dirty = true;
    const k = keypath;
    const affectsTransform =
      k.startsWith('transform') ||
      k.startsWith('position') ||
      k.startsWith('bounds') ||
      k.startsWith('anchorPoint');
    if (affectsTransform) layer._localTransformVersion = (layer._localTransformVersion || 0) + 1;
    Draw.dirty = true;
    if (layer._ready) {
      if (k === 'opacity' || k === 'hidden') Draw.request('refresh');
      else Draw.refresh(layer);
    }

    if (!layer._ready || this.suppress > 0) return;

    if (layer.id === 0 && keypath.startsWith('bounds')) {
      const sr = Draw.superroot ?? (typeof document !== 'undefined' ? document.superroot : null);
      const rl = Draw.root ?? (typeof document !== 'undefined' ? document.root : null);
      if (sr && rl) {
        sr.bounds = rl.bounds;
        rl.position.x = rl.bounds.width / 2;
        rl.position.y = rl.bounds.height / 2;
      }
    }

    if (r5.settings.logChanges == 2 || (layer.id == 0 && r5.settings.logChanges == 1) || r5.settings.logChanges == 3)
      console.log(`[r5]: [${layer.name ?? 'Layer'}${layer.id ? ', ID: ' + layer.id : ''}] ${keypath}:`, from, '>', to);

    const change = { layer, id: layer.id, name: layer.name, keypath, from, to };
    if (typeof layer.onChange === 'function') layer.onChange(change);
    for (const fn of this.listeners) fn(change);
  }

  static installLayer(cls) {
    const schema = cls.properties || {};
    const top = new Set(Object.keys(schema).map(k => k.split('.')[0]));
    top.add('name');
    top.add('hidden');
    top.add('shaders');

    const normalizers = { position: 'normalizePositionValue', transform: 'normalizeTransformValue' };
    const fallback = { name: 'String', hidden: 'Boolean', shaders: 'Array' };

    for (const key of top) {
      if (key === 'frame') continue;
      const type = schema[key] ? schema[key][0] : (fallback[key] ?? 'Double');
      const norm = normalizers[key];
      const store = '_' + key;

      Object.defineProperty(cls.prototype, key, {
        configurable: true,
        enumerable: false,
        get() { return this[store]; },
        set(raw) {
          const old = this[store];
          let v = (norm && typeof this[norm] === 'function')
            ? this[norm](raw)
            : Track.value(type, raw);
          if (v && typeof v === 'object') v = Track.adopt(v, this, key);
          this[store] = v;
          if (old !== v) Track._emit(this, key, old, v);
        }
      });
    }
  }
}

export function trackObject(obj) { return obj; }

Track.installLayer(Layer);
Track.installLayer(Light);

// Shader.register({
//   name: 'GaussianBlur', kind: 3,
//   passes: [ { type: 'blur' } ],
//   getPadding: (f) => f.amount * 2,
// });
// Shader.register({
//   name: 'Saturate', kind: 1,
//   passes: [{ type: 'glsl', snippet: `vec3 apply_Saturate(vec3 c, float a) { ... }` }],
//   toCSS: (f) => `saturate(${f.amount})`,
// });
// Shader.register({
//   name: 'Vignette', kind: 5,
//   passes: [{ type: 'canvas', fn(ctx, width, height, amount) { ... } }],
// });
// Shader.register({
//   name: 'Fisheye', kind: 7,
//   passes: [{ type: 'shader', fragSrc: `...` }],
// });

function _capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

export class Shader {
  static gl = null;
  static glCanvas = null;
  static canvas = null;

  static _MAX = 16;
  static _startTime = performance.now();

  static _registry = new Map();
  static _pipelines = new Map();
  static _scratchCache = new Map();
  static _scratchSweep = 0;

  static _outPool = new Map();
  static _outKey = new WeakMap();
  static _outFree = new WeakSet();
  static _outVerified = new WeakSet();
  static _outSweep = 0;

  static resetGL() {
    Shader._pipelines.clear();
    Shader._scratchCache.clear();
    Shader._outPool.clear();
    Shader._outKey = new WeakMap();
    Shader._outFree = new WeakSet();
    Shader._outVerified = new WeakSet();
    Shader._quadBuffer = null;
    Shader.gl = null;
    Shader.glCanvas = null;
  }

  constructor(type, amount = 1) {
    this.type = String(type || '').toLowerCase();
    this.amount = Number.isFinite(amount) ? amount : 1;
  }

  static get _internalTime() {
    return (performance.now() - Shader._startTime) / 1000;
  }

  get [Symbol.toStringTag]() { return 'Shader'; }

  toCSS() {
    const def = Shader._registryLookup(this.type);
    return def?.toCSS ? def.toCSS(this) : null;
  }

  toString() {
    return `Shader(${this.type}, ${this.amount})`;
  }

  // Shader.register({
  //   name: 'Saturate', kind: 1, aliases: ['saturate', 'sat'],
  //   passes: [{ type, ...opts }],
  //   toCSS: (instance) => string,
  //   getPadding: (normalized) => number,
  // })
  static register(def) {
    if (!def?.name) throw new TypeError('Shader.register: needs name');
    if (typeof def.kind !== 'number') throw new TypeError('Shader.register: needs numeric kind');
    if (!Array.isArray(def.passes) || !def.passes.length)
      throw new TypeError('Shader.register: needs passes array');

    const VALID_TYPES = new Set(['glsl', 'blur', 'canvas', 'shader', "gradientBlur"]);
    for (const pass of def.passes) {
      if (!VALID_TYPES.has(pass.type))
        throw new TypeError(`Shader.register: unknown pass type "${pass.type}" in "${def.name}"`);
      if (pass.type === 'glsl' && typeof pass.snippet !== 'string')
        throw new TypeError(`Shader.register: glsl pass needs snippet in "${def.name}"`);
      if (pass.type === 'canvas' && typeof pass.fn !== 'function')
        throw new TypeError(`Shader.register: canvas pass needs fn in "${def.name}"`);
      if (pass.type === 'shader' && typeof pass.fragSrc !== 'string')
        throw new TypeError(`Shader.register: shader pass needs fragSrc in "${def.name}"`);
    }

    const entry = {
      name: def.name,
      kind: def.kind,
      ignoresSource: !!def.ignoresSource,
      maxRenderScale: def.maxRenderScale ?? null,
      ui: def.ui || {
        label: def.name,
        min: 0,
        max: 1,
        step: 0.01,
        default: 1
      },
      controls: def.controls,
      passes: def.passes,
      toCSS: typeof def.toCSS === 'function' ? def.toCSS : null,
      getPadding: typeof def.getPadding === 'function' ? def.getPadding : null,
    };

    for (const key of Shader._pipelines.keys()) {
      if (key.startsWith('glsl:')) Shader._pipelines.delete(key);
    }

    const keys = [def.name, ...(Array.isArray(def.aliases) ? def.aliases : [])];
    for (const key of keys) {
      const k = String(key).toLowerCase();
      if (Shader._registry.has(k) && Shader._registry.get(k) !== entry)
        console.warn(`[r5]: Shader.register: overwriting "${k}"`);
      Shader._registry.set(k, entry);
    }

    return entry;
  }

  static _registryLookup(type) {
    return Shader._registry.get(String(type || '').toLowerCase()) ?? null;
  }

  static registered() {
    return [...new Set(Shader._registry.values())];
  }

  static create(name, layer) {
    const def = Shader._registryLookup(name);
    if (!def) throw new ReferenceError(`Shader.create: unknown shader "${name}"`);
    return new ShaderInstance(def, layer);
  }

  static _normalize(shader) {
    if (!shader) return null;

    if (shader instanceof ShaderInstance)
      return { def: shader._definition, ...shader._controlValues };

    let type = null, amount = 1;
    if (shader instanceof Shader) {
      type = shader.type; amount = shader.amount;
    } else if (typeof shader === 'string') {
      type = shader;
    } else if (typeof shader === 'object') {
      type = shader.type ?? shader.name;
      amount = shader.amount ?? shader.value ?? 1;
    }

    const def = Shader._registryLookup(type);
    if (!def) return null;

    const controls = {};
    for (const ctrl of def.controls ?? []) {
      controls[ctrl.name] = ctrl.name === 'amount' ? (Number.isFinite(amount) ? amount : 1)
        : ctrl.default;
    }
    return { def, amount: Number.isFinite(amount) ? amount : 1, ...controls };
  }

  static _getPadding(normalizedList) {
    let px = 0, py = 0;
    for (const n of normalizedList) {
      if (n.def.getPadding) {
        const bleed = Math.ceil(Math.max(0, n.def.getPadding(n)));
        px += bleed; py += bleed;
      }
    }
    return { paddingX: px, paddingY: py };
  }

  static get _gl() {
    const gl = Shader.gl;
    if (!gl) throw new Error('Shader.gl not set');
    return gl;
  }

  static _compileShader(type, src) {
    const gl = Shader._gl;
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      console.warn('[r5]: shader compile failed\n', log, '\n--- source ---\n', src);
      return null;
    }
    return s;
  }

  static _linkProgram(vs, fs) {
    const gl = Shader._gl;
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.warn('[r5]: shader program link failed\n', gl.getProgramInfoLog(p));
      gl.deleteProgram(p);
      return null;
    }
    return p;
  }

  static _createTexture(w, h) {
    const gl = Shader._gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  static _ensureScratch(w, h) {
    const gl = Shader._gl;
    w = Math.max(1, Math.floor(w));
    h = Math.max(1, Math.floor(h));
    const key = w * 65536 + h;
    const now = performance.now();

    let s = Shader._scratchCache.get(key);
    if (!s) {
      s = {
        width: w, height: h, used: now,
        pingTex: Shader._createTexture(w, h), pongTex: Shader._createTexture(w, h), origTex: Shader._createTexture(w, h),
        pingFbo: gl.createFramebuffer(), pongFbo: gl.createFramebuffer(), origFbo: gl.createFramebuffer(),
      };
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.pingFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.pingTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.pongFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.pongTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.origFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.origTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      Shader._scratchCache.set(key, s);
    }
    s.used = now;

    // Drop unused scratch sizes
    if (now - Shader._scratchSweep > 1000) {
      Shader._scratchSweep = now;
      for (const [k, e] of Shader._scratchCache) {
        if (e === s || now - e.used < 3000) continue;
        gl.deleteFramebuffer(e.pingFbo); gl.deleteFramebuffer(e.pongFbo); gl.deleteFramebuffer(e.origFbo);
        gl.deleteTexture(e.pingTex); gl.deleteTexture(e.pongTex); gl.deleteTexture(e.origTex);
        Shader._scratchCache.delete(k);
      }
    }
    return s;
  }

  static _acquireOutput(w, h) {
    const gl = Shader._gl;
    const key = w * 65536 + h;
    const now = performance.now();

    if (now - Shader._outSweep > 1000) {
      Shader._outSweep = now;
      for (const [k, list] of Shader._outPool) {
        for (let i = list.length - 1; i >= 0; i--) {
          if (now - list[i].t < 3000) continue;
          gl.deleteTexture(list[i].tex);
          list.splice(i, 1);
        }
        if (!list.length) Shader._outPool.delete(k);
      }
    }

    const list = Shader._outPool.get(key);
    if (list && list.length) {
      const tex = list.pop().tex;
      Shader._outFree.delete(tex);
      return tex;
    }
    const tex = Shader._createTexture(w, h);
    Shader._outKey.set(tex, key);
    return tex;
  }

  static recycleTexture(tex) {
    if (!tex) return false;
    const key = Shader._outKey.get(tex);
    if (key === undefined) return false;
    if (Shader._outFree.has(tex)) return true;
    Shader._outFree.add(tex);
    let list = Shader._outPool.get(key);
    if (!list) Shader._outPool.set(key, list = []);
    list.push({ tex, t: performance.now() });
    return true;
  }

  static _QUAD_VS_SRC = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = (aPos + 1.0) * 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  static _quadBuffer = null;
  static _getQuadBuffer() {
    if (Shader._quadBuffer) return Shader._quadBuffer;
    const gl = Shader._gl;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    Shader._quadBuffer = buf;
    return buf;
  }

  static _getCompositePipeline() {
    const KEY = 'composite';
    if (Shader._pipelines.has(KEY)) return Shader._pipelines.get(KEY);

    const gl = Shader._gl;

    const vs = Shader._compileShader(gl.VERTEX_SHADER, Shader._QUAD_VS_SRC);
    const fs = Shader._compileShader(gl.FRAGMENT_SHADER, `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uTexture;
      uniform sampler2D uOverlayTexture;
      uniform bool  uHasTexture;
      uniform bool  uHasOverlay;
      uniform vec4  uBaseColor;
      uniform float uCornerRadius;
      uniform float uCornerSmoothing;
      uniform vec2  uInputSize;
      uniform vec2  uOutputSize;
      uniform vec2  uSourceOrigin;
      uniform vec2  uSourceSize;
      uniform int   uGravityMode;

      float sdSmoothRoundedRect(vec2 p, vec2 b, float r, float smoothV) {
        float pExp = mix(2.0, 6.0, clamp(smoothV, 0.0, 1.0));
        vec2 q = abs(p) - b + vec2(r);
        vec2 m = max(q, 0.0);
        float corner = pow(pow(m.x, pExp) + pow(m.y, pExp), 1.0 / pExp);
        return min(max(q.x, q.y), 0.0) + corner - r;
      }

      float sdfPixelDist(vec2 p, vec2 b, float r, float smoothV, float sdf) {
        float e = 1.0;
        float gx = sdSmoothRoundedRect(p + vec2(e, 0.0), b, r, smoothV) - sdf;
        float gy = sdSmoothRoundedRect(p + vec2(0.0, e), b, r, smoothV) - sdf;
        float grad = length(vec2(gx, gy)) / e;
        return sdf / max(grad, 1e-4);
      }

      void main() {
        vec2 px       = vUv * uOutputSize - uSourceOrigin;
        vec2 sourceUv = px / uInputSize;
        if (sourceUv.x < 0.0 || sourceUv.y < 0.0 ||
            sourceUv.x > 1.0 || sourceUv.y > 1.0) {
          gl_FragColor = vec4(0.0); return;
        }

        vec4 col = uBaseColor;

        if (uHasTexture) {
          vec2 texUv = sourceUv;
          bool inBounds = true;
          if (uGravityMode > 0 && uSourceSize.x > 0.0 && uSourceSize.y > 0.0) {
            float srcAspect = uSourceSize.x / uSourceSize.y;
            float dstAspect = uInputSize.x / max(uInputSize.y, 1.0);
            if (uGravityMode == 1) {
              // cover (aspect-fill)
              if (srcAspect > dstAspect) {
                float s = dstAspect / srcAspect;
                texUv.x = (texUv.x - 0.5) * s + 0.5;
              } else {
                float s = srcAspect / dstAspect;
                texUv.y = (texUv.y - 0.5) * s + 0.5;
              }
            } else if (uGravityMode == 2) {
              // contain (aspect-fit)
              if (srcAspect > dstAspect) {
                float s = srcAspect / dstAspect;
                texUv.y = (texUv.y - 0.5) * s + 0.5;
              } else {
                float s = dstAspect / srcAspect;
                texUv.x = (texUv.x - 0.5) * s + 0.5;
              }
              if (texUv.x < 0.0 || texUv.x > 1.0 || texUv.y < 0.0 || texUv.y > 1.0) inBounds = false;
            }
          }
          if (inBounds) {
            vec4 src = texture2D(uTexture, clamp(texUv, 0.0, 1.0));
            col = vec4(src.rgb * src.a + col.rgb * col.a * (1.0 - src.a),
                       src.a           + col.a           * (1.0 - src.a));
          }
        }
        if (uHasOverlay) {
          vec4 src = texture2D(uOverlayTexture, sourceUv);
          col = vec4(src.rgb * src.a + col.rgb * col.a * (1.0 - src.a),
                     src.a           + col.a           * (1.0 - src.a));
        }

        float radius = clamp(uCornerRadius, 0.0, min(uInputSize.x, uInputSize.y) * 0.5);
        if (radius > 0.0) {
          vec2  p    = sourceUv * uInputSize - uInputSize * 0.5;
          float d    = sdSmoothRoundedRect(p, uInputSize * 0.5, radius, uCornerSmoothing);
          float mask = 1.0 - smoothstep(0.0, 1.0, sdfPixelDist(p, uInputSize * 0.5, radius, uCornerSmoothing, d));
          col *= mask;
        }

        gl_FragColor = vec4(col.rgb * col.a, col.a);
      }
    `);

    if (!vs || !fs) { Shader._pipelines.set(KEY, null); return null; }
    const program = Shader._linkProgram(vs, fs);
    if (!program) { Shader._pipelines.set(KEY, null); return null; }

    const pipe = {
      program,
      aPos: gl.getAttribLocation(program, 'aPos'),
      uTexture: gl.getUniformLocation(program, 'uTexture'),
      uOverlayTexture: gl.getUniformLocation(program, 'uOverlayTexture'),
      uHasTexture: gl.getUniformLocation(program, 'uHasTexture'),
      uHasOverlay: gl.getUniformLocation(program, 'uHasOverlay'),
      uBaseColor: gl.getUniformLocation(program, 'uBaseColor'),
      uCornerRadius: gl.getUniformLocation(program, 'uCornerRadius'),
      uCornerSmoothing: gl.getUniformLocation(program, 'uCornerSmoothing'),
      uInputSize: gl.getUniformLocation(program, 'uInputSize'),
      uOutputSize: gl.getUniformLocation(program, 'uOutputSize'),
      uSourceOrigin: gl.getUniformLocation(program, 'uSourceOrigin'),
      uSourceSize: gl.getUniformLocation(program, 'uSourceSize'),
      uGravityMode: gl.getUniformLocation(program, 'uGravityMode'),
    };
    Shader._pipelines.set(KEY, pipe);
    return pipe;
  }

  static _getGlslPipeline(defList) {
    const KEY = 'glsl:' + defList.map(d => d.name).join('+');
    if (Shader._pipelines.has(KEY)) return Shader._pipelines.get(KEY);

    const gl = Shader._gl;
    const MAX = Shader._MAX;
    const snippets = [...new Set(defList.map(d => d._glslSnippet))].join('\n');

    const TYPE_MAP = {
      Double: 'float',
      Bool: 'bool',
      Int: 'int',
      Color: 'vec4',
      Vec2: 'vec2',
      DataTexture: 'sampler2D',
      FloatArray: 'float',
      Vec2Array: 'vec2',
      Vec4Array: 'vec4',
    };

    const isArrayType = (t) => t === 'FloatArray' || t === 'Vec2Array' || t === 'Vec4Array';

    const uniformDecls = defList.map((d) =>
      (d.controls ?? [])
        .filter(c => c.name !== 'amount' && c.type !== 'Ref')
        .map(c => {
          const type = TYPE_MAP[c.type] ?? 'float';
          const uName = `u${d.name}_${_capitalize(c.name)}`;

          if (isArrayType(c.type)) return `uniform ${type} ${uName}[${c.maxLength ?? 64}];`;
          return `uniform ${type} ${uName};`;
        })
        .join('\n')
    ).join('\n');

    const dispatchLines = defList.map((d, i) =>
      `if (i == ${i}) { col.rgb = apply_${d.name}(col.rgb, uShaderAmounts[${i}]); }`
    ).join(' else ');

    const vs = Shader._compileShader(gl.VERTEX_SHADER, Shader._QUAD_VS_SRC);
    const fs = Shader._compileShader(gl.FRAGMENT_SHADER, `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uTexture;
      uniform int   uShaderCount;
      uniform float uShaderAmounts[${MAX}];
      ${uniformDecls}

      vec3 rgb2hsv(vec3 c) {
        vec4 K = vec4(0.0,-1.0/3.0,2.0/3.0,-1.0);
        vec4 p = mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));
        vec4 q = mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));
        float d=q.x-min(q.w,q.y); float e=1.0e-10;
        return vec3(abs(q.z+(q.w-q.y)/(6.0*d+e)),d/(q.x+e),q.x);
      }
      vec3 hsv2rgb(vec3 c) {
        vec4 K=vec4(1.0,2.0/3.0,1.0/3.0,3.0);
        vec3 p=abs(fract(c.xxx+K.xyz)*6.0-K.www);
        return c.z*mix(K.xxx,clamp(p-K.xxx,0.0,1.0),c.y);
      }

      ${snippets}

      void main() {
        vec4 col = texture2D(uTexture, vUv);
        for (int i = 0; i < ${defList.length}; i++) {
          ${dispatchLines}
        }
        gl_FragColor = col;
      }
    `);

    if (!vs || !fs) { Shader._pipelines.set(KEY, null); return null; }
    const program = Shader._linkProgram(vs, fs);
    if (!program) { Shader._pipelines.set(KEY, null); return null; }

    const pipe = {
      program,
      aPos: gl.getAttribLocation(program, 'aPos'),
      uTexture: gl.getUniformLocation(program, 'uTexture'),
      uShaderCount: gl.getUniformLocation(program, 'uShaderCount'),
      uShaderAmounts: gl.getUniformLocation(program, 'uShaderAmounts'),
      namedUniforms: new Map(),
    };

    for (const d of defList) {
      for (const c of (d.controls ?? [])) {
        if (c.name === 'amount') continue;
        const uName = `u${d.name}_${_capitalize(c.name)}`;
        const loc = gl.getUniformLocation(
          program,
          isArrayType(c.type) ? `${uName}[0]` : uName
        );

        if (loc !== null)
          pipe.namedUniforms.set(`${d.name}_${c.name}`, { loc, type: c.type });
      }
    }

    Shader._pipelines.set(KEY, pipe);
    return pipe;
  }

  static _getBlurPipeline() {
    const KEY = 'blur';
    if (Shader._pipelines.has(KEY)) return Shader._pipelines.get(KEY);

    const gl = Shader._gl;
    const vs = Shader._compileShader(gl.VERTEX_SHADER, Shader._QUAD_VS_SRC);
    const fs = Shader._compileShader(gl.FRAGMENT_SHADER, `
      precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2  uTexelSize;
uniform float uOffset;
void main() {
  vec2 uv  = vUv;
  vec2 off = uTexelSize * uOffset;
  vec2 dirs[5];
  dirs[0] = vec2( 0.0,   0.0);
  dirs[1] = vec2(-off.x, -off.y);
  dirs[2] = vec2( off.x, -off.y);
  dirs[3] = vec2(-off.x,  off.y);
  dirs[4] = vec2( off.x,  off.y);
  vec4  accumPre = vec4(0.0);
  float wSum     = 0.0;
  for (int i = 0; i < 5; i++) {
    vec2 sUV = clamp(uv + dirs[i], vec2(0.0), vec2(1.0));
    vec4 s = texture2D(uTex, sUV);
    accumPre.rgb += s.rgb * s.a;
    accumPre.a   += s.a;
    wSum         += 1.0;
  }
  float avgAlpha = accumPre.a / wSum;
  if (avgAlpha > 0.0)
    gl_FragColor = vec4((accumPre.rgb / wSum) / avgAlpha, avgAlpha);
  else
    gl_FragColor = vec4(0.0);
}`);

    if (!vs || !fs) { Shader._pipelines.set(KEY, null); return null; }
    const program = Shader._linkProgram(vs, fs);
    if (!program) { Shader._pipelines.set(KEY, null); return null; }

    const pipe = {
      program,
      aPos: gl.getAttribLocation(program, 'aPos'),
      uTex: gl.getUniformLocation(program, 'uTex'),
      uTexelSize: gl.getUniformLocation(program, 'uTexelSize'),
      uOffset: gl.getUniformLocation(program, 'uOffset'),
    };
    Shader._pipelines.set(KEY, pipe);
    return pipe;
  }


  static _getGradientBlurPipeline() {
    const KEY = 'gradientBlur';
    if (Shader._pipelines.has(KEY)) return Shader._pipelines.get(KEY);

    const gl = Shader._gl;
    const vs = Shader._compileShader(gl.VERTEX_SHADER, Shader._QUAD_VS_SRC);
    const fs = Shader._compileShader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform vec2  uTexelSize;
    uniform float uOffset;
    uniform float uFadeStart; // 0.0-1.0, where blur begins (e.g. 0.7 = top/bottom 30%)
    uniform int   uEdge;      // 0 = top+bottom, 1 = top only, 2 = bottom only

    float blurMask(vec2 uv) {
      float d;
      if (uEdge == 1) {
        d = 1.0 - uv.y;                          // top only
      } else if (uEdge == 2) {
        d = uv.y;                                 // bottom only
      } else {
        d = 1.0 - abs(uv.y * 2.0 - 1.0);        // center = 0, edges = 1
        d = 1.0 - d;                              // flip: edges = 1, center = 0
      }
      return smoothstep(uFadeStart, 1.0, d);
    }

    void main() {
      vec2 uv  = vUv;
      float mask = blurMask(uv);

      if (mask < 0.001) {
        gl_FragColor = texture2D(uTex, uv);
        return;
      }

      vec2 off = uTexelSize * uOffset * mask;
      vec2 dirs[5];
      dirs[0] = vec2( 0.0,   0.0);
      dirs[1] = vec2(-off.x, -off.y);
      dirs[2] = vec2( off.x, -off.y);
      dirs[3] = vec2(-off.x,  off.y);
      dirs[4] = vec2( off.x,  off.y);

      vec4  accumPre = vec4(0.0);
      float wSum     = 0.0;
      for (int i = 0; i < 5; i++) {
        vec2 sUV = clamp(uv + dirs[i], vec2(0.0), vec2(1.0));
        vec4 s = texture2D(uTex, sUV);
        accumPre.rgb += s.rgb * s.a;
        accumPre.a   += s.a;
        wSum         += 1.0;
      }

      float avgAlpha = accumPre.a / wSum;
      vec4 blurred = (avgAlpha > 0.0)
        ? vec4((accumPre.rgb / wSum) / avgAlpha, avgAlpha)
        : vec4(0.0);

      // blend between sharp and blurred based on mask
      gl_FragColor = mix(texture2D(uTex, uv), blurred, mask);
    }
  `);

    if (!vs || !fs) { Shader._pipelines.set(KEY, null); return null; }
    const program = Shader._linkProgram(vs, fs);
    if (!program) { Shader._pipelines.set(KEY, null); return null; }

    const pipe = {
      program,
      aPos: gl.getAttribLocation(program, 'aPos'),
      uTex: gl.getUniformLocation(program, 'uTex'),
      uTexelSize: gl.getUniformLocation(program, 'uTexelSize'),
      uOffset: gl.getUniformLocation(program, 'uOffset'),
      uFadeStart: gl.getUniformLocation(program, 'uFadeStart'),
      uEdge: gl.getUniformLocation(program, 'uEdge'),
    };
    Shader._pipelines.set(KEY, pipe);
    return pipe;
  }

  static _getShaderPipeline(def, pass, passIdx = 0) {
    const KEY = `shader:${def.name}:${passIdx}`;
    if (Shader._pipelines.has(KEY)) return Shader._pipelines.get(KEY);

    const gl = Shader._gl;
    const vsSrc = pass.vertSrc ?? Shader._QUAD_VS_SRC;
    const vs = Shader._compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = Shader._compileShader(gl.FRAGMENT_SHADER, pass.fragSrc);

    if (!vs || !fs) { Shader._pipelines.set(KEY, null); return null; }
    const program = Shader._linkProgram(vs, fs);
    if (!program) { Shader._pipelines.set(KEY, null); return null; }

    const pipe = {
      program,
      aPos: gl.getAttribLocation(program, 'aPos'),
      uTexture: gl.getUniformLocation(program, 'uTexture'),
      uOriginalTexture: gl.getUniformLocation(program, 'uOriginalTexture'),
      uTime: gl.getUniformLocation(program, 'uTime'),
      uAmount: gl.getUniformLocation(program, 'uAmount'),
      uResolution: gl.getUniformLocation(program, 'uResolution'),
      uCornerRadius: gl.getUniformLocation(program, 'uCornerRadius'),
      uCornerSmoothing: gl.getUniformLocation(program, 'uCornerSmoothing'),
      namedUniforms: new Map(),
    };

    for (const c of (def.controls ?? [])) {
      if (c.name === 'amount' || c.type === 'Ref') continue;
      const uName = `u${def.name}_${_capitalize(c.name)}`;
      const loc = gl.getUniformLocation(program, uName);
      if (loc !== null) pipe.namedUniforms.set(c.name, { loc, type: c.type });
    }

    Shader._pipelines.set(KEY, pipe);
    return pipe;
  }

  static _ensureCanvas(w, h) {
    if (!Shader.canvas) Shader.canvas = new OffscreenCanvas(w, h);
    else if (Shader.canvas.width !== w || Shader.canvas.height !== h) {
      Shader.canvas.width = w;
      Shader.canvas.height = h;
    }
    return Shader.canvas;
  }

  static _runCanvasPass(sourceTex, destTex, pass, rW, rH, outW, outH, amount, normalized, scratchFbo, skipRead = false) {
    const gl = Shader._gl;
    const offscreen = Shader._ensureCanvas(rW, rH);
    const ctx = offscreen.getContext('2d');

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, rW, rH);

    if (!skipRead && sourceTex) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, scratchFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sourceTex, 0);
      const pixels = new Uint8ClampedArray(rW * rH * 4);
      gl.readPixels(0, 0, rW, rH, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      const imgData = new ImageData(pixels, rW, rH);
      ctx.save();
      ctx.translate(0, rH);
      ctx.scale(1, -1);
      ctx.putImageData(imgData, 0, 0);
      ctx.restore();
    }

    // Scale drawing coordinates to logical outW x outH (matching shader uResolution)
    const sx = rW / Math.max(1, outW);
    const sy = rH / Math.max(1, outH);
    ctx.save();
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    pass.fn(ctx, outW, outH, amount, normalized);
    ctx.restore();

    // Direct GPU upload straight into destTex (zero getImageData, zero CPU flip, zero per-frame alloc!)
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, destTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, offscreen);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }

  static _flipVertical(data, w, h) {
    const out = new Uint8ClampedArray(data.length);
    const row = w * 4;

    for (let y = 0; y < h; y++) {
      const src = (h - 1 - y) * row;
      const dest = y * row;
      out.set(data.subarray(src, src + row), dest);
    }
    return out;
  }

  static _bindNamedUniforms(pipe, normalized, keyPrefix = '', startUnit = 1) {
    const gl = Shader._gl;
    const state = { nextTextureUnit: startUnit };

    for (const [key, { loc, type }] of pipe.namedUniforms) {
      const ctrlName = keyPrefix ? key.slice(keyPrefix.length + 1) : key;
      const val = normalized[ctrlName];
      if (val === undefined) continue;
      _ControlTypes[type]?.bind(gl, loc, val, state);
    }
  }

  // save/restore

  static _saveGLState() {
    const gl = Shader._gl;
    const prev = {
      viewport: gl.getParameter(gl.VIEWPORT),
      framebuffer: gl.getParameter(gl.FRAMEBUFFER_BINDING),
      program: gl.getParameter(gl.CURRENT_PROGRAM),
      arrayBuffer: gl.getParameter(gl.ARRAY_BUFFER_BINDING),
      activeTexture: gl.getParameter(gl.ACTIVE_TEXTURE),
      blend: gl.isEnabled(gl.BLEND),
      tex0: null, tex1: null,
    };
    gl.activeTexture(gl.TEXTURE0);
    prev.tex0 = gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.activeTexture(gl.TEXTURE1);
    prev.tex1 = gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.activeTexture(prev.activeTexture);
    return prev;
  }

  static _restoreGLState(prev) {
    const gl = Shader._gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, prev.framebuffer);
    gl.useProgram(prev.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, prev.arrayBuffer);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, prev.tex0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, prev.tex1);
    gl.activeTexture(prev.activeTexture);
    gl.viewport(...prev.viewport);
    prev.blend ? gl.enable(gl.BLEND) : gl.disable(gl.BLEND);
  }

  // ── Draw helpers ───────────────────────────────────────────────────────────

  static _bindQuad(aPos) {
    const gl = Shader._gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, Shader._getQuadBuffer());
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  }

  static _drawToFbo(fbo, w, h) {
    const gl = Shader._gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  static _renderScale() {
    const s = Draw.renderScale;
    const base = (Number.isFinite(s) && s > 0) ? s : 1;
    return base * Draw.aaScale();
  }

  static async apply(sourceTexture, shaders, width, height, options = {}) {
    const gl = Shader._gl;
    const list = Array.isArray(shaders) ? shaders : (shaders ? [shaders] : []);

    const normalized = [];
    for (const f of list) {
      const n = Shader._normalize(f);
      if (n) normalized.push(n);
      if (normalized.length >= Shader._MAX) break;
    }

    const baseColor = Array.isArray(options.baseColor) ? options.baseColor : [0, 0, 0, 0];
    const cornerRadius = Number.isFinite(options.cornerRadius) ? options.cornerRadius : 0;

    let cornerSmoothing = Number.isFinite(options.cornerSmoothing) ? options.cornerSmoothing : null;
    if (cornerSmoothing === null) {
      cornerSmoothing = 0;
      for (const n of normalized) {
        if (Number.isFinite(n.cornerSmooth)) { cornerSmoothing = n.cornerSmooth; break; }
      }
    }
    cornerSmoothing = Math.min(1, Math.max(0, cornerSmoothing));

    const overlayTex = options.overlayTexture ?? null;
    const gravityStr = options.contentsGravity || 'fill';
    const gravityMode = gravityStr === 'cover' ? 1 : (gravityStr === 'contain' ? 2 : 0);
    const sourceSize = Array.isArray(options.sourceSize) ? options.sourceSize : null;
    const hasBase = (baseColor[3] ?? 0) > 0;
    const inW = Math.max(1, Math.floor(width));
    const inH = Math.max(1, Math.floor(height));
    const { paddingX, paddingY } = Shader._getPadding(normalized);
    const outW = Math.max(1, inW + paddingX * 2);
    const outH = Math.max(1, inH + paddingY * 2);

    let scale = Shader._renderScale();
    for (const n of normalized) {
      const cap = n.def.maxRenderScale;
      if (Number.isFinite(cap) && cap > 0 && cap < scale) scale = cap;
    }
    const rW = Math.max(1, Math.round(outW * scale));
    const rH = Math.max(1, Math.round(outH * scale));

    const firstIgnores = normalized.length > 0 && (
      normalized[0].def.ignoresSource === true ||
      normalized[0].def.passes?.[0]?.ignoresSource === true
    );
    const needsWork = normalized.length > 0 || hasBase || cornerRadius > 0 || !!overlayTex || gravityMode > 0;
    if (!needsWork || (!sourceTexture && !hasBase && !Draw.overlayTex && !firstIgnores))
      return { texture: sourceTexture, width: inW, height: inH, offsetX: 0, offsetY: 0 };

    const prevState = Shader._saveGLState();

    const compositePipe = Shader._getCompositePipeline();
    if (!compositePipe) {
      Shader._restoreGLState(prevState);
      return { texture: sourceTexture, width: inW, height: inH, offsetX: 0, offsetY: 0 };
    }

    const outputTex = Shader._acquireOutput(rW, rH);
    const outputFbo = Shader._outputFbo || (Shader._outputFbo = gl.createFramebuffer());
    gl.bindFramebuffer(gl.FRAMEBUFFER, outputFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, outputTex, 0);

    if (!Shader._outVerified.has(outputTex)) {
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        Shader._outKey.delete(outputTex);
        gl.deleteTexture(outputTex);
        Shader._restoreGLState(prevState);
        return { texture: sourceTexture, width: inW, height: inH, offsetX: 0, offsetY: 0 };
      }
      Shader._outVerified.add(outputTex);
    }

    const drawComposite = (fbo) => {
      gl.disable(gl.BLEND);
      gl.useProgram(compositePipe.program);
      Shader._bindQuad(compositePipe.aPos);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sourceTexture ?? null);
      gl.uniform1i(compositePipe.uTexture, 0);
      gl.uniform1i(compositePipe.uHasTexture, sourceTexture ? 1 : 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, Draw.overlayTex ?? null);
      gl.uniform1i(compositePipe.uOverlayTexture, 1);
      gl.uniform1i(compositePipe.uHasOverlay, Draw.overlayTex ? 1 : 0);

      gl.uniform4f(compositePipe.uBaseColor,
        Number.isFinite(baseColor[0]) ? baseColor[0] : 0, Number.isFinite(baseColor[1]) ? baseColor[1] : 0,
        Number.isFinite(baseColor[2]) ? baseColor[2] : 0, Number.isFinite(baseColor[3]) ? baseColor[3] : 0);
      gl.uniform1f(compositePipe.uCornerRadius, Math.max(0, cornerRadius));
      if (compositePipe.uCornerSmoothing != null) gl.uniform1f(compositePipe.uCornerSmoothing, cornerSmoothing);
      gl.uniform2f(compositePipe.uInputSize, inW, inH);
      gl.uniform2f(compositePipe.uOutputSize, outW, outH);
      gl.uniform2f(compositePipe.uSourceOrigin, paddingX, paddingY);
      if (compositePipe.uSourceSize != null) {
        gl.uniform2f(compositePipe.uSourceSize, sourceSize ? sourceSize[0] : 0, sourceSize ? sourceSize[1] : 0);
      }
      if (compositePipe.uGravityMode != null) {
        gl.uniform1i(compositePipe.uGravityMode, gravityMode);
      }

      Shader._drawToFbo(fbo, rW, rH);
      gl.disableVertexAttribArray(compositePipe.aPos);
    };

    if (normalized.length === 0) {
      drawComposite(outputFbo);
      Shader._restoreGLState(prevState);
      return { texture: outputTex, width: outW, height: outH, offsetX: -paddingX, offsetY: -paddingY };
    }

    // ── Step 2: run shader passes, ping-pong ──────────────────────────────────
    const scratch = Shader._ensureScratch(rW, rH);

    const plan = [];
    for (let fi = 0; fi < normalized.length; fi++) {
      const n = normalized[fi];
      const wantsOrig = n.def.passes.some(p => p.type === 'shader' && p.fragSrc.includes('uOriginalTexture'));
      for (let pi = 0; pi < n.def.passes.length; pi++) {
        const pass = n.def.passes[pi];
        plan.push({ def: n.def, pass, passIdx: pi, shaderIdx: fi, wantsOrig, amount: n.amount, normalized: n });
      }
    }

    const jobs = [];
    let i = 0;
    while (i < plan.length) {
      const { def, pass, passIdx, shaderIdx, wantsOrig, amount, normalized: n } = plan[i];
      if (pass.type === 'glsl') {
        const batch = [];
        while (i < plan.length && plan[i].pass.type === 'glsl') {
          plan[i].def._glslSnippet = plan[i].pass.snippet;
          batch.push({ def: plan[i].def, amount: plan[i].amount, normalized: plan[i].normalized });
          i++;
        }
        jobs.push({ type: 'glsl', batch, shaderIdx, wantsOrig: false });
      } else {
        jobs.push({ type: pass.type, def, pass, passIdx, shaderIdx, wantsOrig, amount, normalized: n });
        i++;
      }
    }

    const scratchFbos = [scratch.pingFbo, scratch.pongFbo];
    const scratchTexs = [scratch.pingTex, scratch.pongTex];

    const firstJob = jobs[0];
    const skipComposite = !!firstJob &&
      (firstJob.type === 'shader' || firstJob.type === 'canvas') &&
      (firstJob.def.ignoresSource === true || firstJob.pass?.ignoresSource === true);
    if (!skipComposite) drawComposite(scratchFbos[0]);

    const saveOriginal = (srcTex) => {
      const blitPipe = Shader._getPassthroughPipeline();
      if (!blitPipe || !srcTex) return;
      gl.useProgram(blitPipe.program);
      Shader._bindQuad(blitPipe.aPos);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.uniform1i(blitPipe.uTexture, 0);
      Shader._drawToFbo(scratch.origFbo, rW, rH);
      gl.disableVertexAttribArray(blitPipe.aPos);
    };

    let currentTex = scratchTexs[0];
    let pingIdx = 1;
    let savedOrigForShader = -1;
    const lastJob = jobs.length - 1;

    for (let j = 0; j < jobs.length; j++) {
      const job = jobs[j];
      const direct = j === lastJob && (job.type === 'shader' || job.type === 'glsl' || job.type === 'canvas');
      const destFbo = direct ? outputFbo : scratchFbos[pingIdx % 2];
      const destTex = direct ? outputTex : scratchTexs[pingIdx % 2];

      // If this shader's later shader pass reads uOriginalTexture, capture pre-blur texture once
      if (job.wantsOrig && (job.type === 'blur' || job.type === 'gradientBlur') && savedOrigForShader !== job.shaderIdx) {
        saveOriginal(currentTex);
        savedOrigForShader = job.shaderIdx;
      }

      if (direct && job.type !== 'canvas') {
        gl.bindFramebuffer(gl.FRAMEBUFFER, outputFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, outputTex, 0);
      }

      if (job.type === 'glsl') {
        const defList = job.batch.map(b => b.def);
        const pipe = Shader._getGlslPipeline(defList);
        if (!pipe) continue;

        const amounts = new Float32Array(Shader._MAX);
        job.batch.forEach((b, idx) => { amounts[idx] = b.amount; });

        gl.useProgram(pipe.program);
        Shader._bindQuad(pipe.aPos);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, currentTex);
        gl.uniform1i(pipe.uTexture, 0);
        gl.uniform1i(pipe.uShaderCount, job.batch.length);
        gl.uniform1fv(pipe.uShaderAmounts, amounts);

        for (const b of job.batch) Shader._bindNamedUniforms(pipe, b.normalized, b.def.name);

        Shader._drawToFbo(destFbo, rW, rH);
        gl.disableVertexAttribArray(pipe.aPos);
        currentTex = destTex;
        pingIdx++;

      } else if (job.type === 'blur') {
        const pipe = Shader._getBlurPipeline();
        if (!pipe) continue;

        const passes = Math.max(job.amount >= 2 ? 2 : 1, Math.round(Math.ceil(job.amount) * (Draw.blurScale || 1)));
        const strength = Number.isFinite(job.normalized?.blurStrength) ? job.normalized.blurStrength : 1;
        gl.useProgram(pipe.program);
        Shader._bindQuad(pipe.aPos);
        gl.uniform2f(pipe.uTexelSize, 1 / outW, 1 / outH);
        gl.uniform1i(pipe.uTex, 0);
        gl.activeTexture(gl.TEXTURE0);

        for (let p = 0; p < passes; p++) {
          const pDestFbo = scratchFbos[pingIdx % 2];
          const pDestTex = scratchTexs[pingIdx % 2];
          gl.bindTexture(gl.TEXTURE_2D, currentTex);
          gl.uniform1f(pipe.uOffset, (job.amount / passes) * strength * (p + 0.5));
          Shader._drawToFbo(pDestFbo, rW, rH);
          currentTex = pDestTex;
          pingIdx++;
        }
        gl.disableVertexAttribArray(pipe.aPos);

      } else if (job.type === 'gradientBlur') {
        const pipe = Shader._getGradientBlurPipeline();
        if (!pipe) continue;

        const passes = Math.max(job.amount >= 2 ? 2 : 1, Math.round(Math.ceil(job.amount) * (Draw.blurScale || 1)));
        gl.useProgram(pipe.program);
        Shader._bindQuad(pipe.aPos);
        gl.uniform2f(pipe.uTexelSize, 1 / outW, 1 / outH);
        gl.uniform1i(pipe.uTex, 0);
        gl.uniform1f(pipe.uFadeStart, job.normalized.controls?.fadeStart ?? 0.6);
        gl.uniform1i(pipe.uEdge, job.normalized.controls?.edge ?? 0);
        gl.activeTexture(gl.TEXTURE0);

        for (let p = 0; p < passes; p++) {
          const pDestFbo = scratchFbos[pingIdx % 2];
          const pDestTex = scratchTexs[pingIdx % 2];
          gl.bindTexture(gl.TEXTURE_2D, currentTex);
          gl.uniform1f(pipe.uOffset, (job.amount / passes) * (p + 0.5));
          Shader._drawToFbo(pDestFbo, rW, rH);
          currentTex = pDestTex;
          pingIdx++;
        }
        gl.disableVertexAttribArray(pipe.aPos);

      } else if (job.type === 'canvas') {
        const skipRead = job.def.ignoresSource === true || job.pass.ignoresSource === true;
        const readFbo = scratchFbos[pingIdx % 2];
        Shader._runCanvasPass(currentTex, destTex, job.pass, rW, rH, outW, outH, job.amount, job.normalized, readFbo, skipRead);
        if (!skipRead) {
          // restore scratch attachment after readPixels
          gl.bindFramebuffer(gl.FRAMEBUFFER, readFbo);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, scratchTexs[pingIdx % 2], 0);
        }
        currentTex = destTex;
        pingIdx++;

      } else if (job.type === 'shader') {
        const pipe = Shader._getShaderPipeline(job.def, job.pass, job.passIdx);
        if (!pipe) continue;

        gl.useProgram(pipe.program);
        Shader._bindQuad(pipe.aPos);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, currentTex);
        gl.uniform1i(pipe.uTexture, 0);
        gl.uniform1f(pipe.uAmount, job.amount);

        let nextUnit = 1;
        if (pipe.uOriginalTexture !== null) {
          const origSrc = savedOrigForShader === job.shaderIdx ? scratch.origTex : currentTex;
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, origSrc);
          gl.uniform1i(pipe.uOriginalTexture, 1);
          nextUnit = 2;
        }

        if (pipe.uResolution != null) gl.uniform2f(pipe.uResolution, outW, outH);
        if (pipe.uCornerRadius != null) gl.uniform1f(pipe.uCornerRadius, Math.max(0, cornerRadius));
        if (pipe.uCornerSmoothing != null) gl.uniform1f(pipe.uCornerSmoothing, cornerSmoothing);

        if (pipe.uTime !== null) {
          const timeValue = (options.time !== undefined) ? options.time / 1000 : Shader._internalTime;
          gl.uniform1f(pipe.uTime, timeValue);
        }

        Shader._bindNamedUniforms(pipe, job.normalized, '', nextUnit);
        Shader._drawToFbo(destFbo, rW, rH);
        gl.disableVertexAttribArray(pipe.aPos);
        currentTex = destTex;
        pingIdx++;
      }
    }

    if (currentTex !== outputTex && skipComposite && currentTex === scratchTexs[0]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, outputFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, outputTex, 0);
      drawComposite(outputFbo);
    } else if (currentTex !== outputTex) {
      const blitPipe = Shader._getPassthroughPipeline();
      gl.useProgram(blitPipe.program);
      Shader._bindQuad(blitPipe.aPos);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, currentTex);
      gl.uniform1i(blitPipe.uTexture, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, outputFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, outputTex, 0);
      Shader._drawToFbo(outputFbo, rW, rH);
      gl.disableVertexAttribArray(blitPipe.aPos);
    }

    Shader._restoreGLState(prevState);

    return {
      texture: outputTex,
      width: outW,
      height: outH,
      offsetX: -paddingX,
      offsetY: -paddingY,
    };
  }

  static _getPassthroughPipeline() {
    const KEY = 'passthrough';
    if (Shader._pipelines.has(KEY)) return Shader._pipelines.get(KEY);

    const gl = Shader._gl;
    const vs = Shader._compileShader(gl.VERTEX_SHADER, Shader._QUAD_VS_SRC);
    const fs = Shader._compileShader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uTexture;
    void main() {
      gl_FragColor = texture2D(uTexture, vUv);
    }
  `);

    if (!vs || !fs) { Shader._pipelines.set(KEY, null); return null; }
    const program = Shader._linkProgram(vs, fs);
    if (!program) { Shader._pipelines.set(KEY, null); return null; }

    const pipe = {
      program,
      aPos: gl.getAttribLocation(program, 'aPos'),
      uTexture: gl.getUniformLocation(program, 'uTexture'),
    };
    Shader._pipelines.set(KEY, pipe);
    return pipe;
  }
}

const _ControlTypes = {
  Double: { validate: v => Number.isFinite(Number(v)), coerce: v => Number(v), default: () => 0, bind(gl, loc, value) { gl.uniform1f(loc, value); } },
  Bool: { validate: () => true, coerce: v => Boolean(v), default: () => false, bind(gl, loc, value) { gl.uniform1i(loc, value ? 1 : 0); } },
  Color: { validate: v => Array.isArray(v) && v.length >= 3, coerce: v => v, default: () => [1, 1, 1, 1], bind(gl, loc, value) { gl.uniform4f(loc, value[0] ?? 1, value[1] ?? 1, value[2] ?? 1, value[3] ?? 1); } },
  Vec2: { validate: v => Array.isArray(v) && v.length === 2, coerce: v => v, default: () => [0, 0], bind(gl, loc, value) { gl.uniform2f(loc, value[0] ?? 0, value[1] ?? 0); } },
  Vec3: { validate: v => Array.isArray(v) && v.length === 3, coerce: v => v, default: () => [0, 0, 0], bind(gl, loc, value) { gl.uniform3f(loc, value[0] ?? 0, value[1] ?? 0, value[2] ?? 0); } },
  Int: { validate: v => Number.isFinite(Number(v)), coerce: v => Math.round(Number(v)), default: () => 0, bind(gl, loc, value) { gl.uniform1i(loc, value); } },
  FloatArray: { validate: v => Array.isArray(v) || v instanceof Float32Array, coerce: v => v instanceof Float32Array ? v : v.map(Number), default: () => [], bind(gl, loc, value) { if (value.length) gl.uniform1fv(loc, value); } },
  Vec2Array: { validate: v => Array.isArray(v) || v instanceof Float32Array, coerce: v => v, default: () => [], bind(gl, loc, value) { if (value.length) gl.uniform2fv(loc, value); } },
  Vec4Array: { validate: v => Array.isArray(v) || v instanceof Float32Array, coerce: v => v, default: () => [], bind(gl, loc, value) { if (value.length) gl.uniform4fv(loc, value); } },
  DataTexture: {
    validate: v => v === null || v instanceof DataTexture,
    coerce: v => v,
    default: () => null,
    bind(gl, loc, value, state) {
      if (!value) return;
      value.upload(gl);
      const unit = state.nextTextureUnit++;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, value._glTex);
      gl.uniform1i(loc, unit);
    }
  },
  Ref: {
    validate: () => true,
    coerce: v => v,
    default: () => null,
    bind() {} // JS reference for canvas shader passes; no GLSL uniform
  }
};

export class DataTexture {
  constructor(data, width, height = 1, opts = {}) {
    const format = opts.format || (data instanceof Float32Array ? 'float' : 'ubyte');
    const filter = opts.filter || 'nearest';
    this._format = format;
    this._filter = filter;
    this._width = Math.max(1, Math.floor(width));
    this._height = Math.max(1, Math.floor(height));
    this._data = format === 'float'
      ? (data instanceof Float32Array ? data : new Float32Array(data))
      : (data instanceof Uint8Array ? data : new Uint8Array(data));
    this._glTex = null;
    this._dirty = true;
    this._allocatedW = 0;
    this._allocatedH = 0;
  }

  get width() { return this._width; }
  get height() { return this._height; }

  update(newData = null, width = null, height = null) {
    if (newData != null) {
      this._data = this._format === 'float'
        ? (newData instanceof Float32Array ? newData : new Float32Array(newData))
        : (newData instanceof Uint8Array ? newData : new Uint8Array(newData));
    }
    if (width != null) this._width = Math.max(1, Math.floor(width));
    if (height != null) this._height = Math.max(1, Math.floor(height));
    this._dirty = true;
  }

  upload(gl) {
    if (this._glTex && !this._dirty) return this._glTex;
    const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    const isFloat = this._format === 'float';
    const internalFormat = isFloat ? (isWebGL2 ? gl.RGBA32F : gl.RGBA) : gl.RGBA;
    const type = isFloat ? gl.FLOAT : gl.UNSIGNED_BYTE;
    const filterMode = this._filter === 'linear' ? gl.LINEAR : gl.NEAREST;

    if (!this._glTex) {
      this._glTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this._glTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filterMode);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filterMode);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, this._width, this._height, 0, gl.RGBA, type, this._data);
      this._allocatedW = this._width;
      this._allocatedH = this._height;
    } else {
      gl.bindTexture(gl.TEXTURE_2D, this._glTex);
      if (this._allocatedW !== this._width || this._allocatedH !== this._height) {
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, this._width, this._height, 0, gl.RGBA, type, this._data);
        this._allocatedW = this._width;
        this._allocatedH = this._height;
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this._width, this._height, gl.RGBA, type, this._data);
      }
    }
    this._dirty = false;
    return this._glTex;
  }

  destroy(gl) {
    if (this._glTex && gl) { gl.deleteTexture(this._glTex); }
    this._glTex = null;
    this._allocatedW = 0;
    this._allocatedH = 0;
    this._dirty = true;
  }
}

export class ShaderInstance {
  constructor(definition, layer) {
    this._definition = definition;
    this._layer = layer ?? null;
    this._controlValues = {};

    for (const ctrl of definition.controls) {
      const typeDef = _ControlTypes[ctrl.type];
      if (!typeDef) throw new TypeError(`Unknown control type "${ctrl.type}" on shader "${definition.name}"`);
      this._controlValues[ctrl.name] = ctrl.default !== undefined ? ctrl.default : typeDef.default();

      Object.defineProperty(this, ctrl.name, {
        get: () => this._controlValues[ctrl.name],
        set: (v) => {
          if (!typeDef.validate(v)) throw new TypeError(`Invalid value for "${ctrl.name}" (expected ${ctrl.type})`);
          this._controlValues[ctrl.name] = typeDef.coerce(v);
          if (this._layer) this._layer.dirty = true;
        },
        enumerable: true,
        configurable: false,
      });
    }
  }

  get name() { return this._definition.name; }
  get kind() { return this._definition.kind; }

  get [Symbol.toStringTag]() { return 'ShaderInstance'; }

  toCSS() {
    return this._definition.toCSS ? this._definition.toCSS(this) : null;
  }

  toString() {
    const vals = this._definition.controls
      .map(c => `${c.name}=${JSON.stringify(this._controlValues[c.name])}`).join(', ');
    return `ShaderInstance(${this.name}${vals ? ', ' + vals : ''})`;
  }

  rebind(layer) {
    this._layer = layer ?? null;
    return this;
  }
}
Shader.register({
  name: 'Saturate',
  kind: 1,
  ui: { label: 'Saturate', min: 0, max: 4, step: 0.01, default: 1 },
  toCSS: (f) => `saturate(${f.amount})`,
  passes: [{
    type: 'glsl',
    snippet: `vec3 apply_Saturate(vec3 c, float a) {
      return mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, a);
    }`,
  }],
});

Shader.register({
  name: 'Contrast',
  kind: 2,
  ui: { label: 'Contrast', min: 0, max: 4, step: 0.01, default: 1 },
  toCSS: (f) => `contrast(${f.amount})`,
  passes: [{
    type: 'glsl',
    snippet: `vec3 apply_Contrast(vec3 c, float a) {
      return (c - 0.5) * a + 0.5;
    }`,
  }],
});

Shader.register({
  name: 'HueShift',
  aliases: ['hue-shift', 'hue'],
  kind: 4,
  ui: { label: 'Hue Shift', min: -180, max: 180, step: 1, default: 0 },
  toCSS: (f) => `hue-rotate(${f.amount}deg)`,
  passes: [{
    type: 'glsl',
    snippet: `vec3 apply_HueShift(vec3 c, float a) {
      vec3 h = rgb2hsv(c);
      h.x = fract(h.x + (a / 360.0));
      return hsv2rgb(h);
    }`,
  }],
});

Shader.register({
  name: 'GaussianBlur',
  aliases: ['blur', 'gaussian-blur'],
  kind: 3,
  ui: { label: 'Gaussian Blur', min: 0, max: 64, step: 0.5, default: 8 },
  controls: [
    { name: 'amount', type: 'Double', default: 8 },
    { name: 'clipToBounds', type: 'Bool', default: true }
  ],
  toCSS: (f) => `blur(${f.amount}px)`,
  getPadding: (f) => f.clipToBounds ? 0 : Math.ceil(Math.max(0, f.amount) * 4),
  passes: [{ type: 'blur' }],
});


// Shader.register({
//   name: 'ASCII',
//   kind: 8,
//   passes: [{
//     type: 'canvas',
//     fn(ctx, w, h, amount) {
//       const img = ctx.getImageData(0, 0, w, h);
//       const data = img.data;

//       const chars = " :-=+*%$0#@"; //" .:-=+*#%@" todo chart
//       const fontSize = Math.max(4, Math.floor(amount * 40));
//       const step = fontSize;

//       ctx.clearRect(0, 0, w, h);
//       ctx.fillStyle = "black";
//       ctx.fillRect(0, 0, w, h);

//       ctx.font = `${fontSize}px monospace`;
//       ctx.textBaseline = "top";

//       for (let y = 0; y < h; y += step) {
//         for (let x = 0; x < w; x += step) {

//           let totalR = 0, totalG = 0, totalB = 0;
//           let count = 0;
//           let samples = [];

//           for (let sy = 0; sy < step; sy++) {
//             for (let sx = 0; sx < step; sx++) {
//               const px = x + sx;
//               const py = y + sy;
//               if (px < w && py < h) {
//                 const i = (py * w + px) * 4;
//                 const r = data[i], g = data[i + 1], b = data[i + 2];
//                 totalR += r; totalG += g; totalB += b;
//                 samples.push(0.299 * r + 0.587 * g + 0.114 * b);
//                 count++;
//               }
//             }
//           }

//           if (count === 0) continue;

//           const avgR = totalR / count;
//           const avgG = totalG / count;
//           const avgB = totalB / count;
//           const avgLum = (0.299 * avgR + 0.587 * avgG + 0.114 * avgB);
//           const variance = samples.reduce((acc, l) => acc + Math.abs(l - avgLum), 0) / count;
//           const edgeJumblePower = .8;
//           const noise = (Math.random() - 0.5) * variance * edgeJumblePower;

//           let charIdx = Math.floor(((avgLum + noise) / 255) * (chars.length - 1));
//           charIdx = Math.max(0, Math.min(chars.length - 1, charIdx));
//           const ch = chars[charIdx];
//           const tintBoost = 1.0 + (1.0 - (charIdx / (chars.length - 1))) * 2.0;

//           const r = Math.min(255, avgR * tintBoost);
//           const g = Math.min(255, avgG * tintBoost);
//           const b = Math.min(255, avgB * tintBoost);

//           ctx.fillStyle = `rgb(${r},${g},${b})`;
//           ctx.fillText(ch, x, h - y);
//         }
//       }
//     }
//   }]
// });

Shader.register({
  name: 'GradientBlur',
  aliases: ['gradient-blur'],
  kind: 3,
  ui: { label: 'Gradient Blur', min: 0, max: 64, step: 0.5, default: 16 },
  controls: [
    { name: 'amount', type: 'Double', default: 16 },
    { name: 'fadeStart', type: 'Double', default: 0.6 }, // blur kicks in at 60% from center
    { name: 'edge', type: 'Int', default: 0 },   // 0=both, 1=top, 2=bottom
  ],
  getPadding: () => 0, // applied to full scene overlay, no padding needed
  passes: [{ type: 'gradientBlur' }],
});


class History {
  static _batches = [];
  static _pending = null;
  static _index = -1;
  static _onCommit = () => { };

  static record(name) {
    if (this._pending) this.commit();
    this._pending = { name, actions: [], map: new Map() };
  }

  static push([old, val], key, id) {
    if (id === 0 || !this._pending) return;
    const keypath = `${id}.${key}`;
    let entry = this._pending.map.get(keypath);
    if (!entry) {
      entry = { key, id, old, new: val };
      this._pending.map.set(keypath, entry);
      this._pending.actions.push(entry);
    } else entry.new = val;
  }

  static commit() {
    if (!this._pending) return;

    if (this._batches.length === 0) {
      const initActions = this._pending.actions.map(a => ({ ...a, old: a.old, new: a.old }));
      this._batches.push({ name: 'Initial State', actions: initActions });
      this._index++;
      this._onCommit('Initial State', this._index);
    }

    const meaningfulActions = this._pending.actions.filter(a => a.old !== a.new);
    if (meaningfulActions.length === 0) {
      this._pending = null;
      return;
    }

    this._batches.splice(this._index + 1);
    this._batches.push({ name: this._pending.name, actions: meaningfulActions });
    this._index++;
    this._onCommit(this._pending.name, this._index);
    this._pending = null;
  }

  static undo() {
    if (this._index < 0) return;           // already at earliest state
    for (let a of this._batches[this._index].actions)
      this._apply(a.key, a.id, a.old);
    this._index = Math.max(this._index - 1, -1);
    this._onMove?.(this._index);
  }

  static redo() {
    if (this._index + 1 >= this._batches.length) return; // already at latest
    this._index = Math.min(this._index + 1, this._batches.length - 1);
    for (let a of this._batches[this._index].actions)
      this._apply(a.key, a.id, a.new);
    this._onMove?.(this._index);
  }

  static change(i) {
    while (this._index > i) this.undo();
    while (this._index < i) this.redo();
  }

  static batches() {
    return this._batches.map(b => ({ name: b.name, actions: b.actions }));
  }

  static changes() {
    return this._batches.map((b, i) => ({ id: i, name: b.name }));
  }

  static _apply(key, id, val) {
    const obj = Layer.all.get(id);
    if (!obj) return;
    const parts = key.split(".");
    let ref = obj;
    for (let i = 0; i < parts.length - 1; i++) ref = ref[parts[i]];
    ref[parts.at(-1)] = val;
  }
}

export class AssetStore {
  static assets = new Map();

  static set(name, type, texture, width, height, bitmap) {
    this.assets.set(name, {
      type: type || "img", // this is hardcoded
      resource: texture,
      width,
      height,
      preview: bitmap
    });
  }


  static get(name) {
    return this.assets.get(name)?.resource;
  }
  static remove(gl, name) {
    const a = this.assets.get(name);
    if (!a) return;
    if (a.type === 'img') gl.deleteTexture(a.resource);
    // 'mesh' type: no GL resource to free (pure JS Float32Arrays)
    this.assets.delete(name);
  }
  static rename(oldName, newName) {
    if (this.assets.has(oldName)) {
      this.assets.set(newName, this.assets.get(oldName));
      this.assets.delete(oldName);
    }
  }
}

// search("layer name") > Layer | null
// search(4) > Layer | null
// search({ id: 4 }) > SearchResult (.first > Layer)
// search({ type: "Volume" }).first > Layer | null
// search({ name: "test", hash: 0xeb801715 }).first
// search({ where: l => l.opacity < 1 }) > SearchResult
// search({}) > SearchResult
// search(/^Face /) > SearchResult
export class SearchResult extends Array {
  static _KEYS = new Set(['name', 'id', 'hash', 'type', 'parent', 'root', 'hidden', 'where']);

  static get [Symbol.species]() { return Array; }

  constructor(layers = []) {
    super();
    for (const l of layers) this.push(l);
  }

  get first() { return this.length ? this[0] : null; }
  get last() { return this.length ? this[this.length - 1] : null; }
  get all() { return Array.from(this); }
  get count() { return this.length; }
  get single() { return this.length === 1 ? this[0] : null; }
  at(i) { const v = super.at(i); return v === undefined ? null : v; }
  toString() { return `SearchResult(${this.length})`; }
  get [Symbol.toStringTag]() { return 'SearchResult'; }

  static _matchName(layerName, q) {
    if (q instanceof RegExp) return q.test(layerName ?? '');
    if (typeof q === 'string') return layerName === q;
    if (Array.isArray(q)) return q.includes(layerName);
    return false;
  }

  static _matchType(layer, type) {
    if (typeof type === 'function') return layer instanceof type;
    if (Array.isArray(type)) return type.some(t => SearchResult._matchType(layer, t));
    if (typeof type === 'string') {
      for (let c = layer.constructor; c; c = Object.getPrototypeOf(c)) {
        if (c === Function.prototype) break;
        if (c.name === type) return true;
        const tagDesc = c.prototype && Object.getOwnPropertyDescriptor(c.prototype, Symbol.toStringTag);
        if (tagDesc && typeof tagDesc.get === 'function' && tagDesc.get.call(layer) === type) return true;
      }
    }
    return false;
  }

  static _match(layer, q) {
    if (q.name !== undefined && !SearchResult._matchName(layer.name, q.name)) return false;
    if (q.id !== undefined && layer.id !== q.id) return false;
    if (q.hash !== undefined && (layer._hash?.() >>> 0) !== (Number(q.hash) >>> 0)) return false;
    if (q.type !== undefined && !SearchResult._matchType(layer, q.type)) return false;
    if (q.parent !== undefined) {
      const pid = (q.parent && typeof q.parent === 'object') ? q.parent.id : q.parent;
      if (layer.parent !== pid) return false;
    }
    if (q.root !== undefined && !!layer.root !== !!q.root) return false;
    if (q.hidden !== undefined && !!layer.hidden !== !!q.hidden) return false;
    if (typeof q.where === 'function' && !q.where(layer)) return false;
    for (const k of Object.keys(q)) {
      if (SearchResult._KEYS.has(k)) continue;
      if (layer[k] !== q[k]) return false;
    }
    return true;
  }

  static find(query) {
    if (typeof query === 'string') {
      for (const l of Layer.all.values()) if (l.name === query) return l;
      return null;
    }
    if (typeof query === 'number') return Layer.all.get(query) || null;
    if (query == null) return null;

    const out = [];
    if (query instanceof RegExp) {
      for (const l of Layer.all.values()) if (query.test(l.name ?? '')) out.push(l);
      return new SearchResult(out);
    }
    if (typeof query !== 'object') return null;
    for (const l of Layer.all.values()) if (SearchResult._match(l, query)) out.push(l);
    return new SearchResult(out);
  }
}

export const search = (query) => SearchResult.find(query);
