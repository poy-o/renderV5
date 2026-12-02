// assemblyscript
// --- internal buffers to hold return arrays ---
let _out2 = new StaticArray<f64>(2);
let _out6: Float64Array = new Float64Array(6);
let _out16: Float64Array = new Float64Array(16);
let _inA16 = new StaticArray<f64>(16);
let _inB16 = new StaticArray<f64>(16);

// Define a small epsilon for floating-point comparisons
const EPSILON: f64 = 1e-9; // Or 1e-10, depending on required precision

export function getOut2Ptr(): usize {
  return changetype<usize>(_out2);
}
export function getOut6Ptr(): usize {
  return changetype<usize>(_out6.buffer);
}

export function getOut16Ptr(): usize {
  return changetype<usize>(_out16.buffer);
}

export function getInA16Ptr(): usize {
  return changetype<usize>(_inA16);
}

export function getInB16Ptr(): usize {
  return changetype<usize>(_inB16);
}

// ---- utilities to fill buffers ----
function _set6(a:f64,b:f64,c:f64,d:f64,e:f64,fv:f64):void {
  _out6[0]=a; _out6[1]=b; _out6[2]=c;
  _out6[3]=d; _out6[4]=e; _out6[5]=fv;
}

function _set16(vals: StaticArray<f64>): void {
  for (let i=0;i<16;i++) {
    _out16[i] = unchecked(vals[i]);
  }
}
export function _set2(x: f64, y: f64): void {
  store<f64>(0, x);
  store<f64>(8, y);
}


// ---- original function ports ----
export function deg(d: f64): f64 {
  return d * Math.PI / 180.0;
}

export function transformPoint(
  a:f64,b:f64,c:f64,d:f64,e:f64,fv:f64,x:f64,y:f64
): void {
  _set6(a*x+c*y+e, b*x+d*y+fv, 0,0,0,0);
}

export function invertMatrix2D(
  a:f64,b:f64,c:f64,d:f64,e:f64,fv:f64
): void {
  let det = a*d - b*c;
  if (Math.abs(det) < EPSILON) { // Use EPSILON for determinant check
    _set6(1,0,0,1,0,0);
    return;
  }
  _set6(
    d/det,
    -b/det,
    -c/det,
    a/det,
    (c*fv - d*e)/det,
    (b*e - a*fv)/det
  );
}

export function multiplyMatrices2D(
  a0:f64,a1:f64,a2:f64,a3:f64,a4:f64,a5:f64,
  b0:f64,b1:f64,b2:f64,b3:f64,b4:f64,b5:f64
): void {
  _set6(
    a0*b0 + a2*b1,
    a1*b0 + a3*b1,
    a0*b2 + a2*b3,
    a1*b2 + a3*b3,
    a0*b4 + a2*b5 + a4,
    a1*b4 + a3*b5 + a5
  );
}

export function makeFullMatrix(
  sx:f64,sy:f64,sz:f64,
  rxDeg:f64,ryDeg:f64,rzDeg:f64,
  tx:f64,ty:f64,tz:f64,
  shx:f64,shy:f64,
  px:f64,py:f64,pz:f64,
  fov:f64
): void {
  let rx = deg(rxDeg), ry = deg(ryDeg), rz = deg(rzDeg);

  let cx = Math.cos(rx), sxr = Math.sin(rx);
  let cy = Math.cos(ry), syr = Math.sin(ry);
  let cz = Math.cos(rz), szr = Math.sin(rz);

  let R0 = cz*cy, R1 = cz*syr*sxr - szr*cx, R2 = cz*syr*cx + szr*sxr;
  let R3 = szr*cy, R4 = szr*syr*sxr + cz*cx, R5 = szr*syr*cx - cz*sxr;
  let R6 = -syr,   R7 = cy*sxr,             R8 = cy*cx;

  R0*=sx; R1*=sy; R2*=sz;
  R3*=sx; R4*=sy; R5*=sz;
  R6*=sx; R7*=sy; R8*=sz;

  R1 += shx;
  R3 += shy;

  let perspX:f64 = px ? -0.001/px : 0;
  let perspY:f64 = py ? -0.001/py : 0;
  let perspZ:f64;
  if (fov > 0) {
    let p = 180/fov - 1;
    perspZ = -0.001/p;
  } else if (pz) {
    perspZ = -0.001/pz;
  } else {
    perspZ = 0;
  }

  let out = new StaticArray<f64>(16);
  out[0]=R0; out[1]=R3; out[2]=R6; out[3]=perspX;
  out[4]=R1; out[5]=R4; out[6]=R7; out[7]=perspY;
  out[8]=R2; out[9]=R5; out[10]=R8; out[11]=perspZ;
  out[12]=tx; out[13]=ty; out[14]=tz; out[15]=1;

  _set16(out);
}

