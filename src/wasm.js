let wasmInstance = null;
let wasmInitPromise = null;

/* global __RENDERV5_WASM_B64__ */
const EMBEDDED_WASM_B64 = typeof __RENDERV5_WASM_B64__ !== 'undefined' ? __RENDERV5_WASM_B64__ : null;

function decodeBase64(b64) {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  return Uint8Array.from(Buffer.from(b64, 'base64'));
}

export async function initWasm(source) {
  if (wasmInstance) return wasmInstance;
  if (!wasmInitPromise) {
    wasmInitPromise = (async () => {
      const imports = {
        env: {
          abort(_msg, _file, line, column) {
            console.error(`[r5]: abort called at ${line}:${column}`);
          }
        }
      };

      let result;
      if (source instanceof WebAssembly.Module) {
        const instance = await WebAssembly.instantiate(source, imports);
        result = { instance };
      } else if (source instanceof ArrayBuffer || ArrayBuffer.isView(source)) {
        result = await WebAssembly.instantiate(source, imports);
      } else if (typeof source === 'string' || source instanceof URL) {
        const resp = await fetch(source);
        if (!resp.ok) throw new Error(`Failed to fetch WASM from ${source} (${resp.status})`);
        const bytes = await resp.arrayBuffer();
        result = await WebAssembly.instantiate(bytes, imports);
      } else if (EMBEDDED_WASM_B64) {
        const bytes = decodeBase64(EMBEDDED_WASM_B64);
        result = await WebAssembly.instantiate(bytes, imports);
      } else {
        const resp = await fetch('/init.wasm');
        if (!resp.ok) throw new Error(`Failed to fetch /init.wasm (${resp.status})`);
        const bytes = await resp.arrayBuffer();
        result = await WebAssembly.instantiate(bytes, imports);
      }

      wasmInstance = result.instance;
      return wasmInstance;
    })().catch((err) => {
      wasmInitPromise = null;
      throw err;
    });
  }
  return await wasmInitPromise;
}

function requireWasm() {
  if (!wasmInstance) throw new Error('WASM not ready');
  return wasmInstance.exports;
}

function getOut2() {
  const ex = requireWasm();
  return new Float64Array(ex.memory.buffer, ex.getOut2Ptr(), 2);
}

function getOut6() {
  const ex = requireWasm();
  return new Float64Array(ex.memory.buffer, ex.getOut6Ptr(), 6);
}

function getOut16() {
  const ex = requireWasm();
  return new Float64Array(ex.memory.buffer, ex.getOut16Ptr(), 16);
}

function writeInA16(m) {
  const ex = requireWasm();
  new Float64Array(ex.memory.buffer, ex.getInA16Ptr(), 16).set(m);
  return ex;
}

function writeInB16(m) {
  const ex = requireWasm();
  new Float64Array(ex.memory.buffer, ex.getInB16Ptr(), 16).set(m);
  return ex;
}

