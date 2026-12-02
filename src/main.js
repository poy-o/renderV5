import { Point, Point3D, Rect, Size, Transform3D, Transform2D, Color, Motion, Layer, Volume, Emitter, Label, Controller, Bridge, Model, Light, View, Material3D, GL3D, Track, trackObject, Shader, ShaderInstance, DataTexture, AssetStore, SearchResult, search } from "./class.js";
import { initWasm, Matrix, recalcPos, calcResizePos, computeMeshBounds } from "./wasm.js";
export {
  Point, Point3D, Rect, Size, Transform3D, Transform2D, Color,
  Motion, Layer, Volume, Emitter, Label, Controller, Bridge, Model,
  Light, View, Material3D, GL3D, Track, trackObject, Shader, ShaderInstance, DataTexture,
  AssetStore, SearchResult, search,
  initWasm, Matrix, recalcPos, calcResizePos, computeMeshBounds,
};

export function deg(d) { return d * Math.PI / 180 }

export const r5 = {
  settings: Object.assign({
    antiAlias: true,
    antiAliasScale: 2,
    fps: 0,
    logChanges: 0,
  }, globalThis.r5?.settings),
};
globalThis.r5 = r5;

// awful evil webgl stuff
export class Draw {
  static _resolveReady = null;
  static ready = new Promise(r => { Draw._resolveReady = r; });
  static lastTime = 0;
  static queued = false;
  static state = undefined;
  static dirty = true;

  static blurScale = 1;
  static _buffer = -1;
  static renderScale = 1;

  static gl = null;
  static glctx = null;
  static ui = null;
  static uictx = null;
  static overlayTex = null;
  static fbo = null;
  static texScene = null;
  static texPing = null;
  static depthRb = null;
  static texSceneW = 0;
  static texSceneH = 0;
  static _groupFbos = [];
  static _groupBlitPipe = null;

  static get buffer() { return Draw._buffer; }
  static set buffer(v) { Draw.setBuffer(v); }

  static aaScale() {
    if (r5.settings.antiAlias === false) return 1;
    const n = Number(r5.settings.antiAliasScale);
    return Math.min(3, Number.isFinite(n) && n > 0 ? n : 2);
  }

  static _pending = false;
  static _inFlight = false;
  static _waiters = [];
  static _loopId = 0;
  static _active = false;
  static _idle = 0;
  static _timerId = 0;
  static _fpsOverride = 0;
  static _paused = typeof document !== 'undefined' ? document.hidden : false;
  static _mirrorEl = null;
  static _lastMirror = 0;

  static perf = {
    frameMs: 0, avgMs: 0, maxMs: 0, fps: 0, frames: 0, dropped: 0,
    lastFrame: 0, fpsTarget: 0, lastError: '', _acc: 0, _accN: 0, _fpsT: 0,
    intervalMs: 0, _prevEnd: 0,
  };

  static get pending() { return Draw._pending; }
  static get inFlight() { return Draw._inFlight; }
  static get fpsCap() { return Draw._fpsOverride; }

  static _targetInterval() {
    const s = (typeof r5.settings.fps === 'number' && r5.settings.fps > 0) ? r5.settings.fps : 0;
    let f = Draw._fpsOverride;
    if (f && s) f = Math.min(f, s);
    else if (!f) f = s;
    Draw.perf.fpsTarget = f;
    return f ? 1000 / f : 0;
  }

  static _flush(list) { for (let i = 0; i < list.length; i++) list[i](); }
  static _drainAll() { const w = Draw._waiters; Draw._waiters = []; Draw._flush(w); }

  static _clearWake() {
    if (Draw._loopId) { cancelAnimationFrame(Draw._loopId); Draw._loopId = 0; }
    if (Draw._timerId) { clearTimeout(Draw._timerId); Draw._timerId = 0; }
    Draw._active = false;
  }

  // persistent rAF so triggers run same frame
  static _loop() {
    Draw._loopId = 0;
    if (Draw._paused) { Draw._active = false; return; }
    if (Draw._pending && !Draw._inFlight) { Draw._run(); Draw._idle = 0; }
    else if (!Draw._inFlight) { if (++Draw._idle > 10) { Draw._active = false; return; } }
    if (Draw._active) Draw._loopId = requestAnimationFrame(Draw._loop);
  }

  static _kick() {
    if (Draw._paused) return;
    const interval = Draw._targetInterval();
    if (!interval) {
      Draw._active = true;
      if (!Draw._loopId) Draw._loopId = requestAnimationFrame(Draw._loop);
    } else {
      if (Draw._timerId) return;
      const wait = Math.max(0, interval - (performance.now() - Draw.perf.lastFrame));
      Draw._timerId = setTimeout(() => {
        Draw._timerId = 0;
        if (!Draw._paused && Draw._pending && !Draw._inFlight) Draw._run();
      }, wait);
    }
  }

  static async _run() {
    if (Draw._paused || Draw._inFlight || !Draw._pending) return;
    Draw._pending = false;
    Draw._inFlight = true;
    const mine = Draw._waiters; Draw._waiters = [];
    const t0 = performance.now();
    const perf = Draw.perf;

    try {
      await Draw.frame();
    } catch (e) {
      perf.lastError = String(e && e.stack ? e.stack : e);
      console.error('[r5]: frame error:', e);
    } finally {
      Draw._inFlight = false;
      const t1 = performance.now();
      const ms = t1 - t0;

      perf.frameMs = ms;
      perf.maxMs = Math.max(perf.maxMs, ms);
      perf._acc += ms; perf._accN++;
      if (t1 - perf._fpsT >= 500) {
        perf.avgMs = perf._acc / Math.max(1, perf._accN);
        perf.fps = perf._accN * 1000 / (t1 - perf._fpsT);
        perf._acc = 0; perf._accN = 0; perf._fpsT = t1;
      }
      perf.frames++;
      perf.lastFrame = t1;
      if (perf._prevEnd) {
        const dt = t1 - perf._prevEnd;
        perf.intervalMs = perf.intervalMs ? perf.intervalMs * 0.8 + dt * 0.2 : dt;
      }
      perf._prevEnd = t1;
      Draw.lastTime = t1;

      if (Draw._mirrorEl && t1 - Draw._lastMirror > 250) {
        Draw._lastMirror = t1;
        Draw._mirrorEl.textContent = 'frames=' + perf.frames
          + ' fps=' + perf.fps.toFixed(1)
          + ' avg=' + perf.avgMs.toFixed(2)
          + ' iv=' + perf.intervalMs.toFixed(1)
          + ' b=' + (Draw.blurScale || 1)
          + ' buf=' + (Draw.renderScale || 1)
          + ' max=' + perf.maxMs.toFixed(1)
          + (perf.lastError ? ' ERR=' + perf.lastError.split('\n')[0] : '');
      }
      Draw._flush(mine);
      if (Draw._pending && !Draw._paused) Draw._kick();
    }
  }

  static request(reason) {
    Draw._pending = true;
    const p = new Promise(res => Draw._waiters.push(res));
    if (Draw._paused) { Draw._drainAll(); return p; }
    Draw._kick();
    return p;
  }

  static refresh(layer) {
    if (!Draw.gl) return false;
    if (layer && typeof layer.isOnScreen === 'function' && !layer.isOnScreen(Draw.gl.width, Draw.gl.height))
      return false;
    return Draw.request('refresh');
  }

  static setFpsCap(f) {
    f = f > 0 ? f : 0;
    if (f === Draw._fpsOverride) return;
    Draw._fpsOverride = f;
    Draw._clearWake();
    Draw._kick();
  }

  static tiers = [
    { name: 'high', blur: 1, fpsCap: 0 },
    { name: 'medium', blur: 0.75, fpsCap: 0 },
    { name: 'low', blur: 0.5, fpsCap: 0 },
    { name: 'min', blur: 0.35, fpsCap: 0 },
  ];
  static _SCALE_STEPS = [1, 0.85, 0.75, 0.6, 0.5, 0.4, 0.3];
  static _FLOOR_FPS = 30;
  static _RESTORE_FPS = 50;
  static _tier = 0;
  static _applied = -1;
  static _qualityEnabled = true;
  static _forced = -1;
  static _cooldown = 0;
  static _scaleStep = 0;
  static _scaleApplied = -1;

  static get tier() { return Draw._tier; }
  static get qualityName() { return Draw.tiers[Draw._tier].name; }
  static get qualityEnabled() { return Draw._qualityEnabled; }

  static quality = {
    tiers: Draw.tiers,
    get tier() { return Draw._tier; },
    get name() { return Draw.tiers[Draw._tier].name; },
    get enabled() { return Draw._qualityEnabled; },
    setTier(i) { Draw.setTier(i); },
    setEnabled(v) { Draw.setQualityEnabled(v); },
    setBuffer(v) { Draw.setBuffer(v); },
  };

  static _bufferingOn() { return Draw._buffer > 0 && Draw._buffer < 1; }

  static _floorStep() {
    let i = 0;
    while (i + 1 < Draw._SCALE_STEPS.length && Draw._SCALE_STEPS[i + 1] >= Draw._buffer) i++;
    return i;
  }

  static _applyScale() {
    if (!Draw._bufferingOn()) {
      if (Draw._scaleApplied !== 0) { Draw.renderScale = 1; Draw._scaleApplied = 0; }
      return;
    }
    if (Draw._scaleApplied === Draw._scaleStep) return;
    Draw.renderScale = Draw._SCALE_STEPS[Draw._scaleStep];
    Draw._scaleApplied = Draw._scaleStep;
  }