export function recalcPos(
  posX: f64, posY: f64,
  width: f64, height: f64,
  scaleX: f64, scaleY: f64,
  fromAnchorX: f64, fromAnchorY: f64,
  toAnchorX: f64, toAnchorY: f64
): void {
  let scaledW = width * scaleX;
  let scaledH = height * scaleY;
  let dx = (toAnchorX - fromAnchorX) * scaledW;
  let dy = (toAnchorY - fromAnchorY) * scaledH;
  _set2(posX + dx, posY + dy);
}


export function calcResizePos(
  oldW: f64, oldH: f64, newW: f64, newH: f64,
  thumbX: f64, thumbY: f64,
  anchorX: f64, anchorY: f64,
  multiplier_param: f64,
  rotX: f64 = 0, rotY: f64 = 0, rotZ: f64 = 0
): void {
  // Input validation (optional but highly recommended for robustness)
  // Ensure all inputs are finite numbers. If not, treat them as 0 to avoid NaNs.
  oldW = isFinite(oldW) ? oldW : 0;
  oldH = isFinite(oldH) ? oldH : 0;
  newW = isFinite(newW) ? newW : 0;
  newH = isFinite(newH) ? newH : 0;
  thumbX = isFinite(thumbX) ? thumbX : 0;
  thumbY = isFinite(thumbY) ? thumbY : 0;
  anchorX = isFinite(anchorX) ? anchorX : 0;
  anchorY = isFinite(anchorY) ? anchorY : 0;
  multiplier_param = isFinite(multiplier_param) ? multiplier_param : 0;
  rotX = isFinite(rotX) ? rotX : 0;
  rotY = isFinite(rotY) ? rotY : 0;
  rotZ = isFinite(rotZ) ? rotZ : 0;


  const diffX = newW - oldW;
  const diffY = newH - oldH;

  let deltaX: f64 = 0;
  let deltaY: f64 = 0;

  // Use EPSILON for floating-point comparisons
  const absThumbXAnchorDiff = Math.abs(thumbX - anchorX);
  if (Math.abs(thumbX - 0.5) < EPSILON || Math.abs(absThumbXAnchorDiff - 1.0) < EPSILON) {
    deltaX = 0;
  } else {
    if (Math.abs(thumbX - 0) < EPSILON) deltaX = -diffX * multiplier_param * (1 - anchorX);
    else if (Math.abs(thumbX - 1) < EPSILON) deltaX = diffX * multiplier_param * anchorX;
  }

  const absThumbYAnchorDiff = Math.abs(thumbY - anchorY);
  if (Math.abs(thumbY - 0.5) < EPSILON || Math.abs(absThumbYAnchorDiff - 1.0) < EPSILON) {
    deltaY = 0;
  } else {
    if (Math.abs(thumbY - 0) < EPSILON) deltaY = -diffY * multiplier_param * (1 - anchorY);
    else if (Math.abs(thumbY - 1) < EPSILON) deltaY = diffY * multiplier_param * anchorY;
  }

  // Use f64 consistently for rotations
  let rotXRad: f64 = rotX * Math.PI / 180.0;
  let rotYRad: f64 = rotY * Math.PI / 180.0;
  let rotZRad: f64 = rotZ * Math.PI / 180.0;

  // Check if any rotation is effectively non-zero
  if (Math.abs(rotXRad) > EPSILON || Math.abs(rotYRad) > EPSILON || Math.abs(rotZRad) > EPSILON) {
    let x = deltaX, y = deltaY, z: f64 = 0;

    if (Math.abs(rotXRad) > EPSILON) {
      let cosX = Math.cos(rotXRad);
      let sinX = Math.sin(rotXRad);
      let ny = y * cosX - z * sinX;
      let nz = y * sinX + z * cosX;
      y = ny; z = nz;
    }
    if (Math.abs(rotYRad) > EPSILON) {
      let cosY = Math.cos(rotYRad);
      let sinY = Math.sin(rotYRad);
      let nx = x * cosY + z * sinY;
      let nz = -x * sinY + z * cosY;
      x = nx; z = nz;
    }
    if (Math.abs(rotZRad) > EPSILON) {
      let cosZ = Math.cos(rotZRad);
      let sinZ = Math.sin(rotZRad);
      let nx = x * cosZ - y * sinZ;
      let ny = x * sinZ + y * cosZ;
      x = nx; y = ny;
    }

    deltaX = x;
    deltaY = y;
  }

  // Write results into StaticArray
  // Ensure deltaX and deltaY are finite before storing, though input validation should largely prevent this now.
  store<f64>(changetype<usize>(_out2), isFinite(deltaX) ? deltaX : 0, 0 << 3);   // offset 0
  store<f64>(changetype<usize>(_out2), isFinite(deltaY) ? deltaY : 0, 1 << 3);   // offset 8
}