export const Matrix = {
  multMat4(a, b) {
    const ex = writeInA16(a);
    writeInB16(b);
    ex.multMat4();
    return Array.from(getOut16());
  },
  multMat3(m1, m2) {
    const ex = requireWasm();
    ex.multiplyMatrices2D(
      m1[0], m1[1], m1[2], m1[3], m1[4], m1[5],
      m2[0], m2[1], m2[2], m2[3], m2[4], m2[5]
    );
    return Array.from(getOut6());
  },
  invertMat3(m) {
    const ex = requireWasm();
    ex.invertMatrix2D(m[0], m[1], m[2], m[3], m[4], m[5]);
    return Array.from(getOut6());
  },
  transformPoint(m, x, y) {
    const ex = requireWasm();
    ex.transformPoint(m[0], m[1], m[2], m[3], m[4], m[5], x, y);
    const out = getOut6();
    return [out[0], out[1]];
  },
  multVec4(v, m) {
    const ex = writeInA16(m);
    ex.multVec4(v[0], v[1], v[2], v[3]);
    const out = getOut6();
    return [out[0], out[1], out[2], out[3]];
  },
  extractMat3(m) {
    const ex = writeInA16(m);
    ex.extractMat3();
    const o = getOut16();
    return [
      [o[0], o[1], o[2]],
      [o[3], o[4], o[5]],
      [o[6], o[7], o[8]],
    ];
  },
  rotFromMat(m) {
    const ex = requireWasm();
    ex.rotFromMat(
      m[0][0], m[0][1], m[0][2],
      m[1][0], m[1][1], m[1][2],
      m[2][0], m[2][1], m[2][2]
    );
    const out = getOut6();
    return [out[0], out[1], out[2]];
  },
  createMat({
    scale = [1, 1, 1],
    rotation = [0, 0, 0],
    translate = [0, 0, 0],
    shear = [0, 0],
    perspective = [0, 0, 0],
    fov = 0
  }) {
    const ex = requireWasm();
    ex.makeFullMatrix(
      scale[0], scale[1], scale[2],
      rotation[0], rotation[1], rotation[2],
      translate[0], translate[1], translate[2],
      shear[0], shear[1],
      perspective[0], perspective[1], perspective[2],
      fov
    );
    return Array.from(getOut16());
  },
  makeRot(axis, angle) {
    const ex = requireWasm();
    ex.makeRot(axis, angle);
    const o = getOut16();
    return [
      [o[0], o[1], o[2]],
      [o[3], o[4], o[5]],
      [o[6], o[7], o[8]],
    ];
  },
  applyRot(currentRotation, circleRotationDelta, axis = 2) {
    const currentMatrix4x4 = Matrix.createMat({ rotation: currentRotation });
    const rot3x3 = Matrix.makeRot(axis, -circleRotationDelta);
    const z4 = [
      rot3x3[0][0], rot3x3[1][0], rot3x3[2][0], 0,
      rot3x3[0][1], rot3x3[1][1], rot3x3[2][1], 0,
      rot3x3[0][2], rot3x3[1][2], rot3x3[2][2], 0,
      0, 0, 0, 1
    ];
    const newMatrix4x4 = Matrix.multMat4(currentMatrix4x4, z4);
    const newMatrix3x3 = Matrix.extractMat3(newMatrix4x4);
    const newEulerAngles = Matrix.rotFromMat(newMatrix3x3);
    return { matrix: newMatrix4x4, euler: newEulerAngles };
  },
  identity4() {
    requireWasm().identity4();
    return Array.from(getOut16());
  },
  makePos(x, y, z) {
    requireWasm().makePos(x, y, z);
    return Array.from(getOut16());
  },
  makeScale(x, y, z) {
    requireWasm().makeScale(x, y, z);
    return Array.from(getOut16());
  },
  ortho(l, r, b, t, n, f) {
    requireWasm().ortho(l, r, b, t, n, f);
    return Array.from(getOut16());
  },
  perspective(fovY, aspect, n, f) {
    requireWasm().perspective(fovY, aspect, n, f);
    return Array.from(getOut16());
  },
  lookAt(eye, target, up) {
    requireWasm().lookAt(
      eye[0], eye[1], eye[2],
      target[0], target[1], target[2],
      up[0], up[1], up[2]
    );
    return Array.from(getOut16());
  },
  from2D(m) {
    requireWasm().from2D(m[0], m[1], m[2], m[3], m[4], m[5]);
    return Array.from(getOut16());
  },
  project(mat, [x, y, z = 0]) {
    const ex = writeInA16(mat);
    ex.project(x, y, z);
    const out = getOut6();
    return { x: out[0], y: out[1], z: out[2] };
  },
};

export async function recalcPos(
  pos, bounds, scale, fromAnchor, toAnchor
) {
  await initWasm();
  wasmInstance.exports.recalcPos(
    pos[0], pos[1],
    bounds[0], bounds[1],
    scale[0], scale[1],
    fromAnchor[0], fromAnchor[1],
    toAnchor[0], toAnchor[1]
  );
  return Array.from(getOut2());
}

export function calcResizePos(boundsOld, boundsNew, thumb, anchor, mul, rot=[0,0,0]) {
  if (!wasmInstance) throw new Error('WASM not ready');
  wasmInstance.exports.calcResizePos(
    boundsOld[0], boundsOld[1],
    boundsNew[0], boundsNew[1],
    thumb[0], thumb[1],
    anchor[0], anchor[1],
    mul, rot[0], rot[1], rot[2]
  );
  const mem = new Float64Array(wasmInstance.exports.memory.buffer);
  const ptr = wasmInstance.exports.getOut2Ptr() / 8;
  return [ mem[ptr], mem[ptr+1] ];
}

export async function computeMeshBounds(vertices) {
  await initWasm();
  const len = vertices?.length | 0;
  if (len < 3) {
    return {
      minX: Infinity, minY: Infinity, minZ: Infinity,
      maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity,
    };
  }
  const ptr = wasmInstance.exports.getMeshVertsPtr(len);
  const view = new Float32Array(wasmInstance.exports.memory.buffer, ptr, len);
  view.set(vertices);
  wasmInstance.exports.computeMeshBounds(len);
  const [minX, minY, minZ, maxX, maxY, maxZ] = getOut6();
  return { minX, minY, minZ, maxX, maxY, maxZ };
}