  static _applyQuality() {
    if (Draw._applied === Draw._tier) return;
    const t = Draw.tiers[Draw._tier];
    Draw.blurScale = t.blur;
    Draw.setFpsCap(t.fpsCap);
    Draw._applied = Draw._tier;
  }

  static setTier(i) {
    Draw._tier = Math.max(0, Math.min(Draw.tiers.length - 1, i));
    Draw._applyQuality();
  }

  static setQualityEnabled(v) {
    Draw._qualityEnabled = !!v;
    if (!Draw._qualityEnabled) {
      Draw._tier = 0;
      Draw._scaleStep = 0;
      Draw._applyQuality();
      Draw._applyScale();
    }
  }

  static setBuffer(v) {
    const n = Number(v);
    Draw._buffer = Number.isFinite(n) ? n : -1;
    Draw._scaleStep = 0;
    if (Draw._bufferingOn()) {
      Draw._scaleApplied = -1;
      Draw._applyScale();
    } else {
      Draw.renderScale = 1;
      Draw._scaleApplied = 0;
    }
    Draw.request('Draw.buffer');
  }

  static _tickQuality() {
    if (!Draw._qualityEnabled) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    Draw._applyQuality();
    Draw._applyScale();
    if (Draw._forced >= 0) return;
    if (Draw._cooldown > 0) { Draw._cooldown--; return; }

    const p = Draw.perf;
    if (!p.intervalMs || p.frames < 30) return;
    const fps = 1000 / p.intervalMs;

    if (fps < Draw._FLOOR_FPS) {
      if (Draw._bufferingOn() && Draw._scaleStep < Draw._floorStep()) {
        Draw._scaleStep = Math.min(Draw._floorStep(), Draw._scaleStep + (fps < 12 ? 2 : 1));
        Draw._cooldown = 1;
        Draw._applyScale();
        return;
      }
      if (Draw._tier < Draw.tiers.length - 1) {
        Draw._tier = Math.min(Draw.tiers.length - 1, Draw._tier + (fps < 12 ? 2 : 1));
        Draw._cooldown = 1;
        Draw._applyQuality();
      }
    } else if (fps > Draw._RESTORE_FPS) {
      if (Draw._tier > 0) { Draw._tier--; Draw._cooldown = 8; Draw._applyQuality(); }
      else if (Draw._bufferingOn() && Draw._scaleStep > 0) { Draw._scaleStep--; Draw._cooldown = 8; Draw._applyScale(); }
    }
  }

  static initFBO(ctx, width, height) {
    const fbo = ctx.createFramebuffer();
    const texScene = ctx.createTexture();
    const texPing = ctx.createTexture();
    const depthRb = ctx.createRenderbuffer(); // Depth buffer

    [texScene, texPing].forEach(tex => {
      ctx.bindTexture(ctx.TEXTURE_2D, tex);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
      ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, width, height, 0,
        ctx.RGBA, ctx.UNSIGNED_BYTE, null);
    });

    ctx.bindRenderbuffer(ctx.RENDERBUFFER, depthRb);
    ctx.renderbufferStorage(ctx.RENDERBUFFER, ctx.DEPTH24_STENCIL8 || ctx.DEPTH_STENCIL, width, height);

    ctx.bindFramebuffer(ctx.FRAMEBUFFER, fbo);
    ctx.framebufferTexture2D(ctx.FRAMEBUFFER, ctx.COLOR_ATTACHMENT0,
      ctx.TEXTURE_2D, texScene, 0);
    ctx.framebufferRenderbuffer(ctx.FRAMEBUFFER, ctx.DEPTH_STENCIL_ATTACHMENT,
      ctx.RENDERBUFFER, depthRb);

    ctx.bindFramebuffer(ctx.FRAMEBUFFER, null);
    ctx.bindRenderbuffer(ctx.RENDERBUFFER, null);
    ctx.bindTexture(ctx.TEXTURE_2D, null);

    Draw.texSceneW = width;
    Draw.texSceneH = height;