let _meshVerts = new StaticArray<f32>(0);

export function getMeshVertsPtr(len: i32): usize {
  if (_meshVerts.length < len) _meshVerts = new StaticArray<f32>(len);
  return changetype<usize>(_meshVerts);
}

export function computeMeshBounds(len: i32): void {
  if (len < 3) {
    _set6(Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity);
    return;
  }
  let minX: f64 = Infinity, minY: f64 = Infinity, minZ: f64 = Infinity;
  let maxX: f64 = -Infinity, maxY: f64 = -Infinity, maxZ: f64 = -Infinity;
  for (let i = 0; i + 2 < len; i += 3) {
    let x = <f64>unchecked(_meshVerts[i]);
    let y = <f64>unchecked(_meshVerts[i + 1]);
    let z = <f64>unchecked(_meshVerts[i + 2]);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  _set6(minX, minY, minZ, maxX, maxY, maxZ);
}

export function multMat4(): void {
  for (let col = 0; col < 4; col++) {
    let colOff = col * 4;
    for (let row = 0; row < 4; row++) {
      let sum: f64 = 0;
      for (let k = 0; k < 4; k++) {
        sum += unchecked(_inA16[row + k * 4]) * unchecked(_inB16[k + colOff]);
      }
      _out16[row + colOff] = sum;
    }
  }
}

export function multVec4(vx: f64, vy: f64, vz: f64, vw: f64): void {
  _set6(
    vx * unchecked(_inA16[0]) + vy * unchecked(_inA16[4]) + vz * unchecked(_inA16[8]) + vw * unchecked(_inA16[12]),
    vx * unchecked(_inA16[1]) + vy * unchecked(_inA16[5]) + vz * unchecked(_inA16[9]) + vw * unchecked(_inA16[13]),
    vx * unchecked(_inA16[2]) + vy * unchecked(_inA16[6]) + vz * unchecked(_inA16[10]) + vw * unchecked(_inA16[14]),
    vx * unchecked(_inA16[3]) + vy * unchecked(_inA16[7]) + vz * unchecked(_inA16[11]) + vw * unchecked(_inA16[15]),
    0, 0
  );
}

export function extractMat3(): void {
  _out16[0] = unchecked(_inA16[0]); _out16[1] = unchecked(_inA16[4]); _out16[2] = unchecked(_inA16[8]);
  _out16[3] = unchecked(_inA16[1]); _out16[4] = unchecked(_inA16[5]); _out16[5] = unchecked(_inA16[9]);
  _out16[6] = unchecked(_inA16[2]); _out16[7] = unchecked(_inA16[6]); _out16[8] = unchecked(_inA16[10]);
}

export function rotFromMat(
  m00: f64, m01: f64, m02: f64,
  m10: f64, m11: f64, m12: f64,
  m20: f64, m21: f64, m22: f64
): void {
  let sy = -m20;
  let clamped = sy < -1.0 ? -1.0 : (sy > 1.0 ? 1.0 : sy);
  let ry = Math.asin(clamped);
  let cy = Math.cos(ry);
  let rx: f64;
  let rz: f64;
  if (Math.abs(cy) > 1e-6) {
    rx = Math.atan2(m21, m22);
    rz = Math.atan2(m10, m00);
  } else {
    rx = Math.atan2(-m12, m11);
    rz = 0.0;
  }
  let radToDeg = 180.0 / Math.PI;
  _set6(rx * radToDeg, ry * radToDeg, rz * radToDeg, 0, 0, 0);
}

export function makeRot(axis: i32, angle: f64): void {
  let r = deg(angle);
  let c = Math.cos(r);
  let s = Math.sin(r);
  if (axis == 0) {
    _out16[0] = 1; _out16[1] = 0;  _out16[2] = 0;
    _out16[3] = 0; _out16[4] = c;  _out16[5] = -s;
    _out16[6] = 0; _out16[7] = s;  _out16[8] = c;
  } else if (axis == 1) {
    _out16[0] = c;  _out16[1] = 0; _out16[2] = s;
    _out16[3] = 0;  _out16[4] = 1; _out16[5] = 0;
    _out16[6] = -s; _out16[7] = 0; _out16[8] = c;
  } else {
    _out16[0] = c; _out16[1] = -s; _out16[2] = 0;
    _out16[3] = s; _out16[4] = c;  _out16[5] = 0;
    _out16[6] = 0; _out16[7] = 0;  _out16[8] = 1;
  }
}

export function identity4(): void {
  _out16[0] = 1; _out16[1] = 0; _out16[2] = 0; _out16[3] = 0;
  _out16[4] = 0; _out16[5] = 1; _out16[6] = 0; _out16[7] = 0;
  _out16[8] = 0; _out16[9] = 0; _out16[10] = 1; _out16[11] = 0;
  _out16[12] = 0; _out16[13] = 0; _out16[14] = 0; _out16[15] = 1;
}

export function makePos(x: f64, y: f64, z: f64): void {
  _out16[0] = 1; _out16[1] = 0; _out16[2] = 0; _out16[3] = 0;
  _out16[4] = 0; _out16[5] = 1; _out16[6] = 0; _out16[7] = 0;
  _out16[8] = 0; _out16[9] = 0; _out16[10] = 1; _out16[11] = 0;
  _out16[12] = x; _out16[13] = y; _out16[14] = z; _out16[15] = 1;
}

export function makeScale(x: f64, y: f64, z: f64): void {
  _out16[0] = x; _out16[1] = 0; _out16[2] = 0; _out16[3] = 0;
  _out16[4] = 0; _out16[5] = y; _out16[6] = 0; _out16[7] = 0;
  _out16[8] = 0; _out16[9] = 0; _out16[10] = z; _out16[11] = 0;
  _out16[12] = 0; _out16[13] = 0; _out16[14] = 0; _out16[15] = 1;
}

export function ortho(l: f64, r: f64, b: f64, t: f64, n: f64, f: f64): void {
  let rl = r - l;
  let tb = t - b;
  let fn = f - n;
  _out16[0] = 2.0 / rl; _out16[1] = 0; _out16[2] = 0; _out16[3] = 0;
  _out16[4] = 0; _out16[5] = 2.0 / tb; _out16[6] = 0; _out16[7] = 0;
  _out16[8] = 0; _out16[9] = 0; _out16[10] = -2.0 / fn; _out16[11] = 0;
  _out16[12] = -(r + l) / rl; _out16[13] = -(t + b) / tb; _out16[14] = -(f + n) / fn; _out16[15] = 1;
}

export function perspective(fovY: f64, aspect: f64, n: f64, f: f64): void {
  let f_ = 1.0 / Math.tan(deg(fovY) / 2.0);
  let nf = 1.0 / (n - f);
  _out16[0] = f_ / aspect; _out16[1] = 0; _out16[2] = 0; _out16[3] = 0;
  _out16[4] = 0; _out16[5] = f_; _out16[6] = 0; _out16[7] = 0;
  _out16[8] = 0; _out16[9] = 0; _out16[10] = (f + n) * nf; _out16[11] = -1;
  _out16[12] = 0; _out16[13] = 0; _out16[14] = 2.0 * f * n * nf; _out16[15] = 0;
}

export function lookAt(
  ex: f64, ey: f64, ez: f64,
  tx: f64, ty: f64, tz: f64,
  ux: f64, uy: f64, uz: f64
): void {
  let z0 = ex - tx, z1 = ey - ty, z2 = ez - tz;
  let len = Math.sqrt(z0 * z0 + z1 * z1 + z2 * z2);
  if (len == 0) len = 1;
  z0 /= len; z1 /= len; z2 /= len;

  let x0 = uy * z2 - uz * z1;
  let x1 = uz * z0 - ux * z2;
  let x2 = ux * z1 - uy * z0;
  len = Math.sqrt(x0 * x0 + x1 * x1 + x2 * x2);
  if (len == 0) len = 1;
  x0 /= len; x1 /= len; x2 /= len;

  let y0 = z1 * x2 - z2 * x1;
  let y1 = z2 * x0 - z0 * x2;
  let y2 = z0 * x1 - z1 * x0;

  _out16[0] = x0; _out16[1] = y0; _out16[2] = z0; _out16[3] = 0;
  _out16[4] = x1; _out16[5] = y1; _out16[6] = z1; _out16[7] = 0;
  _out16[8] = x2; _out16[9] = y2; _out16[10] = z2; _out16[11] = 0;
  _out16[12] = -(x0 * ex + x1 * ey + x2 * ez);
  _out16[13] = -(y0 * ex + y1 * ey + y2 * ez);
  _out16[14] = -(z0 * ex + z1 * ey + z2 * ez);
  _out16[15] = 1;
}

export function from2D(m0: f64, m1: f64, m2: f64, m3: f64, m4: f64, m5: f64): void {
  _out16[0] = m0; _out16[1] = m1; _out16[2] = 0; _out16[3] = 0;
  _out16[4] = m2; _out16[5] = m3; _out16[6] = 0; _out16[7] = 0;
  _out16[8] = 0;  _out16[9] = 0;  _out16[10] = 1; _out16[11] = 0;
  _out16[12] = m4; _out16[13] = m5; _out16[14] = 0; _out16[15] = 1;
}

export function project(x: f64, y: f64, z: f64): void {
  let X = unchecked(_inA16[0]) * x + unchecked(_inA16[4]) * y + unchecked(_inA16[8]) * z + unchecked(_inA16[12]);
  let Y = unchecked(_inA16[1]) * x + unchecked(_inA16[5]) * y + unchecked(_inA16[9]) * z + unchecked(_inA16[13]);
  let Z = unchecked(_inA16[2]) * x + unchecked(_inA16[6]) * y + unchecked(_inA16[10]) * z + unchecked(_inA16[14]);
  let W = unchecked(_inA16[3]) * x + unchecked(_inA16[7]) * y + unchecked(_inA16[11]) * z + unchecked(_inA16[15]);
  let iw: f64 = 1.0 / (W != 0.0 ? W : 1.0);
  _set6(X * iw, Y * iw, Z, 0, 0, 0);
}