    return { fbo, texScene, texPing, depthRb };
  }

  static clipChain(layer) {
    let chain = null;
    let pId = layer.parent;
    while (pId !== null && pId !== undefined) {
      const p = Layer.all.get(pId);
      if (!p) break;
      if (p.clip) (chain || (chain = [])).push(p);
      pId = p.parent;
    }
    if (chain && chain.length > 1) chain.reverse();
    return chain;
  }

  static sameClipChain(a, b) {
    if (a === b) return true;
    if (!a || !b || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  static applyClipChain(glctx, chain) {
    if (!chain) {
      glctx.disable(glctx.STENCIL_TEST);
      glctx.stencilMask(0xFF);
      return;
    }
    glctx.enable(glctx.STENCIL_TEST);
    glctx.stencilMask(0xFF);
    glctx.clearStencil(0);
    glctx.clear(glctx.STENCIL_BUFFER_BIT);
    glctx.colorMask(false, false, false, false);
    for (let i = 0; i < chain.length; i++) {
      const c = chain[i];
      const m = c.getFullWorldMatrix4();
      const [p0, p1, p2, p3] = c.projectLayerQuad(m, 0, 0, c.bounds.size.width, c.bounds.size.height, 0);
      glctx.stencilFunc(glctx.EQUAL, i, 0xFF);
      glctx.stencilOp(glctx.KEEP, glctx.KEEP, glctx.INCR);
      Draw.GL.pushQuad(p0, p1, p2, p3, [1, 1, 1, 1], null, false);
      Draw.GL.flush();
    }
    glctx.colorMask(true, true, true, true);
    glctx.stencilMask(0x00);
    glctx.stencilFunc(glctx.EQUAL, chain.length, 0xFF);
    glctx.stencilOp(glctx.KEEP, glctx.KEEP, glctx.KEEP);
  }

  static _acquireGroupFbo(ctx, depth, rw, rh) {
    let entry = Draw._groupFbos[depth];
    if (!entry) {
      const fbo = ctx.createFramebuffer();
      const tex = ctx.createTexture();
      const depthRb = ctx.createRenderbuffer();
      ctx.bindTexture(ctx.TEXTURE_2D, tex);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
      ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, rw, rh, 0, ctx.RGBA, ctx.UNSIGNED_BYTE, null);
      ctx.bindRenderbuffer(ctx.RENDERBUFFER, depthRb);
      ctx.renderbufferStorage(ctx.RENDERBUFFER, ctx.DEPTH24_STENCIL8 || ctx.DEPTH_STENCIL, rw, rh);
      ctx.bindFramebuffer(ctx.FRAMEBUFFER, fbo);
      ctx.framebufferTexture2D(ctx.FRAMEBUFFER, ctx.COLOR_ATTACHMENT0, ctx.TEXTURE_2D, tex, 0);
      ctx.framebufferRenderbuffer(ctx.FRAMEBUFFER, ctx.DEPTH_STENCIL_ATTACHMENT, ctx.RENDERBUFFER, depthRb);
      ctx.bindFramebuffer(ctx.FRAMEBUFFER, null);
      ctx.bindRenderbuffer(ctx.RENDERBUFFER, null);
      ctx.bindTexture(ctx.TEXTURE_2D, null);
      entry = { fbo, tex, depthRb, w: rw, h: rh };
      Draw._groupFbos[depth] = entry;
    } else if (entry.w !== rw || entry.h !== rh) {
      ctx.bindTexture(ctx.TEXTURE_2D, entry.tex);
      ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, rw, rh, 0, ctx.RGBA, ctx.UNSIGNED_BYTE, null);
      ctx.bindRenderbuffer(ctx.RENDERBUFFER, entry.depthRb);
      ctx.renderbufferStorage(ctx.RENDERBUFFER, ctx.DEPTH24_STENCIL8 || ctx.DEPTH_STENCIL, rw, rh);
      ctx.bindRenderbuffer(ctx.RENDERBUFFER, null);
      ctx.bindTexture(ctx.TEXTURE_2D, null);
      entry.w = rw;
      entry.h = rh;
    }
    return entry;
  }

  static _getGroupBlitPipeline() {
    if (Draw._groupBlitPipe) return Draw._groupBlitPipe;
    const ctx = Draw.glctx;
    const vs = Shader._compileShader(ctx.VERTEX_SHADER, Shader._QUAD_VS_SRC);
    const fs = Shader._compileShader(ctx.FRAGMENT_SHADER, `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uTexture;
      uniform float uOpacity;
      void main() {
        gl_FragColor = texture2D(uTexture, vUv) * uOpacity;
      }
    `);
    if (!vs || !fs) return null;
    const program = Shader._linkProgram(vs, fs);
    if (!program) return null;
    Draw._groupBlitPipe = {
      program,
      aPos: ctx.getAttribLocation(program, 'aPos'),
      uTexture: ctx.getUniformLocation(program, 'uTexture'),
      uOpacity: ctx.getUniformLocation(program, 'uOpacity'),
    };
    return Draw._groupBlitPipe;
  }

  static _blitGroup(ctx, targetFbo, tex, opacity, rw, rh) {
    const pipe = Draw._getGroupBlitPipeline();
    if (!pipe) return;
    const prevProg = ctx.getParameter(ctx.CURRENT_PROGRAM);
    const prevActive = ctx.getParameter(ctx.ACTIVE_TEXTURE);
    ctx.bindFramebuffer(ctx.FRAMEBUFFER, targetFbo);
    ctx.viewport(0, 0, rw, rh);
    ctx.disable(ctx.DEPTH_TEST);
    ctx.depthMask(false);
    ctx.enable(ctx.BLEND);
    ctx.blendFunc(ctx.ONE, ctx.ONE_MINUS_SRC_ALPHA);
    ctx.useProgram(pipe.program);
    Shader._bindQuad(pipe.aPos);
    ctx.activeTexture(ctx.TEXTURE0);
    ctx.bindTexture(ctx.TEXTURE_2D, tex);
    ctx.uniform1i(pipe.uTexture, 0);
    ctx.uniform1f(pipe.uOpacity, opacity);
    ctx.drawArrays(ctx.TRIANGLE_STRIP, 0, 4);
    ctx.disableVertexAttribArray(pipe.aPos);
    ctx.bindTexture(ctx.TEXTURE_2D, null);
    ctx.blendFuncSeparate(
      ctx.SRC_ALPHA,
      ctx.ONE_MINUS_SRC_ALPHA,
      ctx.ONE,
      ctx.ONE_MINUS_SRC_ALPHA
    );
    ctx.enable(ctx.DEPTH_TEST);
    ctx.depthMask(true);
    ctx.useProgram(prevProg);
    ctx.activeTexture(prevActive);
  }

  static async frame() {
    Draw.dirty = false;
    if (!Draw.gl || !Draw.glctx || !Draw.GL) return;
    const w = Draw.gl.width, h = Draw.gl.height;
    const ctx = Draw.glctx;
    if (10) {
      const s = (Number.isFinite(Draw.renderScale) && Draw.renderScale > 0)
        ? Draw.renderScale : 1;
      const aa = Draw.aaScale();
      const rw = Math.max(1, Math.round(w * s * aa));
      const rh = Math.max(1, Math.round(h * s * aa));

      if (Draw.texSceneW !== rw || Draw.texSceneH !== rh) {
        [Draw.texScene, Draw.texPing].forEach(tex => {
          ctx.bindTexture(ctx.TEXTURE_2D, tex);
          ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, rw, rh, 0,
            ctx.RGBA, ctx.UNSIGNED_BYTE, null);
        });
        ctx.bindRenderbuffer(ctx.RENDERBUFFER, Draw.depthRb);
        ctx.renderbufferStorage(ctx.RENDERBUFFER, ctx.DEPTH24_STENCIL8 || ctx.DEPTH_STENCIL, rw, rh);
        ctx.bindRenderbuffer(ctx.RENDERBUFFER, null);
        Draw.texSceneW = rw;
        Draw.texSceneH = rh;
      }
      ctx.bindFramebuffer(ctx.FRAMEBUFFER, Draw.fbo);
      ctx.framebufferTexture2D(ctx.FRAMEBUFFER, ctx.COLOR_ATTACHMENT0,
        ctx.TEXTURE_2D, Draw.texScene, 0);

      ctx.clearColor(0, 0, 0, 0);
      ctx.clear(ctx.COLOR_BUFFER_BIT | ctx.DEPTH_BUFFER_BIT);

      Draw.GL.begin(w, h, false, rw, rh);
      GL3D.beginFrame(w, h);

      const rootLayers = [];
      const nonRoot = [];
      let lightDirty = false;
      for (const l of Layer.all.values()) {
        if (l.root) rootLayers.push(l);
        else if (l instanceof Light) {
          if (l.dirty) { lightDirty = true; l.dirty = false; }
        } else if (!l.hidden) {
          nonRoot.push(l);
        }
      }

      await Promise.all(rootLayers.map(l => l.refresh(0, true, true, null, false)));

      for (const l of nonRoot) {
        const m = l.getFullWorldMatrix4();
        l._sortZ = m[2] * (l.bounds.size.width * 0.5) + m[6] * (l.bounds.size.height * 0.5) + m[14];
      }
      nonRoot.sort((a, b) => a._sortZ - b._sortZ);

      const childCount = new Map();
      for (let i = 0; i < nonRoot.length; i++) {
        const pid = nonRoot[i].parent;
        if (pid != null) childCount.set(pid, (childCount.get(pid) || 0) + 1);
      }
      const groupSet = new Set();
      const zeroGroups = new Set();
      for (let i = 0; i < nonRoot.length; i++) {
        const l = nonRoot[i];
        if (l instanceof Bridge) continue;
        const op = l.opacity ?? 1;
        if (op < 1 && childCount.has(l.id)) {
          if (op <= 0) zeroGroups.add(l.id);
          else groupSet.add(l.id);
        }
      }

      if (groupSet.size === 0 && zeroGroups.size === 0) {
        const visible = [];
        let hasAnyBackdrop = false;
        let hasAny3D = false;
        let hasAnyClip = false;
        for (const l of nonRoot) {
          if (l.isOffscreen(0, w, h)) continue;
          visible.push(l);
          const clip = Draw.clipChain(l);
          l._clipChain = clip;
          if (clip) hasAnyClip = true;
          if (l.material instanceof Material3D || (typeof l.usesGL3D === 'function' && l.usesGL3D())) {
            hasAny3D = true;
            if (l.material instanceof Material3D && l.material.wantsBackdrop) hasAnyBackdrop = true;
          } else if (l.sampleBackdrop) {
            hasAnyBackdrop = true;
          }
        }

        let backdropIsDirty = lightDirty;

        if (!hasAnyBackdrop && !hasAny3D && !hasAnyClip) {
          await Promise.all(visible.map(l => l.refresh(0, false, true, null, false)));
        } else {
          // Sequential path — needed when any layer samples the backdrop,
          // draws 3D geometry with a material, or clips to an ancestor
          let activeClip = null;
          for (const layer of visible) {
            if (!Draw.sameClipChain(layer._clipChain, activeClip)) {
              Draw.GL.flush();
              Draw.applyClipChain(ctx, layer._clipChain);
              activeClip = layer._clipChain;
            }
            if (layer.dirty) backdropIsDirty = true;

            const uses3D = layer.material instanceof Material3D || (typeof layer.usesGL3D === 'function' && layer.usesGL3D());
            const wantsScene = layer.sampleBackdrop || (layer.material instanceof Material3D && layer.material.wantsBackdrop);

            if (wantsScene && (backdropIsDirty || layer.dirty || uses3D)) {
              Draw.GL.flush();
              if (uses3D) {
                ctx.bindTexture(ctx.TEXTURE_2D, Draw.texPing);
                ctx.copyTexSubImage2D(ctx.TEXTURE_2D, 0, 0, 0, 0, 0, rw, rh);
                ctx.bindTexture(ctx.TEXTURE_2D, null);
                await layer.refresh(0, false, true, null, false, Draw.texPing);
              } else {
                const world4 = layer.getFullWorldMatrix4();
                const lw = layer.bounds.size.width;
                const lh = layer.bounds.size.height;
                const normalized = layer.shaders?.map(s => Shader._normalize(s)).filter(Boolean) ?? [];
                const { paddingX, paddingY } = Shader._getPadding(normalized);
                const [p0, p1, p2, p3] = layer.projectLayerQuad(
                  world4,
                  -paddingX, -paddingY,
                  lw + paddingX * 2,
                  lh + paddingY * 2,
                  0
                );
                const capture = Draw.GL.captureBackdropFromFBO(p0, p1, p2, p3, Draw.texPing, w, h);
                const sx = rw / Math.max(1, w), sy = rh / Math.max(1, h);
                const cx0 = Math.max(0, Math.floor(capture.x * sx) - 2);
                const cy0 = Math.max(0, Math.floor(capture.y * sy) - 2);
                const cx1 = Math.min(rw, Math.ceil((capture.x + capture.w) * sx) + 2);
                const cy1 = Math.min(rh, Math.ceil((capture.y + capture.h) * sy) + 2);

                if (cx1 > cx0 && cy1 > cy0) {
                  ctx.bindTexture(ctx.TEXTURE_2D, Draw.texPing);
                  ctx.copyTexSubImage2D(ctx.TEXTURE_2D, 0, cx0, cy0, cx0, cy0, cx1 - cx0, cy1 - cy0);
                  ctx.bindTexture(ctx.TEXTURE_2D, null);
                }
                await layer.refresh(0, false, true, capture, false);
              }
            } else await layer.refresh(0, false, true, null, false);
          }
          if (activeClip) {
            Draw.GL.flush();
            ctx.disable(ctx.STENCIL_TEST);
            ctx.stencilMask(0xFF);
          }
        }
      } else {
        const bridges = [];
        const topList = [];
        const groupLists = new Map();
        for (const gId of groupSet) groupLists.set(gId, []);

        for (let i = 0; i < nonRoot.length; i++) {
          const l = nonRoot[i];
          if (l instanceof Bridge) {
            bridges.push(l);
            continue;
          }
          if (zeroGroups.has(l.id)) continue;

          let hiddenByZero = false;
          let ownerGroup = null;
          for (let pid = l.parent; pid != null;) {
            if (zeroGroups.has(pid)) { hiddenByZero = true; break; }
            if (ownerGroup === null && groupSet.has(pid)) ownerGroup = pid;
            const p = Layer.all.get(pid);
            if (!p || p.root || p.id <= 0) break;
            if ((p.opacity ?? 1) <= 0) { hiddenByZero = true; break; }
            pid = p.parent;
          }
          if (hiddenByZero) continue;

          const isGroup = groupSet.has(l.id);
          const offscreen = l.isOffscreen(0, w, h);

          if (isGroup) {
            if (ownerGroup !== null) groupLists.get(ownerGroup).push(l);
            else topList.push(l);
            if (!offscreen) {
              l._clipChain = Draw.clipChain(l);
              groupLists.get(l.id).push(l);
            }
          } else {
            if (offscreen) continue;
            l._clipChain = Draw.clipChain(l);
            if (ownerGroup !== null) groupLists.get(ownerGroup).push(l);
            else topList.push(l);
          }
        }

        const renderPass = async (list, targetFbo, depth, currentGroup, parentFbo) => {
          let activeClip = null;
          let backdropIsDirty = lightDirty;
          for (let i = 0; i < list.length; i++) {
            const layer = list[i];
            if (layer !== currentGroup && groupLists.has(layer.id)) {
              const sub = groupLists.get(layer.id);
              if (!sub.length) continue;
              Draw.GL.flush();
              if (activeClip) {
                ctx.disable(ctx.STENCIL_TEST);
                ctx.stencilMask(0xFF);
                activeClip = null;
              }
              const gfbo = Draw._acquireGroupFbo(ctx, depth, rw, rh);
              ctx.bindFramebuffer(ctx.FRAMEBUFFER, gfbo.fbo);
              ctx.viewport(0, 0, rw, rh);
              ctx.colorMask(true, true, true, true);
              ctx.depthMask(true);
              ctx.stencilMask(0xFF);
              ctx.clearColor(0, 0, 0, 0);
              ctx.clearDepth(1.0);
              ctx.clearStencil(0);
              ctx.clear(ctx.COLOR_BUFFER_BIT | ctx.DEPTH_BUFFER_BIT | ctx.STENCIL_BUFFER_BIT);
              await renderPass(sub, gfbo.fbo, depth + 1, layer, targetFbo);
              Draw.GL.flush();
              Draw._blitGroup(ctx, targetFbo, gfbo.tex, layer.opacity ?? 1, rw, rh);
              backdropIsDirty = true;
              continue;
            }

            if (!Draw.sameClipChain(layer._clipChain, activeClip)) {
              Draw.GL.flush();
              Draw.applyClipChain(ctx, layer._clipChain);
              activeClip = layer._clipChain;
            }
            if (layer.dirty) backdropIsDirty = true;

            const isSelfGroup = layer === currentGroup;
            const savedOp = isSelfGroup ? layer._opacity : null;
            if (isSelfGroup) layer._opacity = 1;
            try {
              const uses3D = layer.material instanceof Material3D || (typeof layer.usesGL3D === 'function' && layer.usesGL3D());
              const wantsScene = layer.sampleBackdrop || (layer.material instanceof Material3D && layer.material.wantsBackdrop);

              if (wantsScene && (backdropIsDirty || layer.dirty || uses3D)) {
                Draw.GL.flush();
                const readFbo = (isSelfGroup && parentFbo) ? parentFbo : targetFbo;
                if (readFbo !== targetFbo) ctx.bindFramebuffer(ctx.FRAMEBUFFER, readFbo);
                if (uses3D) {
                  ctx.bindTexture(ctx.TEXTURE_2D, Draw.texPing);
                  ctx.copyTexSubImage2D(ctx.TEXTURE_2D, 0, 0, 0, 0, 0, rw, rh);
                  ctx.bindTexture(ctx.TEXTURE_2D, null);
                  if (readFbo !== targetFbo) ctx.bindFramebuffer(ctx.FRAMEBUFFER, targetFbo);
                  await layer.refresh(0, false, true, null, false, Draw.texPing);
                } else {
                  const world4 = layer.getFullWorldMatrix4();
                  const lw = layer.bounds.size.width;
                  const lh = layer.bounds.size.height;
                  const normalized = layer.shaders?.map(s => Shader._normalize(s)).filter(Boolean) ?? [];
                  const { paddingX, paddingY } = Shader._getPadding(normalized);
                  const [p0, p1, p2, p3] = layer.projectLayerQuad(
                    world4,
                    -paddingX, -paddingY,
                    lw + paddingX * 2,
                    lh + paddingY * 2,
                    0
                  );
                  const capture = Draw.GL.captureBackdropFromFBO(p0, p1, p2, p3, Draw.texPing, w, h);
                  const sx = rw / Math.max(1, w), sy = rh / Math.max(1, h);
                  const cx0 = Math.max(0, Math.floor(capture.x * sx) - 2);
                  const cy0 = Math.max(0, Math.floor(capture.y * sy) - 2);
                  const cx1 = Math.min(rw, Math.ceil((capture.x + capture.w) * sx) + 2);
                  const cy1 = Math.min(rh, Math.ceil((capture.y + capture.h) * sy) + 2);

                  if (cx1 > cx0 && cy1 > cy0) {
                    ctx.bindTexture(ctx.TEXTURE_2D, Draw.texPing);
                    ctx.copyTexSubImage2D(ctx.TEXTURE_2D, 0, cx0, cy0, cx0, cy0, cx1 - cx0, cy1 - cy0);
                    ctx.bindTexture(ctx.TEXTURE_2D, null);
                  }
                  if (readFbo !== targetFbo) ctx.bindFramebuffer(ctx.FRAMEBUFFER, targetFbo);
                  await layer.refresh(0, false, true, capture, false);
                }
              } else await layer.refresh(0, false, true, null, false);
            } finally {
              if (isSelfGroup) layer._opacity = savedOp;
            }
          }
          if (activeClip) {
            Draw.GL.flush();
            ctx.disable(ctx.STENCIL_TEST);
            ctx.stencilMask(0xFF);
          }
        };

        await renderPass(topList, Draw.fbo, 0, null, null);
        for (let i = 0; i < bridges.length; i++) {
          await bridges[i].refresh(0, false, true, null, false);
        }
      }

      Draw.GL.flush();
      if (typeof document !== 'undefined' && document.selectedLayers && typeof globalThis.drawSelection === 'function') await globalThis.drawSelection(document.selectedLayers);
      else Draw.GL.clearOverlay();
      Draw.GL.drawOverlay();

      Draw.present(Draw.texScene, w, h);
    } else {
      ctx.bindFramebuffer(ctx.FRAMEBUFFER, null);

      // 1. CLEAR EVERYTHING
      ctx.clearDepth(1.0);
      ctx.clear(ctx.COLOR_BUFFER_BIT | ctx.DEPTH_BUFFER_BIT);

      ctx.enable(ctx.DEPTH_TEST);
      ctx.depthFunc(ctx.LEQUAL);
      ctx.depthMask(true);

      Draw.GL.begin(w, h, true);

      const allLayers = [...Layer.all.values()].sort((a, b) => (a.id - b.id));

      let backdropIsDirty = false;

      for (const layer of allLayers) {
        if (layer.dirty) backdropIsDirty = true;

        if (layer.sampleBackdrop && (backdropIsDirty || layer.dirty)) {
          Draw.GL.partialFlush();
          const world4 = layer.getFullWorldMatrix4();
          const [p0, p1, p2, p3] = layer.projectLayerQuad(world4, 0, 0, layer.bounds.size.width, layer.bounds.size.height, 0);

          const capture = Draw.GL.captureBackdrop(p0, p1, p2, p3);
          await layer.refresh(0, false, true, capture, false);

          Draw.GL.partialFlush();
          if (capture) Draw.GL.queueTextureCleanup(capture.texture);
        } else await layer.refresh(0, false, true, null, false);
      }

      Draw.GL.flush();

      if (typeof document !== 'undefined' && document.selectedLayers && typeof globalThis.drawSelection === 'function') await globalThis.drawSelection(document.selectedLayers);
      else Draw.GL.clearOverlay();
      Draw.GL.drawOverlay();
    }
  }

  static present(sceneTex, w, h) {
    const ctx = Draw.glctx;
    const pipe = Shader._getPassthroughPipeline();
    if (!pipe) return;

    const blendEnabled = ctx.getParameter(ctx.BLEND);

    ctx.bindFramebuffer(ctx.FRAMEBUFFER, null);
    ctx.viewport(0, 0, w, h);
    ctx.disable(ctx.BLEND);
    ctx.clearColor(0, 0, 0, 0);
    ctx.clear(ctx.COLOR_BUFFER_BIT);

    ctx.useProgram(pipe.program);
    Shader._bindQuad(pipe.aPos);
    ctx.activeTexture(ctx.TEXTURE0);
    ctx.bindTexture(ctx.TEXTURE_2D, sceneTex);
    ctx.uniform1i(pipe.uTexture, 0);
    ctx.drawArrays(ctx.TRIANGLE_STRIP, 0, 4);
    ctx.disableVertexAttribArray(pipe.aPos);

    if (blendEnabled) ctx.enable(ctx.BLEND);
  }

  static GL = (() => {
    const defaultQuadUV = [0,0,1,0,1,1,0,0,1,1,0,1];
    const textureCleanupQueue = [];
    let depthWrites = [], blendModes = [], uvs = [], texFlags = [], texRefs = [], triSizes = [], positions = [], colors = [];
    let aUV, uTex, uUseTex, prog, buf, uvBuf, colorBuf, aPos, uRes, aColor, uNear, uFar, width = 0, height = 0;
  
    // reusable upload buffers
    const scratch = { pos: new Float32Array(0), uv: new Float32Array(0), color: new Float32Array(0) };
    const fillScratch = (key, src) => {
      let arr = scratch[key];
      if (arr.length < src.length) arr = scratch[key] = new Float32Array(src.length * 2);
      arr.set(src);
      return arr.length === src.length ? arr : arr.subarray(0, src.length);
    };
    
    const vs = `
  attribute vec3 aPos;
  attribute vec2 aUV;
  attribute vec4 aColor;
  varying vec2 vUV;
  varying vec4 vColor;
  uniform vec2 uRes;
  uniform float uNear, uFar;
  
  void main(){
    vec2 ndc = vec2(aPos.x/uRes.x*2.0 - 1.0,
                    aPos.y/uRes.y*2.0 - 1.0);
    float zNDC = 1.0 - ((aPos.z - uNear) / (uFar - uNear)) * 2.0;
    
    vUV = aUV;
    vColor = aColor;
    gl_Position = vec4(ndc, zNDC, 1.0);
  }`;
    const fs = `
  precision mediump float;
  uniform sampler2D uTex;
  uniform bool uUseTex;
  varying vec2 vUV;
  varying vec4 vColor;
  void main(){
    if(uUseTex){
      gl_FragColor = texture2D(uTex, vUV) * vColor;
    }else{
      gl_FragColor = vColor;
    }
  }`;
  
  
    const compile = (type, src) => { const s = Draw.glctx.createShader(type); Draw.glctx.shaderSource(s, src); Draw.glctx.compileShader(s); return s; };
    const link = (vs, fs) => { const p = Draw.glctx.createProgram(); Draw.glctx.attachShader(p, vs); Draw.glctx.attachShader(p, fs); Draw.glctx.linkProgram(p); return p; };
  
    return {
      init() {
        const v = compile(Draw.glctx.VERTEX_SHADER, vs);
        const f = compile(Draw.glctx.FRAGMENT_SHADER, fs);
        prog = link(v, f);
        aUV = Draw.glctx.getAttribLocation(prog, 'aUV');
        aColor = Draw.glctx.getAttribLocation(prog, 'aColor');
        uTex = Draw.glctx.getUniformLocation(prog, 'uTex');
        uUseTex = Draw.glctx.getUniformLocation(prog, 'uUseTex');
        aPos = Draw.glctx.getAttribLocation(prog, 'aPos');
        uRes = Draw.glctx.getUniformLocation(prog, 'uRes');
        uNear = Draw.glctx.getUniformLocation(prog, 'uNear');
        uFar = Draw.glctx.getUniformLocation(prog, 'uFar');
        buf = Draw.glctx.createBuffer();
        uvBuf = Draw.glctx.createBuffer();
        colorBuf = Draw.glctx.createBuffer();
        Draw.glctx.enable(Draw.glctx.BLEND);
        Draw.glctx.blendFuncSeparate(
          Draw.glctx.SRC_ALPHA,
          Draw.glctx.ONE_MINUS_SRC_ALPHA,
          Draw.glctx.ONE,
          Draw.glctx.ONE_MINUS_SRC_ALPHA
        );
        Draw.glctx.enable(Draw.glctx.DEPTH_TEST);
        // dont touch
        Draw.glctx.depthFunc(Draw.glctx.LEQUAL);
        Draw.glctx.clearDepth(1.0);
      },
  
      begin(w, h, clear = true, vpW = w, vpH = h) {
        if (!prog) this.init();
        if (Draw.gl.width !== w) Draw.gl.width = w;
        if (Draw.gl.height !== h) Draw.gl.height = h;
  
        width = w; height = h;
        positions.length = 0;
        colors.length = 0;
        uvs.length = 0;
        texFlags.length = 0;
        texRefs.length = 0;
        depthWrites.length = 0;
        blendModes.length = 0;
        triSizes.length = 0;
  
        Draw.glctx.viewport(0, 0, vpW, vpH);
        if (clear) Draw.glctx.clear(Draw.glctx.COLOR_BUFFER_BIT | Draw.glctx.DEPTH_BUFFER_BIT);
        Draw.glctx.useProgram(prog);
        Draw.glctx.enable(Draw.glctx.BLEND);
        Draw.glctx.blendFuncSeparate(
          Draw.glctx.SRC_ALPHA,
          Draw.glctx.ONE_MINUS_SRC_ALPHA,
          Draw.glctx.ONE,
          Draw.glctx.ONE_MINUS_SRC_ALPHA
        );
        Draw.glctx.uniform2f(uRes, w, h);
        Draw.glctx.uniform1f(uNear, -10000.0);
        Draw.glctx.uniform1f(uFar, 10000.0);
  
      },
  
      pushQuad(p0, p1, p2, p3, color, tex = null, depthWrite = true, customUV = null, blendMode = 'normal') {
        positions.push(
          p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z,
          p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z
        );
  
        const quadUV = Array.isArray(customUV) && customUV.length === 12 ? customUV : defaultQuadUV;
        uvs.push(quadUV[0], quadUV[1], quadUV[2], quadUV[3], quadUV[4], quadUV[5],
          quadUV[6], quadUV[7], quadUV[8], quadUV[9], quadUV[10], quadUV[11]);
  
        const tf = tex ? 1 : 0;
        if (color.length === 16) {
          const idx = [0, 4, 8, 0, 8, 12];
          for (let i = 0; i < 6; i++) {
            const k = idx[i];
            colors.push(color[k], color[k + 1], color[k + 2], color[k + 3]);
            texFlags.push(tf);
            texRefs.push(tex);
          }
        } else {
          const c0 = color[0], c1 = color[1], c2 = color[2], c3 = color[3];
          for (let i = 0; i < 6; i++) {
            colors.push(c0, c1, c2, c3);
            texFlags.push(tf);
            texRefs.push(tex);
          }
        }
  
        depthWrites.push(depthWrite ? 1 : 0);
        blendModes.push(blendMode || 'normal');
        triSizes.push(6);
      },
      pushTriangle(p0, p1, p2, color, tex = null, depthWrite = true, uv = null, blendMode = 'normal') {
        positions.push(
          p0.x, p0.y, p0.z,
          p1.x, p1.y, p1.z,
          p2.x, p2.y, p2.z,
        );
  
        if (uv) {
          uvs.push(uv[0], uv[1], uv[2], uv[3], uv[4], uv[5]);
        } else {
          uvs.push(0, 0, 1, 0, 0.5, 1);
        }
  
        const c0 = color[0], c1 = color[1], c2 = color[2], c3 = color[3];
        for (let i = 0; i < 3; i++) {
          colors.push(c0, c1, c2, c3);
          texFlags.push(tex ? 1 : 0);
          texRefs.push(tex);
        }
  
        depthWrites.push(depthWrite ? 1 : 0);
        blendModes.push(blendMode || 'normal');
        triSizes.push(3);
      },
      setOverlayImage(img) {
        if (!img) { Draw.overlayTex = null; return; }
        let newTex = Draw.glctx.createTexture();
        Draw.overlayTex = newTex;
        Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, newTex);
        Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_MIN_FILTER, Draw.glctx.LINEAR);
        Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_MAG_FILTER, Draw.glctx.LINEAR);
        Draw.glctx.texImage2D(Draw.glctx.TEXTURE_2D, 0, Draw.glctx.RGBA, Draw.glctx.RGBA, Draw.glctx.UNSIGNED_BYTE, img);
        Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, null);
      },
  
      captureBackdropFromFBO(p0, p1, p2, p3, srcTex, srcW, srcH) {
        const xs = [p0.x, p1.x, p2.x, p3.x];
        const ys = [p0.y, p1.y, p2.y, p3.y];
        const minX = Math.floor(Math.min(...xs));
        const minY = Math.floor(Math.min(...ys));
        const maxX = Math.ceil(Math.max(...xs));
        const maxY = Math.ceil(Math.max(...ys));
        const qw = Math.max(1, maxX - minX);
        const qh = Math.max(1, maxY - minY);
  
        //       console.log({
        //   p0,
        //   p1,
        //   p2,
        //   p3,
        //   srcW,
        //   srcH
        // });
  
        return {
          texture: srcTex,
          x: minX, y: minY,
          w: qw, h: qh,
          minX, minY,
          fullW: srcW, fullH: srcH,
          isFullScene: true,
          getUV(px, py) {
            return [px / srcW, py / srcH];
          },
          // pushQuad order: p0(bl), p1(br), p2(tr), p3(tl)
          quadUV: [
            minX / srcW, minY / srcH,
            maxX / srcW, minY / srcH,
            maxX / srcW, maxY / srcH,
            minX / srcW, minY / srcH,
            maxX / srcW, maxY / srcH,
            minX / srcW, maxY / srcH,
          ]
        };
      },
  
      drawOverlay() {
        if (!Draw.overlayTex) return;
  
        Draw.glctx.depthFunc(Draw.glctx.ALWAYS);
        Draw.glctx.depthMask(false);
  
        const p0 = { x: 0, y: 0, z: 0 };
        const p1 = { x: width, y: 0, z: 0 };
        const p2 = { x: width, y: height, z: 0 };
        const p3 = { x: 0, y: height, z: 0 };
  
        // flipped uv
        const quadUV = [0,1,1,1,1,0,0,1,1,0,0,0];
  
        const quadPos = [
          p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z,
          p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z
        ];
  
        // buffer
        const posData = new Float32Array(quadPos);
        const uvData = new Float32Array(quadUV);
  
        Draw.glctx.bindBuffer(Draw.glctx.ARRAY_BUFFER, buf);
        Draw.glctx.bufferData(Draw.glctx.ARRAY_BUFFER, posData, Draw.glctx.DYNAMIC_DRAW);
        Draw.glctx.enableVertexAttribArray(aPos);
        Draw.glctx.vertexAttribPointer(aPos, 3, Draw.glctx.FLOAT, false, 0, 0);
  
        Draw.glctx.bindBuffer(Draw.glctx.ARRAY_BUFFER, uvBuf);
        Draw.glctx.bufferData(Draw.glctx.ARRAY_BUFFER, uvData, Draw.glctx.DYNAMIC_DRAW);
        Draw.glctx.enableVertexAttribArray(aUV);
        Draw.glctx.vertexAttribPointer(aUV, 2, Draw.glctx.FLOAT, false, 0, 0);
  
        Draw.glctx.disableVertexAttribArray(aColor);
        Draw.glctx.vertexAttrib4f(aColor, 1.0, 1.0, 1.0, 1.0);
  
        Draw.glctx.activeTexture(Draw.glctx.TEXTURE0);
        Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, Draw.overlayTex);
        Draw.glctx.uniform1i(uTex, 0);
        Draw.glctx.uniform1i(uUseTex, 1);
  
        Draw.glctx.drawArrays(Draw.glctx.TRIANGLES, 0, 6);
  
        Draw.glctx.depthFunc(Draw.glctx.LEQUAL);
        Draw.glctx.depthMask(true);
      },
  
      clearOverlay() {
        if (Draw.overlayTex) {
          Draw.glctx.deleteTexture(Draw.overlayTex);
          Draw.overlayTex = null;
        }
      },
  
      partialFlush() {
        this.flush();
      },
  
      // bg samplign
      captureBackdrop(p0, p1, p2, p3) {
        const xs = [p0.x, p1.x, p2.x, p3.x];
        const ys = [p0.y, p1.y, p2.y, p3.y];
  
        const minX = Math.max(0, Math.floor(Math.min(...xs)));
        const minY = Math.max(0, Math.floor(Math.min(...ys)));
        const maxX = Math.min(srcW, Math.ceil(Math.max(...xs)));
        const maxY = Math.min(srcH, Math.ceil(Math.max(...ys)));
        const qw = maxX - minX;
        const qh = maxY - minY;
  
        if (qw <= 0 || qh <= 0) return null;
  
        // clamp
        const cx = Math.max(0, minX);
        const cy = Math.max(0, minY);
        const cx2 = Math.min(width, maxX);
        const cy2 = Math.min(height, maxY);
        const cw = cx2 - cx;
        const ch = cy2 - cy;
        if (cw <= 0 || ch <= 0) return null;
  
        const tex = Draw.glctx.createTexture();
        Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, tex);
        Draw.glctx.texImage2D(Draw.glctx.TEXTURE_2D, 0, Draw.glctx.RGBA, cw, ch, 0,
          Draw.glctx.RGBA, Draw.glctx.UNSIGNED_BYTE, null);
        Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_MIN_FILTER, Draw.glctx.LINEAR);
        Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_MAG_FILTER, Draw.glctx.LINEAR);
        Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_WRAP_S, Draw.glctx.CLAMP_TO_EDGE);
        Draw.glctx.texParameteri(Draw.glctx.TEXTURE_2D, Draw.glctx.TEXTURE_WRAP_T, Draw.glctx.CLAMP_TO_EDGE);
  
        Draw.glctx.copyTexSubImage2D(
          Draw.glctx.TEXTURE_2D, 0,
          0, 0,
          cx, cy,
          cw, ch
        );
  
        Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, null);
  
        return {
          texture: tex,
          x: cx, y: cy, w: cw, h: ch,
          quadW: qw, quadH: qh,
          // for uv stuff
          minX: cx, minY: cy
        };
      },
      backdropUV(px, py, capture) {
        return [
          (px - capture.minX) / capture.w,
          (py - capture.minY) / capture.h
        ];
      },
  
      queueTextureCleanup(tex) {
        if (tex instanceof WebGLTexture) textureCleanupQueue.push(tex);
      },
  
      flush() {
        if (!positions.length) return;
  
        const posData = fillScratch('pos', positions);
        const uvData = fillScratch('uv', uvs);
        const colorData = fillScratch('color', colors);
  
        Draw.glctx.bindBuffer(Draw.glctx.ARRAY_BUFFER, buf);
        Draw.glctx.bufferData(Draw.glctx.ARRAY_BUFFER, posData, Draw.glctx.DYNAMIC_DRAW);
        Draw.glctx.enableVertexAttribArray(aPos);
        Draw.glctx.vertexAttribPointer(aPos, 3, Draw.glctx.FLOAT, false, 0, 0);
  
        Draw.glctx.bindBuffer(Draw.glctx.ARRAY_BUFFER, uvBuf);
        Draw.glctx.bufferData(Draw.glctx.ARRAY_BUFFER, uvData, Draw.glctx.DYNAMIC_DRAW);
        Draw.glctx.enableVertexAttribArray(aUV);
        Draw.glctx.vertexAttribPointer(aUV, 2, Draw.glctx.FLOAT, false, 0, 0);
  
        Draw.glctx.bindBuffer(Draw.glctx.ARRAY_BUFFER, colorBuf);
        Draw.glctx.bufferData(Draw.glctx.ARRAY_BUFFER, colorData, Draw.glctx.DYNAMIC_DRAW);
        Draw.glctx.enableVertexAttribArray(aColor);
        Draw.glctx.vertexAttribPointer(aColor, 4, Draw.glctx.FLOAT, false, 0, 0);
  
        const vertexCount = positions.length / 3;
  
        let v = 0;
        let batchIndex = 0;
        let activeBlend = 'normal';
  
        while (v < vertexCount) {
          const tex = texRefs[v];
          const dw = depthWrites[batchIndex];
          const bm = blendModes[batchIndex] || 'normal';
  
          let batchVertexCount = 0;
          let lookaheadIndex = batchIndex;
          let lookaheadV = v;
  
          while (lookaheadV < vertexCount &&
            texRefs[lookaheadV] === tex &&
            depthWrites[lookaheadIndex] === dw &&
            (blendModes[lookaheadIndex] || 'normal') === bm) {
            const size = triSizes[lookaheadIndex] ?? 6;
            batchVertexCount += size;
            lookaheadV += size;
            lookaheadIndex++;
          }
  
          if (!dw) {
            Draw.glctx.disable(Draw.glctx.DEPTH_TEST);
            Draw.glctx.depthMask(false);
          } else {
            Draw.glctx.enable(Draw.glctx.DEPTH_TEST);
            Draw.glctx.depthMask(true);
          }

          if (bm !== activeBlend) {
            if (bm === 'screen') {
              Draw.glctx.blendFuncSeparate(
                Draw.glctx.ONE_MINUS_DST_COLOR,
                Draw.glctx.ONE,
                Draw.glctx.ZERO,
                Draw.glctx.ONE
              );
            } else if (bm === 'add') {
              Draw.glctx.blendFuncSeparate(
                Draw.glctx.SRC_ALPHA,
                Draw.glctx.ONE,
                Draw.glctx.ONE,
                Draw.glctx.ONE_MINUS_SRC_ALPHA
              );
            } else {
              Draw.glctx.blendFuncSeparate(
                Draw.glctx.SRC_ALPHA,
                Draw.glctx.ONE_MINUS_SRC_ALPHA,
                Draw.glctx.ONE,
                Draw.glctx.ONE_MINUS_SRC_ALPHA
              );
            }
            activeBlend = bm;
          }
  
          if (tex instanceof WebGLTexture) {
            Draw.glctx.activeTexture(Draw.glctx.TEXTURE0);
            Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, tex);
            Draw.glctx.uniform1i(uTex, 0);
            Draw.glctx.uniform1i(uUseTex, 1);
          } else {
            // clear stale sampler
            Draw.glctx.activeTexture(Draw.glctx.TEXTURE0);
            Draw.glctx.bindTexture(Draw.glctx.TEXTURE_2D, null);
            Draw.glctx.uniform1i(uUseTex, 0);
          }
  
          Draw.glctx.drawArrays(Draw.glctx.TRIANGLES, v, batchVertexCount);
  
          v += batchVertexCount;
          batchIndex = lookaheadIndex;
        }
  
        if (activeBlend !== 'normal') {
          Draw.glctx.blendFuncSeparate(
            Draw.glctx.SRC_ALPHA,
            Draw.glctx.ONE_MINUS_SRC_ALPHA,
            Draw.glctx.ONE,
            Draw.glctx.ONE_MINUS_SRC_ALPHA
          );
        }
        Draw.glctx.enable(Draw.glctx.DEPTH_TEST);
        Draw.glctx.depthMask(true);
        positions.length = uvs.length = colors.length =
          texFlags.length = texRefs.length =
          depthWrites.length = blendModes.length = triSizes.length = 0;
  
        while (textureCleanupQueue.length) {
          const tex = textureCleanupQueue.pop();
          // recycling, good for enviroment
          if (tex instanceof WebGLTexture && !Shader.recycleTexture(tex)) Draw.glctx.deleteTexture(tex);
        }
      },

      reset() {
        prog = null;
        buf = null;
        uvBuf = null;
        colorBuf = null;
        width = 0;
        height = 0;
        positions.length = uvs.length = colors.length =
          texFlags.length = texRefs.length =
          depthWrites.length = blendModes.length = triSizes.length = 0;
        textureCleanupQueue.length = 0;
      },

    };
  })();

  static backdrop = (() => {
    let prog = null, quad = null, aPos, uBack, uLayer, uHasLayer, uBaseColor, uBackBounds;
    const caches = new Map();
    const ownedTexs = new Set();
    const MAX_CACHE = 8;

    const vs = `
      attribute vec2 aPos;
      varying vec2 vUV;
      void main() {
        vUV = aPos * 0.5 + 0.5;
        gl_Position = vec4(aPos, 0.0, 1.0);
      }`;

    const fs = `
     precision mediump float;
  uniform sampler2D uBack;
  uniform sampler2D uLayer;
  uniform bool uHasLayer;
  uniform vec4 uBaseColor;
  uniform vec4 uBackBounds;
  varying vec2 vUV;
  void main() {
    vec2 backUV = clamp(vec2(
    uBackBounds.x + vUV.x * uBackBounds.z,
    uBackBounds.y + vUV.y * uBackBounds.w
  ), 0.0, 1.0);
    vec4 back = texture2D(uBack, backUV);
    
    vec4 basePre = vec4(uBaseColor.rgb * uBaseColor.a, uBaseColor.a);
    vec4 base = basePre + back * (1.0 - uBaseColor.a);
    
    if (uHasLayer) {
      vec4 lay = texture2D(uLayer, vUV);
      vec4 layPre = vec4(lay.rgb * lay.a, lay.a);
      gl_FragColor = layPre + base * (1.0 - lay.a);
    } else {
      gl_FragColor = base;
    }
  }`;

    return {
      init() {
        const ctx = Draw.glctx;
        const compile = (type, src) => {
          const s = ctx.createShader(type);
          ctx.shaderSource(s, src);
          ctx.compileShader(s);
          return s;
        };
        const p = ctx.createProgram();
        ctx.attachShader(p, compile(ctx.VERTEX_SHADER, vs));
        ctx.attachShader(p, compile(ctx.FRAGMENT_SHADER, fs));
        ctx.linkProgram(p);
        prog = p;
        aPos = ctx.getAttribLocation(prog, 'aPos');
        uBack = ctx.getUniformLocation(prog, 'uBack');
        uLayer = ctx.getUniformLocation(prog, 'uLayer');
        uHasLayer = ctx.getUniformLocation(prog, 'uHasLayer');
        uBaseColor = ctx.getUniformLocation(prog, 'uBaseColor');
        uBackBounds = ctx.getUniformLocation(prog, 'uBackBounds');

        quad = ctx.createBuffer();
        ctx.bindBuffer(ctx.ARRAY_BUFFER, quad);
        ctx.bufferData(ctx.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
          ctx.STATIC_DRAW);
      },

      // owned by BackdropMerge; overwritten next call
      merge(backdropCapture, layerTex, baseColor, w, h) {
        const ctx = Draw.glctx;
        if (!prog) this.init();

        const scale = (Number.isFinite(Draw.renderScale) && Draw.renderScale > 0)
          ? Draw.renderScale : 1;
        const aa = Draw.aaScale();
        w = Math.max(1, Math.round(w * scale * aa));
        h = Math.max(1, Math.round(h * scale * aa));

        const prevFbo = ctx.getParameter(ctx.FRAMEBUFFER_BINDING);
        const prevProg = ctx.getParameter(ctx.CURRENT_PROGRAM);
        const prevVp = ctx.getParameter(ctx.VIEWPORT);
        const prevBuf = ctx.getParameter(ctx.ARRAY_BUFFER_BINDING);
        const prevBlend = ctx.isEnabled(ctx.BLEND);
        const prevDepth = ctx.isEnabled(ctx.DEPTH_TEST);

        const key = `${w}x${h}`;
        let entry = caches.get(key);
        if (!entry) {
          if (caches.size >= MAX_CACHE) {
            const oldestKey = caches.keys().next().value;
            const old = caches.get(oldestKey);
            caches.delete(oldestKey);
            ownedTexs.delete(old.tex);
            ctx.deleteFramebuffer(old.fbo);
            ctx.deleteTexture(old.tex);
          }
          const tex = ctx.createTexture();
          ctx.bindTexture(ctx.TEXTURE_2D, tex);
          ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, w, h, 0,
            ctx.RGBA, ctx.UNSIGNED_BYTE, null);
          ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
          ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
          ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
          ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
          const fbo = ctx.createFramebuffer();
          ctx.bindFramebuffer(ctx.FRAMEBUFFER, fbo);
          ctx.framebufferTexture2D(ctx.FRAMEBUFFER, ctx.COLOR_ATTACHMENT0,
            ctx.TEXTURE_2D, tex, 0);
          entry = { w, h, tex, fbo };
          caches.set(key, entry);
          ownedTexs.add(tex);
        }
        const outTex = entry.tex;
        const fbo = entry.fbo;

        ctx.bindFramebuffer(ctx.FRAMEBUFFER, fbo);
        ctx.viewport(0, 0, w, h);
        ctx.disable(ctx.BLEND);
        ctx.disable(ctx.DEPTH_TEST);
        ctx.clearColor(0, 0, 0, 0);
        ctx.clear(ctx.COLOR_BUFFER_BIT);

        ctx.useProgram(prog);
        ctx.bindBuffer(ctx.ARRAY_BUFFER, quad);
        ctx.enableVertexAttribArray(aPos);
        ctx.vertexAttribPointer(aPos, 2, ctx.FLOAT, false, 0, 0);

        ctx.activeTexture(ctx.TEXTURE0);
        ctx.bindTexture(ctx.TEXTURE_2D, backdropCapture.texture || backdropCapture);
        ctx.uniform1i(uBack, 0);

        ctx.activeTexture(ctx.TEXTURE1);
        ctx.bindTexture(ctx.TEXTURE_2D, layerTex instanceof WebGLTexture ? layerTex : null);
        ctx.uniform1i(uLayer, 1);
        ctx.uniform1i(uHasLayer, layerTex instanceof WebGLTexture ? 1 : 0);

        let bx = 0, by = 0, bw = 1, bh = 1;
        if (backdropCapture && backdropCapture.isFullScene) {
          bx = backdropCapture.x / backdropCapture.fullW;
          by = backdropCapture.y / backdropCapture.fullH;
          bw = backdropCapture.w / backdropCapture.fullW;
          bh = backdropCapture.h / backdropCapture.fullH;
        }
        ctx.uniform4f(uBackBounds, bx, by, bw, bh);
        ctx.uniform4f(uBaseColor,
          baseColor[0] ?? 0, baseColor[1] ?? 0,
          baseColor[2] ?? 0, baseColor[3] ?? 0);

        ctx.drawArrays(ctx.TRIANGLE_STRIP, 0, 4);
        ctx.disableVertexAttribArray(aPos);

        ctx.activeTexture(ctx.TEXTURE1);
        ctx.bindTexture(ctx.TEXTURE_2D, null);
        ctx.activeTexture(ctx.TEXTURE0);
        ctx.bindTexture(ctx.TEXTURE_2D, null);

        ctx.bindFramebuffer(ctx.FRAMEBUFFER, prevFbo);
        ctx.useProgram(prevProg);
        ctx.bindBuffer(ctx.ARRAY_BUFFER, prevBuf);
        ctx.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
        if (prevBlend) ctx.enable(ctx.BLEND); else ctx.disable(ctx.BLEND);
        if (prevDepth) ctx.enable(ctx.DEPTH_TEST); else ctx.disable(ctx.DEPTH_TEST);
        return outTex;
      },

      owns(tex) { return ownedTexs.has(tex); },

      reset() {
        prog = null;
        quad = null;
        caches.clear();
        ownedTexs.clear();
      }
    };
  })();

  static _initialized = false;
  static _cleanupFns = [];
  static _ownedCanvas = null;
  static root = null;
  static superroot = null;

  static _applyUrlOptions() {
    if (typeof location === 'undefined') return;
    const _q = new URLSearchParams(location.search);
    const blur = parseFloat(_q.get('blur'));
    const buf = parseFloat(_q.get('buffer'));

    if (Number.isFinite(blur) && blur > 0) Draw.blurScale = blur;
    if (Number.isFinite(buf)) Draw._buffer = buf;
    Draw.renderScale = (Draw._buffer > 0 && Draw._buffer < 1) ? Draw._buffer : 1;

    if (typeof document !== 'undefined' && /[?&]perf\b/.test(location.search) && !Draw._mirrorEl) {
      const el = document.createElement('pre');
      el.id = '__v5_perf';
      el.style.cssText = 'position:fixed;left:0;bottom:0;z-index:99999;margin:0;padding:4px 6px;font:11px monospace;color:#0f0;background:rgba(0,0,0,.5);pointer-events:none';
      document.documentElement.appendChild(el);
      Draw._mirrorEl = el;
    }

    const q = _q.get('quality');
    if (q === 'off') Draw._qualityEnabled = false;
    else if (q) {
      const idx = Draw.tiers.findIndex(t => t.name === q);
      if (idx >= 0) { Draw._forced = idx; Draw._tier = idx; }
    }
  }
}
// end of awful evil webgl stuff

function _resolveElement(target) {
  if (!target) return null;
  if (typeof target === 'string') {
    return typeof document !== 'undefined' ? document.querySelector(target) : null;
  }
  return target;
}

export async function resize(width, height) {
  if (!Draw.gl || !Draw.glctx) return;
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (Draw.gl.width === w && Draw.gl.height === h) return;
  Draw.gl.width = w;
  Draw.gl.height = h;
  if (Draw.ui) {
    Draw.ui.width = w;
    Draw.ui.height = h;
  }
  Draw.dirty = true;
  await Draw.request('resize');
}

export function destroy() {
  Draw._clearWake();
  for (let i = Draw._cleanupFns.length - 1; i >= 0; i--) {
    try { Draw._cleanupFns[i](); } catch {}
  }
  Draw._cleanupFns = [];

  const ctx = Draw.glctx;
  if (ctx) {
    try {
      if (Draw.fbo) ctx.deleteFramebuffer(Draw.fbo);
      if (Draw.texScene) ctx.deleteTexture(Draw.texScene);
      if (Draw.texPing) ctx.deleteTexture(Draw.texPing);
      if (Draw.depthRb) ctx.deleteRenderbuffer(Draw.depthRb);
      if (Draw.overlayTex) ctx.deleteTexture(Draw.overlayTex);
      for (const entry of Draw._groupFbos) {
        if (!entry) continue;
        if (entry.fbo) ctx.deleteFramebuffer(entry.fbo);
        if (entry.tex) ctx.deleteTexture(entry.tex);
        if (entry.depthRb) ctx.deleteRenderbuffer(entry.depthRb);
      }
      if (Draw._groupBlitPipe?.program) ctx.deleteProgram(Draw._groupBlitPipe.program);
    } catch {}
  }

  Draw.GL.reset();
  Draw.backdrop.reset();
  GL3D.resetGL();
  Material3D.resetGL();
  Shader.resetGL();

  Draw._groupFbos = [];
  Draw._groupBlitPipe = null;
  Draw.fbo = null;
  Draw.texScene = null;
  Draw.texPing = null;
  Draw.depthRb = null;
  Draw.overlayTex = null;
  Draw.texSceneW = 0;
  Draw.texSceneH = 0;
  Draw.gl = null;
  Draw.glctx = null;
  Draw.ui = null;
  Draw.uictx = null;

  if (Draw._ownedCanvas && Draw._ownedCanvas.parentNode) {
    Draw._ownedCanvas.parentNode.removeChild(Draw._ownedCanvas);
  }
  Draw._ownedCanvas = null;

  if (Draw._mirrorEl && Draw._mirrorEl.parentNode) {
    Draw._mirrorEl.parentNode.removeChild(Draw._mirrorEl);
  }
  Draw._mirrorEl = null;

  Motion.animations.clear();
  if (Motion.rafId) {
    cancelAnimationFrame(Motion.rafId);
    Motion.rafId = null;
    Motion.rafRunning = false;
  }
  Light.all.clear();
  Layer.all.clear();
  Layer.childrenMap.clear();
  Layer.idCounter = -1;

  Draw.root = null;
  Draw.superroot = null;
  Draw._initialized = false;
  Draw.dirty = true;
  Draw.ready = new Promise(r => { Draw._resolveReady = r; });
}

export async function init(options = {}) {
  const opts = (typeof options === 'string' || (typeof HTMLCanvasElement !== 'undefined' && options instanceof HTMLCanvasElement))
    ? { canvas: options }
    : (options || {});

  if (opts.globals !== false) {
    Object.assign(globalThis, {
      r5,
      Draw,
      init,
      resize,
      destroy,
      deg,
      Point,
      Point3D,
      Rect,
      Size,
      Transform3D,
      Transform2D,
      Color,
      Controller,
      Motion,
      Layer,
      Volume,
      Emitter,
      Label,
      Bridge,
      Model,
      Light,
      View,
      Material3D,
      GL3D,
      Track,
      trackObject,
      Shader,
      ShaderInstance,
      DataTexture,
      AssetStore,
      SearchResult,
      search,
      initWasm,
      Matrix,
      recalcPos,
      calcResizePos,
      computeMeshBounds,
    });
  }

  let canvas = _resolveElement(opts.canvas);
  const container = _resolveElement(opts.container);

  if (Draw._initialized) {
    if (!opts.force && (!canvas || canvas === Draw.gl)) {
      return {
        Draw,
        r5,
        canvas: Draw.gl,
        gl: Draw.glctx,
        root: Draw.root,
        superroot: Draw.superroot,
        resize,
        destroy,
      };
    }
    destroy();
  }

  if (opts.settings && typeof opts.settings === 'object') {
    Object.assign(r5.settings, opts.settings);
  }

  if (opts.urlOptions !== false) Draw._applyUrlOptions();

  await initWasm(opts.wasm);

  if (!canvas && container) {
    canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.userSelect = 'none';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);
    Draw._ownedCanvas = canvas;
  } else if (!canvas && typeof document !== 'undefined') {
    canvas = document.getElementById('gl');
  }

  if (!canvas) {
    throw new Error('[r5]: No canvas found. Pass { canvas }, { container }, or include <canvas id="gl"> in your HTML.');
  }

  const ctxAttrs = { stencil: true, ...(opts.contextAttributes || {}) };
  const glctx = canvas.getContext('webgl2', ctxAttrs)
    || canvas.getContext('experimental-webgl', ctxAttrs)
    || canvas.getContext('webgl', ctxAttrs);
  if (!glctx) throw new Error('[r5]: WebGL not supported');

  const hasExplicitSize = Number.isFinite(opts.width) && Number.isFinite(opts.height);
  const useContainerSize = !hasExplicitSize && opts.fit !== 'window' && (
    Boolean(container) || (canvas.clientWidth > 0 && canvas.clientHeight > 0)
  );

  const initialWidth = hasExplicitSize
    ? Math.max(1, Math.round(opts.width))
    : useContainerSize
      ? Math.max(1, Math.round((container || canvas).clientWidth || canvas.clientWidth || 1))
      : Math.max(1, Math.round((typeof visualViewport !== 'undefined' && visualViewport?.width) || window.innerWidth || 1));

  const initialHeight = hasExplicitSize
    ? Math.max(1, Math.round(opts.height))
    : useContainerSize
      ? Math.max(1, Math.round((container || canvas).clientHeight || canvas.clientHeight || 1))
      : Math.max(1, Math.round((typeof visualViewport !== 'undefined' && visualViewport?.height) || window.innerHeight || 1));

  Draw.gl = canvas;
  Draw.glctx = glctx;
  Shader.gl = glctx;
  Shader.glCanvas = canvas;
  canvas.width = initialWidth;
  canvas.height = initialHeight;

  const ui = typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(canvas.width, canvas.height)
    : Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
  const uictx = ui.getContext('2d', { willReadFrequently: true });
  if (uictx) uictx.imageSmoothingEnabled = false;
  glctx.imageSmoothingEnabled = false;
  Draw.ui = ui;
  Draw.uictx = uictx;

  if (typeof document !== 'undefined') document.selectedLayers = null;
  Object.assign(Draw, Draw.initFBO(glctx, canvas.width, canvas.height));

  const superroot = new Layer({ name: "Viewport", root: true, bounds: new Rect(new Point(0, 0), new Size(0, 0)), anchorPoint: new Point(0.5, 0.5) });
  const root = new Layer({ name: "Root", position: new Point(0, 0), bounds: new Rect(new Point(0, 0), new Size(0, 0)), parent: -1, anchorPoint: new Point(0.5, 0.5) });

  Draw.superroot = superroot;
  Draw.root = root;

  if (opts.globals !== false && typeof document !== 'undefined') {
    Object.defineProperty(document, "root", {
      value: root,
      writable: false,
      configurable: true,
    });
    Object.defineProperty(document, "superroot", {
      value: superroot,
      writable: false,
      configurable: true,
    });
  }

  if (typeof document !== 'undefined') {
    const onVisibility = () => {
      Draw._paused = document.hidden;
      if (Draw._paused) { Draw._clearWake(); Draw._drainAll(); }
      else {
        Draw.perf._fpsT = performance.now(); Draw.perf._acc = 0; Draw.perf._accN = 0;
        Draw.perf.avgMs = 0; Draw.perf.frameMs = 0;
        Draw.perf.intervalMs = 0; Draw.perf._prevEnd = 0;
        Draw._kick();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    Draw._cleanupFns.push(() => document.removeEventListener('visibilitychange', onVisibility));
  }

  if (typeof window !== 'undefined') {
    const qualityInterval = setInterval(() => Draw._tickQuality(), 600);
    Draw._cleanupFns.push(() => clearInterval(qualityInterval));
  }

  const autoResize = opts.autoResize !== undefined ? Boolean(opts.autoResize) : !hasExplicitSize;
  if (autoResize) {
    if (useContainerSize && typeof ResizeObserver !== 'undefined') {
      const target = container || canvas;
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width > 0 && height > 0) resize(width, height);
        }
      });
      ro.observe(target);
      Draw._cleanupFns.push(() => ro.disconnect());
    } else if (typeof window !== 'undefined') {
      const onResize = () => { resize(window.innerWidth, window.innerHeight); };
      window.addEventListener('resize', onResize);
      Draw._cleanupFns.push(() => window.removeEventListener('resize', onResize));
    }
  }

  Draw._initialized = true;
  Draw.request('init');
  Draw._resolveReady(Draw);

  return {
    Draw,
    r5,
    canvas,
    gl: glctx,
    root,
    superroot,
    resize,
    destroy,
  };
}

Object.assign(Draw, { init, resize, destroy });
Object.assign(r5, {
  init,
  resize,
  destroy,
  draw: Draw,
  perf: Draw.perf,
  quality: Draw.quality,
  matrix: Matrix,
});
if (typeof window !== 'undefined') {
  window.r5 = r5;
}

export function print(input, shouldReturn = 2) {
  try {
    const str = input?.toString?.() ?? String(input);

    if (shouldReturn === 2) {
      console.log(str);
      return;
    }
    if (!shouldReturn) console.log(str);
    return [{ type: 'log', text: str }];
  } catch (err) {
    console.error("[r5]: " + err);
    return [{ type: 'error', text: err.message }];
  }
}