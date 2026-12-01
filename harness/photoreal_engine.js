import * as THREE from '../vendor/three/three.module.min.js';

/**
 * CWM-Harness Universal Photorealism & Look-Dev Engine (WebGL2 + Meta Quest WebXR Stereo-Safe)
 *
 * Eliminates the "3D CG model" look across ALL scenes with zero external files:
 *  1. Heightfield -> Sobel Tangent-Space Normal Map + Coupled Roughness + Micro-AO Pipeline
 *  2. Architectural PBR Material Library (Calacatta quartz, glazed subway tile, walnut wood,
 *     oak planks, plaster stipple, brushed PVD steel, woven linen w/ sheen, aged brass, wicker, terracotta)
 *  3. Custom WebXR-Safe GLSL Shaders (Fresnel ripple water, dynamic steam/rain condensation glass,
 *     wet reflective puddles, volumetric sun/moon shafts, atmospheric night/day window vistas, dust motes)
 *  4. High-Contrast HDR-Emulated Architectural IBL (PMREMGenerator)
 *  5. Architectural Seam AO & Multi-Layer Grounded Contact Shadows
 */

// Fast deterministic 2D hash & smooth value noise (avoids blocky grid artifacts)
function hash2(x, y, seed = 0) {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function vnoise2(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm2(x, y, octaves = 4, seed = 0) {
  let v = 0, amp = 0.5, freq = 1.0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    v += amp * vnoise2(x * freq, y * freq, seed + i * 19.3);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return v / norm;
}

/**
 * Converts a greyscale height canvas into a crisp Tangent-Space Normal Map (Sobel filter)
 */
export function heightCanvasToNormalTexture(heightCanvas, { strength = 2.4, repeat = [1, 1] } = {}) {
  const w = heightCanvas.width, h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const outC = document.createElement('canvas');
  outC.width = w; outC.height = h;
  const outCtx = outC.getContext('2d');
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255.0;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1), t = sample(x, y - 1), tr = sample(x + 1, y - 1);
      const l  = sample(x - 1, y),                           r  = sample(x + 1, y);
      const bl = sample(x - 1, y + 1), b = sample(x, y + 1), br = sample(x + 1, y + 1);
      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen; ny *= invLen; nz *= invLen;
      const idx = (y * w + x) * 4;
      dst[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outC);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(...repeat);
  tex.anisotropy = 8;
  return tex;
}

function finalizeTex(canvas, { repeat = [1, 1], srgb = false } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(...repeat);
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// COUPLED HIGH-RES PBR ARCHITECTURAL MATERIALS (ALBEDO + SOBEL NORMAL + ROUGH)
// ============================================================================
export const PhotoMaterials = {
  /**
   * Calacatta Engineered Quartz / Marble Countertop (domain-warped organic veins + clearcoat)
   */
  calacattaQuartz({ repeat = [2.4, 1.8], warmth = 0.5 } = {}) {
    const sz = 512;
    const cA = document.createElement('canvas'), cR = document.createElement('canvas'), cH = document.createElement('canvas');
    cA.width = cA.height = cR.width = cR.height = cH.width = cH.height = sz;
    const aCtx = cA.getContext('2d'), rCtx = cR.getContext('2d'), hCtx = cH.getContext('2d');
    const aImg = aCtx.createImageData(sz, sz), rImg = rCtx.createImageData(sz, sz), hImg = hCtx.createImageData(sz, sz);

    for (let y = 0; y < sz; y++) {
      for (let x = 0; x < sz; x++) {
        const u = x / sz, v = y / sz;
        // Domain-warped organic marble veins
        const w1 = fbm2(u * 4.5, v * 4.5, 4, 3);
        const w2 = fbm2(u * 9.0 + w1 * 2.2, v * 9.0 - w1 * 1.8, 4, 11);
        const veinRaw = Math.abs(Math.sin((u * 3.2 + v * 1.9 + w1 * 2.8 + w2 * 0.9) * Math.PI));
        const mainVein = Math.pow(1.0 - veinRaw, 9.0);
        const fineVein = Math.pow(1.0 - Math.abs(Math.sin((u * 7.5 - v * 5.2 + w2 * 3.4) * Math.PI)), 14.0) * 0.55;
        const crystal = fbm2(u * 42.0, v * 42.0, 2, 27);
        const cloud = fbm2(u * 5.0, v * 5.0, 3, 41);

        const baseR = 242 - cloud * 9 + warmth * 3;
        const baseG = 240 - cloud * 10 + warmth * 1;
        const baseB = 235 - cloud * 11 - warmth * 2;

        const vMix = Math.min(1, mainVein * 0.72 + fineVein * 0.45);
        const rCol = baseR * (1 - vMix) + (152 + warmth * 12) * vMix + (crystal - 0.5) * 9;
        const gCol = baseG * (1 - vMix) + (149 + warmth * 8) * vMix + (crystal - 0.5) * 9;
        const bCol = baseB * (1 - vMix) + (144) * vMix + (crystal - 0.5) * 9;

        const roughVal = Math.max(24, Math.min(110, 48 + vMix * 26 + (crystal - 0.5) * 24));
        const heightVal = Math.max(0, Math.min(255, 145 - vMix * 38 + (crystal - 0.5) * 26));

        const idx = (y * sz + x) * 4;
        aImg.data[idx] = rCol; aImg.data[idx + 1] = gCol; aImg.data[idx + 2] = bCol; aImg.data[idx + 3] = 255;
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = roughVal; rImg.data[idx + 3] = 255;
        hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = heightVal; hImg.data[idx + 3] = 255;
      }
    }
    aCtx.putImageData(aImg, 0, 0); rCtx.putImageData(rImg, 0, 0); hCtx.putImageData(hImg, 0, 0);
    return new THREE.MeshPhysicalMaterial({
      map: finalizeTex(cA, { repeat, srgb: true }),
      roughnessMap: finalizeTex(cR, { repeat }),
      normalMap: heightCanvasToNormalTexture(cH, { strength: 0.75, repeat }),
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.25
    });
  },

  /**
   * Glazed Ceramic Subway Tile Backsplash (running bond, beveled tile edges, recessed matte grout!)
   */
  subwayTileBacksplash({ cols = 4, rows = 8, baseColor = [238, 236, 229], groutColor = [184, 180, 172], repeat = [2.6, 1.4] } = {}) {
    const sz = 512;
    const cA = document.createElement('canvas'), cR = document.createElement('canvas'), cH = document.createElement('canvas');
    cA.width = cA.height = cR.width = cR.height = cH.width = cH.height = sz;
    const aCtx = cA.getContext('2d'), rCtx = cR.getContext('2d'), hCtx = cH.getContext('2d');
    const aImg = aCtx.createImageData(sz, sz), rImg = rCtx.createImageData(sz, sz), hImg = hCtx.createImageData(sz, sz);

    const tileW = sz / cols, tileH = sz / rows;
    const groutPx = 2.4, bevelPx = 2.8;

    for (let y = 0; y < sz; y++) {
      const row = Math.floor(y / tileH);
      const yInTile = y - row * tileH;
      const xShift = (row % 2) * (tileW * 0.5);
      for (let x = 0; x < sz; x++) {
        const sx = (x + xShift) % sz;
        const col = Math.floor(sx / tileW);
        const xInTile = sx - col * tileW;
        const distEdge = Math.min(xInTile, tileW - xInTile, yInTile, tileH - yInTile);
        const idx = (y * sz + x) * 4;

        if (distEdge < groutPx) {
          // Crisp matte sandy mortar grout
          const grit = (hash2(x, y, 7) - 0.5) * 14;
          aImg.data[idx]     = groutColor[0] + grit;
          aImg.data[idx + 1] = groutColor[1] + grit;
          aImg.data[idx + 2] = groutColor[2] + grit;
          aImg.data[idx + 3] = 255;
          rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = 235; rImg.data[idx + 3] = 255;
          hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = 95 + grit * 0.3; hImg.data[idx + 3] = 255;
        } else {
          // Crisp architectural glazed ceramic tile with subtle handmade micro-undulation
          const tileSeed = hash2(col, row, 19);
          const shade = (tileSeed - 0.5) * 9;
          const ripple = (fbm2(x / 52, y / 52, 3, row * 7 + col) - 0.5) * 9;
          const bevelT = Math.min(1.0, (distEdge - groutPx) / bevelPx);
          const bevelCurve = Math.sin(bevelT * Math.PI * 0.5);
          const aoEdge = 0.94 + 0.06 * bevelCurve;

          aImg.data[idx]     = Math.min(255, (baseColor[0] + shade) * aoEdge);
          aImg.data[idx + 1] = Math.min(255, (baseColor[1] + shade * 0.9) * aoEdge);
          aImg.data[idx + 2] = Math.min(255, (baseColor[2] + shade * 0.8) * aoEdge);
          aImg.data[idx + 3] = 255;

          const rVal = 34 + (1 - bevelCurve) * 26 + tileSeed * 14;
          rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rVal; rImg.data[idx + 3] = 255;
          const hVal = 148 + bevelCurve * 65 + ripple;
          hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = Math.max(0, Math.min(255, hVal)); hImg.data[idx + 3] = 255;
        }
      }
    }
    aCtx.putImageData(aImg, 0, 0); rCtx.putImageData(rImg, 0, 0); hCtx.putImageData(hImg, 0, 0);
    return new THREE.MeshPhysicalMaterial({
      map: finalizeTex(cA, { repeat, srgb: true }),
      roughnessMap: finalizeTex(cR, { repeat }),
      normalMap: heightCanvasToNormalTexture(cH, { strength: 1.25, repeat }),
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.30,
      clearcoat: 0.82,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.15
    });
  },

  /**
   * Architectural Eggshell Painted Plaster Wall (micro-roller stipple + subtle ambient variation)
   */
  paintedPlasterWall({ color = [226, 224, 218], warmth = 0.3, repeat = [3, 2], roughness = 0.84 } = {}) {
    const sz = 512;
    const cA = document.createElement('canvas'), cR = document.createElement('canvas'), cH = document.createElement('canvas');
    cA.width = cA.height = cR.width = cR.height = cH.width = cH.height = sz;
    const aCtx = cA.getContext('2d'), rCtx = cR.getContext('2d'), hCtx = cH.getContext('2d');
    const aImg = aCtx.createImageData(sz, sz), rImg = rCtx.createImageData(sz, sz), hImg = hCtx.createImageData(sz, sz);

    for (let y = 0; y < sz; y++) {
      for (let x = 0; x < sz; x++) {
        const u = x / sz, v = y / sz;
        const mottle = (fbm2(u * 4.5, v * 4.5, 3, 5) - 0.5) * 14;
        const trowel = (fbm2(u * 14, v * 14, 3, 17) - 0.5) * 10;
        const stipple = (hash2(x, y, 31) - 0.5) * 16;
        const idx = (y * sz + x) * 4;
        aImg.data[idx]     = Math.max(0, Math.min(255, color[0] + mottle + trowel * 0.4 + warmth * 4));
        aImg.data[idx + 1] = Math.max(0, Math.min(255, color[1] + mottle + trowel * 0.4 + warmth * 2));
        aImg.data[idx + 2] = Math.max(0, Math.min(255, color[2] + mottle + trowel * 0.4 - warmth * 2));
        aImg.data[idx + 3] = 255;
        const rv = Math.max(145, Math.min(245, 200 + mottle * 1.8 + stipple));
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv; rImg.data[idx + 3] = 255;
        const hv = Math.max(0, Math.min(255, 128 + trowel * 2.5 + stipple * 2.2));
        hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = hv; hImg.data[idx + 3] = 255;
      }
    }
    aCtx.putImageData(aImg, 0, 0); rCtx.putImageData(rImg, 0, 0); hCtx.putImageData(hImg, 0, 0);
    return new THREE.MeshStandardMaterial({
      map: finalizeTex(cA, { repeat, srgb: true }),
      roughnessMap: finalizeTex(cR, { repeat }),
      normalMap: heightCanvasToNormalTexture(cH, { strength: 0.9, repeat }),
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness,
      metalness: 0.0,
      envMapIntensity: 0.72
    });
  },

  /**
   * Deep Satin-Oiled American Walnut Wood (true cathedral rings + open pores + Sobel normal)
   */
  walnutWoodRich({ base = [86, 46, 22], dark = [36, 17, 7], light = [126, 74, 38], varnished = true, repeat = [2, 2] } = {}) {
    const sz = 512;
    const cA = document.createElement('canvas'), cR = document.createElement('canvas'), cH = document.createElement('canvas');
    cA.width = cA.height = cR.width = cR.height = cH.width = cH.height = sz;
    const aCtx = cA.getContext('2d'), rCtx = cR.getContext('2d'), hCtx = cH.getContext('2d');
    const aImg = aCtx.createImageData(sz, sz), rImg = rCtx.createImageData(sz, sz), hImg = hCtx.createImageData(sz, sz);

    for (let y = 0; y < sz; y++) {
      for (let x = 0; x < sz; x++) {
        const u = x / sz, v = y / sz;
        const warp = fbm2(u * 2.2, v * 6.5, 4, 9) * 3.8;
        const ring = 0.5 + 0.5 * Math.sin((v * 14.0 + warp) * Math.PI);
        const fineGrain = fbm2(u * 5.0, v * 72.0, 3, 23);
        // Smooth organic wood fiber micro-grooves (NEVER binary embossed pockmarks!)
        const fiberRaw = Math.max(0, fbm2(u * 7.5, v * 110.0, 2, 47) - 0.58) / 0.42;
        const pore = fiberRaw * fiberRaw;
        const t = Math.pow(ring, 1.35) * 0.72 + fineGrain * 0.28;

        const rCol = dark[0] * (1 - t) + light[0] * t - pore * 16 + (base[0] - 80) * 0.35;
        const gCol = dark[1] * (1 - t) + light[1] * t - pore * 10 + (base[1] - 46) * 0.35;
        const bCol = dark[2] * (1 - t) + light[2] * t - pore * 6  + (base[2] - 22) * 0.35;

        const idx = (y * sz + x) * 4;
        aImg.data[idx]     = Math.max(0, Math.min(255, rCol));
        aImg.data[idx + 1] = Math.max(0, Math.min(255, gCol));
        aImg.data[idx + 2] = Math.max(0, Math.min(255, bCol));
        aImg.data[idx + 3] = 255;

        const rv = (varnished ? 112 : 178) + (1 - t) * 28 + pore * 32;
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = Math.min(245, rv); rImg.data[idx + 3] = 255;
        const hv = 132 + t * 22 + fineGrain * 14 - pore * 18;
        hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = Math.max(0, Math.min(255, hv)); hImg.data[idx + 3] = 255;
      }
    }
    aCtx.putImageData(aImg, 0, 0); rCtx.putImageData(rImg, 0, 0); hCtx.putImageData(hImg, 0, 0);
    return new THREE.MeshPhysicalMaterial({
      map: finalizeTex(cA, { repeat, srgb: true }),
      roughnessMap: finalizeTex(cR, { repeat }),
      normalMap: heightCanvasToNormalTexture(cH, { strength: 0.55, repeat }),
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: varnished ? 0.52 : 0.84,
      metalness: 0.02,
      clearcoat: varnished ? 0.18 : 0.0,
      clearcoatRoughness: 0.42,
      envMapIntensity: 0.88
    });
  },

  /**
   * Large-Format Honed Porcelain / Limestone Tile Floor (realistic recessed grout + stone mineral veins!)
   */
  porcelainTileFloor({ tiles = 4, base = [214, 210, 202], grout = [138, 134, 126], repeat = [4, 4] } = {}) {
    const sz = 512;
    const cA = document.createElement('canvas'), cR = document.createElement('canvas'), cH = document.createElement('canvas');
    cA.width = cA.height = cR.width = cR.height = cH.width = cH.height = sz;
    const aCtx = cA.getContext('2d'), rCtx = cR.getContext('2d'), hCtx = cH.getContext('2d');
    const aImg = aCtx.createImageData(sz, sz), rImg = rCtx.createImageData(sz, sz), hImg = hCtx.createImageData(sz, sz);

    const step = sz / tiles;
    const groutPx = 3.5;

    for (let y = 0; y < sz; y++) {
      const ty = Math.floor(y / step), ly = y - ty * step;
      for (let x = 0; x < sz; x++) {
        const tx = Math.floor(x / step), lx = x - tx * step;
        const dEdge = Math.min(lx, step - lx, ly, step - ly);
        const idx = (y * sz + x) * 4;
        if (dEdge < groutPx) {
          const grit = (hash2(x, y, 9) - 0.5) * 20;
          aImg.data[idx] = grout[0] + grit; aImg.data[idx + 1] = grout[1] + grit; aImg.data[idx + 2] = grout[2] + grit; aImg.data[idx + 3] = 255;
          rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = 240; rImg.data[idx + 3] = 255;
          hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = 35; hImg.data[idx + 3] = 255;
        } else {
          const seed = tx * 13 + ty * 37;
          const tileVar = (hash2(tx, ty, 3) - 0.5) * 14;
          const stone = (fbm2((lx / step) * 4.5 + tx, (ly / step) * 4.5 + ty, 4, seed) - 0.5) * 22;
          const bevel = Math.min(1, (dEdge - groutPx) / 5.0);
          const ao = 0.89 + 0.11 * bevel;
          aImg.data[idx]     = Math.max(0, Math.min(255, (base[0] + tileVar + stone) * ao));
          aImg.data[idx + 1] = Math.max(0, Math.min(255, (base[1] + tileVar + stone * 0.96) * ao));
          aImg.data[idx + 2] = Math.max(0, Math.min(255, (base[2] + tileVar + stone * 0.92) * ao));
          aImg.data[idx + 3] = 255;
          const rv = 95 + (1 - bevel) * 50 + (stone * 1.3);
          rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = Math.max(48, Math.min(210, rv)); rImg.data[idx + 3] = 255;
          const hv = 135 + bevel * 78 + stone * 0.9;
          hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = Math.max(0, Math.min(255, hv)); hImg.data[idx + 3] = 255;
        }
      }
    }
    aCtx.putImageData(aImg, 0, 0); rCtx.putImageData(rImg, 0, 0); hCtx.putImageData(hImg, 0, 0);
    return new THREE.MeshPhysicalMaterial({
      map: finalizeTex(cA, { repeat, srgb: true }),
      roughnessMap: finalizeTex(cR, { repeat }),
      normalMap: heightCanvasToNormalTexture(cH, { strength: 0.95, repeat }),
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughness: 0.44,
      clearcoat: 0.24,
      clearcoatRoughness: 0.30,
      envMapIntensity: 1.0
    });
  },

  /**
   * Woven Linen / Cotton / Wool with REAL `sheen` + Warp/Weft Sobel Normal Map!
   */
  wovenLinenFabric({ color = [186, 174, 154], dark = [132, 120, 102], sheenColor = '#f4efe6', repeat = [6, 6], doubleSide = true } = {}) {
    const sz = 256;
    const cA = document.createElement('canvas'), cH = document.createElement('canvas');
    cA.width = cA.height = cH.width = cH.height = sz;
    const aCtx = cA.getContext('2d'), hCtx = cH.getContext('2d');
    const aImg = aCtx.createImageData(sz, sz), hImg = hCtx.createImageData(sz, sz);

    for (let y = 0; y < sz; y++) {
      for (let x = 0; x < sz; x++) {
        const warp = Math.sin(x * Math.PI * 0.5);
        const weft = Math.sin(y * Math.PI * 0.5);
        const over = ((Math.floor(x / 4) + Math.floor(y / 4)) % 2 === 0);
        const thread = over ? (0.5 + 0.5 * warp) : (0.5 + 0.5 * weft);
        const slub = (fbm2(x / 18, y / 4, 2, 12) - 0.5) * 18;
        const m = 0.25 + 0.75 * thread;
        const idx = (y * sz + x) * 4;
        aImg.data[idx]     = Math.max(0, Math.min(255, dark[0] * (1 - m) + color[0] * m + slub));
        aImg.data[idx + 1] = Math.max(0, Math.min(255, dark[1] * (1 - m) + color[1] * m + slub));
        aImg.data[idx + 2] = Math.max(0, Math.min(255, dark[2] * (1 - m) + color[2] * m + slub));
        aImg.data[idx + 3] = 255;
        const hv = 85 + thread * 135 + slub;
        hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = Math.max(0, Math.min(255, hv)); hImg.data[idx + 3] = 255;
      }
    }
    aCtx.putImageData(aImg, 0, 0); hCtx.putImageData(hImg, 0, 0);
    return new THREE.MeshPhysicalMaterial({
      map: finalizeTex(cA, { repeat, srgb: true }),
      normalMap: heightCanvasToNormalTexture(cH, { strength: 2.0, repeat }),
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.85,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(sheenColor),
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide
    });
  },

  /**
   * Woven Wicker / Rattan Basket Material (interlaced reeds + deep crevice shadows!)
   */
  wickerWeave({ color = [168, 126, 78], dark = [78, 52, 26], repeat = [5, 3] } = {}) {
    const sz = 256;
    const cA = document.createElement('canvas'), cH = document.createElement('canvas');
    cA.width = cA.height = cH.width = cH.height = sz;
    const aCtx = cA.getContext('2d'), hCtx = cH.getContext('2d');
    const aImg = aCtx.createImageData(sz, sz), hImg = hCtx.createImageData(sz, sz);

    for (let y = 0; y < sz; y++) {
      for (let x = 0; x < sz; x++) {
        const cx = Math.floor(x / 16), cy = Math.floor(y / 16);
        const lx = (x % 16) / 16, ly = (y % 16) / 16;
        const horiz = (cx + cy) % 2 === 0;
        const arch = horiz ? Math.sin(lx * Math.PI) * Math.sin(ly * Math.PI) : Math.sin(ly * Math.PI) * Math.sin(lx * Math.PI);
        const reedRib = Math.sin((horiz ? ly : lx) * Math.PI);
        const h = Math.pow(Math.max(0, arch * 0.75 + reedRib * 0.25), 0.7);
        const grain = (hash2(x, Math.floor(y / 2), 4) - 0.5) * 16;
        const idx = (y * sz + x) * 4;
        aImg.data[idx]     = Math.max(0, Math.min(255, dark[0] * (1 - h) + color[0] * h + grain));
        aImg.data[idx + 1] = Math.max(0, Math.min(255, dark[1] * (1 - h) + color[1] * h + grain));
        aImg.data[idx + 2] = Math.max(0, Math.min(255, dark[2] * (1 - h) + color[2] * h + grain));
        aImg.data[idx + 3] = 255;
        const hv = 25 + h * 225;
        hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = hv; hImg.data[idx + 3] = 255;
      }
    }
    aCtx.putImageData(aImg, 0, 0); hCtx.putImageData(hImg, 0, 0);
    return new THREE.MeshStandardMaterial({
      map: finalizeTex(cA, { repeat, srgb: true }),
      normalMap: heightCanvasToNormalTexture(cH, { strength: 3.4, repeat }),
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.78,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
  },

  /**
   * Perforated Brushed Stainless Washer/Dryer Drum Interior (fixes flat grey inner circle!)
   */
  perforatedStainlessDrum({ repeat = [4, 2] } = {}) {
    const sz = 512;
    const cA = document.createElement('canvas'), cR = document.createElement('canvas'), cH = document.createElement('canvas');
    cA.width = cA.height = cR.width = cR.height = cH.width = cH.height = sz;
    const a = cA.getContext('2d'), r = cR.getContext('2d'), h = cH.getContext('2d');
    a.fillStyle = '#aeb6bf'; a.fillRect(0, 0, sz, sz);
    r.fillStyle = '#4a4a4a'; r.fillRect(0, 0, sz, sz);
    h.fillStyle = '#909090'; h.fillRect(0, 0, sz, sz);
    // Anisotropic circumferential brush lines
    for (let i = 0; i < 2400; i++) {
      const y = Math.random() * sz;
      a.fillStyle = i % 2 ? 'rgba(230,238,245,0.12)' : 'rgba(70,80,92,0.12)';
      a.fillRect(0, y, sz, 1);
    }
    // Stamped honeycomb dimples & drainage perforations!
    const step = 32;
    for (let row = 0; row < sz / step; row++) {
      for (let col = 0; col < sz / step; col++) {
        const cx = col * step + (row % 2) * (step * 0.5);
        const cy = row * step + step * 0.5;
        // Raised embossed pillow ring
        const grad = h.createRadialGradient(cx, cy, 2, cx, cy, 13);
        grad.addColorStop(0, '#101010'); grad.addColorStop(0.45, '#e8e8e8'); grad.addColorStop(1, '#909090');
        h.fillStyle = grad; h.beginPath(); h.arc(cx, cy, 13, 0, Math.PI * 2); h.fill();
        // Dark drain hole center
        a.fillStyle = '#1f252c'; a.beginPath(); a.arc(cx, cy, 4.2, 0, Math.PI * 2); a.fill();
        a.strokeStyle = 'rgba(235,244,252,0.45)'; a.lineWidth = 1.4; a.beginPath(); a.arc(cx, cy, 6.2, 0, Math.PI * 2); a.stroke();
        r.fillStyle = '#d0d0d0'; r.beginPath(); r.arc(cx, cy, 4.4, 0, Math.PI * 2); r.fill();
      }
    }
    return new THREE.MeshStandardMaterial({
      map: finalizeTex(cA, { repeat, srgb: true }),
      roughnessMap: finalizeTex(cR, { repeat }),
      normalMap: heightCanvasToNormalTexture(cH, { strength: 2.6, repeat }),
      normalScale: new THREE.Vector2(0.95, 0.95),
      metalness: 0.92,
      roughness: 0.42,
      envMapIntensity: 1.35,
      side: THREE.DoubleSide
    });
  },

  /**
   * Realistic Printed Product Label Texture (turns bare plastic blocks into believable real goods!)
   */
  makeProductLabelTexture({
    bg = '#f8fafc', accent = '#1d4ed8', accent2 = '#0ea5e9',
    brand = 'BOTANICA', title = 'LIQUID DETERGENT', subtitle = 'COLD-ACTIVE ENZYMES · 1.5L',
    badge = '42 LOADS', textCol = '#0f172a'
  } = {}) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 512);
    // Header ribbon
    const g = ctx.createLinearGradient(0, 0, 512, 160);
    g.addColorStop(0, accent); g.addColorStop(1, accent2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 155);
    // Decorative wave
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.moveTo(0, 120); ctx.bezierCurveTo(160, 70, 340, 170, 512, 105); ctx.lineTo(512, 155); ctx.lineTo(0, 155); ctx.fill();
    // Brand & Title
    ctx.fillStyle = '#ffffff'; ctx.font = '800 42px -apple-system, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(brand, 256, 76);
    ctx.font = '600 18px -apple-system, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText('LABORATORY FORMULATED', 256, 114);
    // Main label body
    ctx.fillStyle = textCol; ctx.font = '800 32px -apple-system, sans-serif';
    ctx.fillText(title, 256, 232);
    ctx.fillStyle = '#475569'; ctx.font = '600 18px -apple-system, sans-serif';
    ctx.fillText(subtitle, 256, 274);
    // Pill badge
    ctx.fillStyle = accent; ctx.beginPath(); ctx.roundRect(156, 306, 200, 48, 24); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '700 22px -apple-system, sans-serif';
    ctx.fillText(badge, 256, 338);
    // Crisp barcode & safety footer
    ctx.fillStyle = '#1e293b';
    for (let i = 0; i < 38; i++) {
      const bw = (i % 3 === 0) ? 4 : 2;
      ctx.fillRect(140 + i * 6, 405, bw, 56);
    }
    ctx.fillStyle = '#64748b'; ctx.font = '500 13px monospace';
    ctx.fillText('8 901234 567892  ·  KEEP OUT OF REACH OF CHILDREN', 256, 484);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  },

  /**
   * Curved Botanical Leaf Geometry + Realistic Veined Translucent Material (kills flat green almonds!)
   */
  createBotanicalLeafMesh({ length = 0.085, width = 0.044, color = '#2f6a2e', veinColor = '#5b9646', curl = 0.28 } = {}) {
    const geo = new THREE.PlaneGeometry(width, length, 8, 12);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i) + length * 0.5; // base at y=0, tip at y=length
      const t = Math.max(0, Math.min(1, y / length));
      // Organic botanical silhouette taper (rounded base, pointed apex)
      const widthProfile = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const nx = x * widthProfile;
      // Natural center V-fold (midrib crease) + longitudinal graceful droop curl!
      const vFold = Math.abs(x / (width * 0.5)) * 0.0055 * widthProfile;
      const droop = -Math.pow(t, 1.85) * length * curl;
      const cup = Math.sin(t * Math.PI) * 0.0045;
      pos.setXYZ(i, nx, y, droop + vFold + cup);
    }
    geo.computeVertexNormals();

    // Veined leaf canvas + normal
    const sz = 256;
    const cA = document.createElement('canvas'), cH = document.createElement('canvas');
    cA.width = cA.height = cH.width = cH.height = sz;
    const a = cA.getContext('2d'), h = cH.getContext('2d');
    const lg = a.createLinearGradient(0, sz, 0, 0);
    lg.addColorStop(0, '#224f20'); lg.addColorStop(0.55, color); lg.addColorStop(1, '#4c8b39');
    a.fillStyle = lg; a.fillRect(0, 0, sz, sz);
    h.fillStyle = '#808080'; h.fillRect(0, 0, sz, sz);
    // Midrib & lateral veins
    a.strokeStyle = veinColor; a.lineWidth = 4; a.beginPath(); a.moveTo(128, sz); a.lineTo(128, 14); a.stroke();
    h.strokeStyle = '#d8d8d8'; h.lineWidth = 5; h.beginPath(); h.moveTo(128, sz); h.lineTo(128, 14); h.stroke();
    for (let i = 1; i <= 7; i++) {
      const py = sz - i * 31;
      for (const sgn of [-1, 1]) {
        a.lineWidth = 2; a.globalAlpha = 0.65;
        a.beginPath(); a.moveTo(128, py); a.quadraticCurveTo(128 + sgn * 52, py - 18, 128 + sgn * 108, py - 42); a.stroke();
        h.lineWidth = 2.5;
        h.beginPath(); h.moveTo(128, py); h.quadraticCurveTo(128 + sgn * 52, py - 18, 128 + sgn * 108, py - 42); h.stroke();
      }
    }
    const mat = new THREE.MeshPhysicalMaterial({
      map: finalizeTex(cA, { srgb: true }),
      normalMap: heightCanvasToNormalTexture(cH, { strength: 1.8 }),
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.36,
      metalness: 0.0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
      sheen: 0.25,
      sheenColor: new THREE.Color('#8bc34a'),
      emissive: new THREE.Color('#132c0f'),
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide
    });
    return { geo, mat };
  }
};

// ============================================================================
// CUSTOM WEBXR-SAFE PHOTOREALISTIC GLSL SHADERS
// ============================================================================
export const PhotoShaders = {
  /**
   * Realistic Animated Ripple Water Surface Shader (Fresnel reflection + caustics + foam + turbidity)
   */
  realisticWater({ shallowColor = '#7fc8e0', deepColor = '#1e5870', foamColor = '#f4f9fc' } = {}) {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uFoam: { value: 0.05 },
        uRipple: { value: 0.35 },
        uTurbidity: { value: 0.0 },
        uOpacity: { value: 0.82 },
        uShallow: { value: new THREE.Color(shallowColor) },
        uDeep: { value: new THREE.Color(deepColor) },
        uFoamCol: { value: new THREE.Color(foamColor) },
        uLightDir: { value: new THREE.Vector3(0.4, 0.85, 0.35).normalize() }
      },
      vertexShader: `
        uniform float uTime;
        uniform float uRipple;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vWave;
        void main() {
          vUv = uv;
          vec3 p = position;
          float d = length(uv - 0.5) * 14.0;
          float w = sin(d - uTime * 5.2) * 0.0022 * uRipple
                  + sin(p.x * 28.0 + uTime * 3.4) * cos(p.y * 26.0 - uTime * 2.9) * 0.0016 * uRipple;
          p.z += w;
          vWave = w;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFoam;
        uniform float uRipple;
        uniform float uTurbidity;
        uniform float uOpacity;
        uniform vec3 uShallow;
        uniform vec3 uDeep;
        uniform vec3 uFoamCol;
        uniform vec3 uLightDir;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vWave;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
        }

        void main() {
          vec2 uv = vUv;
          // Multi-layer normal ripple
          float n1 = noise(uv * 16.0 + vec2(uTime * 0.7, -uTime * 0.5));
          float n2 = noise(uv * 32.0 - vec2(uTime * 1.1, uTime * 0.8));
          float rDist = length(uv - 0.5);
          float ring = sin(rDist * 38.0 - uTime * 6.5) * exp(-rDist * 2.8) * uRipple;
          vec3 N = normalize(vec3((n1 - 0.5) * 0.25 * uRipple + ring * 0.14, 1.0, (n2 - 0.5) * 0.25 * uRipple + ring * 0.14));

          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
          vec3 H = normalize(uLightDir + V);
          float spec = pow(max(dot(N, H), 0.0), 96.0) * 1.35;

          // Subtle shimmering caustics
          float caust = pow(clamp(n1 * n2 * 2.2, 0.0, 1.0), 3.0) * 0.28;
          vec3 waterCol = mix(uShallow, uDeep, clamp(0.32 + rDist * 0.45 + uTurbidity * 0.35, 0.0, 1.0));
          waterCol = mix(waterCol, vec3(0.58, 0.52, 0.42), uTurbidity * 0.42);
          waterCol += vec3(0.85, 0.94, 1.0) * (fresnel * 0.55 + caust) + vec3(1.0) * spec;

          // Soap foam lace concentrated at ripples & edges
          float edgeBand = smoothstep(0.30, 0.50, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
          float bubbleNoise = smoothstep(0.48 - uFoam * 0.32, 0.68, n1 * 0.6 + n2 * 0.4 + edgeBand * 0.28);
          float foamMask = clamp(bubbleNoise * uFoam * 1.35, 0.0, 0.96);
          vec3 col = mix(waterCol, uFoamCol, foamMask);
          float alpha = clamp(uOpacity * (0.68 + fresnel * 0.32) + foamMask * 0.28, 0.0, 0.96);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
  },

  /**
   * Dynamic Condensation / Rain Glass Shader (foggy steam + running raindrops + wipe-clear!)
   */
  condensationGlass({ tint = '#d9ecf7' } = {}) {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uFog: { value: 0.0 },
        uRain: { value: 0.0 },
        uWipe: { value: 0.0 },
        uTint: { value: new THREE.Color(tint) }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFog;
        uniform float uRain;
        uniform float uWipe;
        uniform vec3 uTint;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormal;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
        }

        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - abs(dot(normalize(vNormal), V)), 3.2);

          // Fog mist with wipe-clear circular hand swipe in center!
          float wipeCircle = 1.0 - smoothstep(0.10, 0.36, length(vUv - vec2(0.52, 0.48)));
          float fogNoise = noise(vUv * 8.0) * 0.35 + noise(vUv * 22.0) * 0.25 + 0.4;
          float fogAmt = clamp(uFog * fogNoise * (1.0 - uWipe * wipeCircle * 0.92), 0.0, 0.86);

          // Organic scattered raindrop beads on glass (irregular Voronoi positions + delicate specular glint!)
          float rainGlint = 0.0;
          for (int layer = 0; layer < 2; layer++) {
            float fl = float(layer);
            float scaleX = layer == 0 ? 18.0 : 34.0;
            float scaleY = layer == 0 ? 9.0 : 18.0;
            vec2 g = vec2(vUv.x * scaleX + fl * 3.7, vUv.y * scaleY + uTime * (layer == 0 ? 0.85 : 0.32));
            vec2 id = floor(g);
            vec2 gv = fract(g);
            float rnd = hash(id + fl * 17.3);
            if (rnd > 0.56) {
              float ox = 0.18 + hash(id + 4.1) * 0.64;
              float oy = 0.18 + hash(id + 9.2) * 0.64;
              float wobbleX = sin(vUv.y * 22.0 + rnd * 12.0) * 0.04;
              vec2 d = (gv - vec2(ox + wobbleX, oy)) * vec2(1.0, 0.72);
              float rad = layer == 0 ? 0.14 : 0.11;
              float bead = smoothstep(rad, rad * 0.25, length(d));
              float specPt = smoothstep(rad * 0.55, 0.0, length(d - vec2(-rad * 0.22, rad * 0.25)));
              rainGlint += (bead * 0.18 + specPt * 0.52) * (layer == 0 ? 1.0 : 0.65);
            }
          }
          rainGlint *= uRain;

          vec3 col = mix(uTint, vec3(0.92, 0.95, 0.98), fogAmt * 0.85) + vec3(0.85, 0.93, 1.0) * (fresnel * 0.32 + rainGlint * 0.72);
          float alpha = clamp(0.06 + fresnel * 0.24 + fogAmt * 0.72 + rainGlint * 0.38, 0.0, 0.88);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
  },

  /**
   * Glossy Thin-Film Wet Puddle Decal (countertop / floor spills!)
   */
  wetPuddle({ tint = '#d8eef8' } = {}) {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uWetness: { value: 0.0 },
        uTime: { value: 0.0 },
        uTint: { value: new THREE.Color(tint) }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uWetness;
        uniform float uTime;
        uniform vec3 uTint;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          if (uWetness < 0.01) discard;
          vec2 p = vUv * 2.0 - 1.0;
          float ang = atan(p.y, p.x);
          float wobble = 0.78 + 0.12 * sin(ang * 3.0 + 1.1) + 0.08 * cos(ang * 5.0 - 0.7);
          float r = length(p) / wobble;
          float mask = smoothstep(1.0, 0.76, r);
          float rimSpec = smoothstep(0.65, 0.88, r) * mask * 0.45;
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fres = pow(1.0 - max(V.y, 0.0), 3.0);
          vec3 col = mix(uTint * 0.75, vec3(0.95, 0.98, 1.0), clamp(fres * 0.7 + rimSpec, 0.0, 1.0));
          float alpha = mask * clamp(uWetness, 0.0, 1.0) * (0.28 + fres * 0.48 + rimSpec * 0.35);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
  },

  /**
   * Rich Midnight Sky + Textured Lunar Maria Moon + Drifting Clouds + Distant Bokeh Skyline Backdrop
   */
  nightSkyBackdrop() {
    return new THREE.ShaderMaterial({
      side: THREE.FrontSide,
      uniforms: {
        uTime: { value: 0 },
        uClouds: { value: 0.25 },
        uRain: { value: 0.0 },
        uLightning: { value: 0.0 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uClouds;
        uniform float uRain;
        uniform float uLightning;
        varying vec2 vUv;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.04; a *= 0.5; }
          return v;
        }

        void main() {
          vec2 uv = vUv;
          // Deep atmospheric midnight gradient (navy zenith -> muted indigo horizon)
          vec3 sky = mix(vec3(0.06, 0.09, 0.16), vec3(0.015, 0.024, 0.055), pow(uv.y, 0.72));

          // Textured Lunar Maria Moon with soft atmospheric scattering corona (framed cleanly in upper-right pane!)
          vec2 moonPos = vec2(0.54, 0.59);
          vec2 mp = (uv - moonPos) * vec2(1.45, 1.0);
          float md = length(mp);
          float moonDisc = smoothstep(0.088, 0.082, md);
          float maria = fbm(mp * 22.0 + vec2(2.3, 1.1));
          vec3 moonCol = mix(vec3(0.76, 0.80, 0.86), vec3(0.98, 0.96, 0.90), smoothstep(0.38, 0.72, maria));
          float limb = smoothstep(0.088, 0.03, md);
          moonCol *= (0.82 + 0.18 * limb);
          float halo = exp(-md * 5.2) * 0.42 + exp(-md * 14.0) * 0.38;
          float moonVis = 1.0 - uClouds * 0.65;
          sky += vec3(0.42, 0.54, 0.76) * halo * moonVis;

          // Subtle twinkling starfield above horizon
          vec2 sGrid = floor(uv * 110.0);
          float starSeed = hash(sGrid);
          if (starSeed > 0.992 && uv.y > 0.30) {
            float tw = 0.6 + 0.4 * sin(uTime * (2.0 + starSeed * 6.0) + starSeed * 40.0);
            sky += vec3(0.85, 0.92, 1.0) * tw * 0.75 * moonVis * (1.0 - moonDisc);
          }
          sky = mix(sky, moonCol, moonDisc * clamp(1.0 - uClouds * 0.55, 0.25, 1.0));

          // Drifting backlit nocturnal clouds
          float c1 = fbm(vec2(uv.x * 3.8 + uTime * 0.018, uv.y * 5.2));
          float cloudMask = smoothstep(0.58 - uClouds * 0.34, 0.84, c1) * smoothstep(0.18, 0.55, uv.y);
          vec3 cloudCol = mix(vec3(0.05, 0.07, 0.12), vec3(0.26, 0.34, 0.48), exp(-md * 3.2) * 0.85);
          sky = mix(sky, cloudCol, cloudMask * (0.42 + uClouds * 0.52));

          // Distant wooded ridge & soft warm city window bokeh along bottom horizon
          float ridge = 0.22 + 0.045 * sin(uv.x * 11.0) + 0.025 * fbm(vec2(uv.x * 14.0, 1.0));
          float isRidge = smoothstep(ridge + 0.012, ridge - 0.008, uv.y);
          vec3 ridgeCol = vec3(0.015, 0.022, 0.032);
          // Warm distant house/streetlights bokeh
          vec2 bGrid = floor(vec2(uv.x * 48.0, uv.y * 28.0));
          float bSeed = hash(bGrid);
          if (bSeed > 0.93 && uv.y < ridge - 0.01 && uv.y > 0.06) {
            vec2 bf = fract(vec2(uv.x * 48.0, uv.y * 28.0)) - 0.5;
            float glow = smoothstep(0.42, 0.05, length(bf));
            ridgeCol += vec3(1.0, 0.74, 0.38) * glow * 0.55;
          }
          sky = mix(sky, ridgeCol, isRidge);

          // Subtle atmospheric rain mist & distant lightning flash (real crisp raindrops render on the window glass shader!)
          sky = mix(sky, vec3(0.08, 0.11, 0.17), uRain * 0.22);
          sky += vec3(0.65, 0.78, 1.0) * uLightning * 0.85;

          gl_FragColor = vec4(sky, 1.0);
        }
      `
    });
  },

  /**
   * Warm Sunlit Morning Garden / Sky Vista Backdrop (for Kitchen & Laundry windows!)
   */
  daylightGardenBackdrop() {
    return new THREE.ShaderMaterial({
      side: THREE.FrontSide,
      uniforms: {
        uTime: { value: 0 },
        uSunWarmth: { value: 0.65 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uSunWarmth;
        varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
        }
        void main() {
          vec2 uv = vUv;
          vec3 sky = mix(vec3(0.94, 0.96, 0.99), vec3(0.56, 0.78, 0.96), pow(uv.y, 0.65));
          // Soft sun glow top-left
          float sunD = length((uv - vec2(0.24, 0.84)) * vec2(1.2, 1.0));
          sky += vec3(1.0, 0.93, 0.76) * exp(-sunD * 3.0) * (0.45 + uSunWarmth * 0.35);
          // Soft sunlit clouds
          float cl = noise(vec2(uv.x * 3.5 + uTime * 0.012, uv.y * 5.0));
          sky = mix(sky, vec3(1.0, 0.99, 0.96), smoothstep(0.58, 0.82, cl) * smoothstep(0.35, 0.7, uv.y) * 0.6);
          // Soft out-of-focus backyard garden foliage bokeh in lower half!
          float treeLine = 0.44 + 0.09 * noise(vec2(uv.x * 5.5 + sin(uTime * 0.4) * 0.03, 1.2));
          float isFoliage = smoothstep(treeLine + 0.08, treeLine - 0.06, uv.y);
          float leafTex = noise(vec2(uv.x * 14.0 + sin(uTime * 0.6) * 0.05, uv.y * 14.0));
          float dappledSun = smoothstep(0.58, 0.86, noise(vec2(uv.x * 20.0, uv.y * 20.0 + 3.0)));
          vec3 garden = mix(vec3(0.22, 0.38, 0.19), vec3(0.46, 0.64, 0.30), leafTex) + vec3(0.98, 0.95, 0.72) * dappledSun * 0.38;
          vec3 col = mix(sky, garden, isFoliage);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
  },

  /**
   * Subtle Floating Tyndall Dust Motes (adds instantaneous cinematic atmosphere in VR & Desktop!)
   */
  createDustMotes({ bounds = [[-1.2, 1.2], [0.05, 1.6], [-1.0, 1.0]], count = 110, color = '#fff5dc', size = 0.0085, opacity = 0.36 } = {}) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3]     = bounds[0][0] + Math.random() * (bounds[0][1] - bounds[0][0]);
      pos[i * 3 + 1] = bounds[1][0] + Math.random() * (bounds[1][1] - bounds[1][0]);
      pos[i * 3 + 2] = bounds[2][0] + Math.random() * (bounds[2][1] - bounds[2][0]);
      phases[i] = Math.random() * Math.PI * 2;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32);
    const mat = new THREE.PointsMaterial({
      color, map: new THREE.CanvasTexture(c), size, transparent: true, opacity,
      depthWrite: false, blending: THREE.AdditiveBlending
    });
    const pts = new THREE.Points(geo, mat);
    pts.userData.nonPhysical = true;
    pts.userData.update = (t, dt, windX = 0) => {
      const p = geo.attributes.position.array;
      for (let i = 0; i < count; i++) {
        const ph = phases[i];
        p[i * 3]     += (Math.sin(t * 0.4 + ph) * 0.012 + windX * 0.08) * dt;
        p[i * 3 + 1] += (Math.cos(t * 0.32 + ph * 1.3) * 0.008 + 0.003) * dt;
        p[i * 3 + 2] += Math.sin(t * 0.35 + ph * 0.7) * 0.010 * dt;
        if (p[i * 3] > bounds[0][1]) p[i * 3] = bounds[0][0];
        if (p[i * 3] < bounds[0][0]) p[i * 3] = bounds[0][1];
        if (p[i * 3 + 1] > bounds[1][1]) p[i * 3 + 1] = bounds[1][0];
      }
      geo.attributes.position.needsUpdate = true;
    };
    return pts;
  }
};

// ============================================================================
// CINEMA-GRADE HIGH-CONTRAST ARCHITECTURAL IBL (PMREMGenerator)
// ============================================================================
export function createArchitecturalIBL(renderer, preset = 'sunlit_kitchen') {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();

  const presets = {
    sunlit_kitchen: {
      bg: '#2b313a',
      panels: [
        // Bright sunlit daylight window portal (HDR-boosted!)
        { size: [5.0, 3.2], pos: [0, 2.2, -5.2], rot: [0, 0, 0], col: '#fff7e8', boost: 3.4 },
        // Secondary side skylight
        { size: [4.2, 3.0], pos: [-5.5, 2.0, 0.4], rot: [0, Math.PI / 2, 0], col: '#dceeff', boost: 2.2 },
        // Overhead warm LED ceiling strips
        { size: [5.5, 0.7], pos: [0, 4.4, -0.8], rot: [Math.PI / 2, 0, 0], col: '#fff3df', boost: 2.8 },
        { size: [4.5, 0.5], pos: [0, 4.4, 2.2], rot: [Math.PI / 2, 0, 0], col: '#eef5ff', boost: 1.8 },
        // Dark walnut architectural wall contrast (crucial for brushed stainless highlights!)
        { size: [12, 6], pos: [0, 1.2, 5.4], rot: [0, Math.PI, 0], col: '#181c22', boost: 1.0 },
        { size: [10, 6], pos: [5.5, 1.2, 0], rot: [0, -Math.PI / 2, 0], col: '#2c2924', boost: 1.0 },
        // Warm marble / oak bounce floor
        { size: [14, 14], pos: [0, -3.2, 0], rot: [-Math.PI / 2, 0, 0], col: '#4a4339', boost: 1.0 }
      ]
    },
    midnight_study: {
      bg: '#090c14',
      panels: [
        // Cool indigo moonlight window portal
        { size: [3.6, 3.4], pos: [0.3, 2.0, -5.0], rot: [0, 0, 0], col: '#5a82c4', boost: 2.4 },
        // Warm banker's lamp pool on left desk
        { size: [2.2, 2.2], pos: [-3.8, 1.0, -0.5], rot: [0, Math.PI / 2, 0], col: '#ffae52', boost: 3.2 },
        // Candle glow right-front accent
        { size: [1.4, 1.4], pos: [3.6, 0.8, -0.8], rot: [0, -Math.PI / 2, 0], col: '#ff8a34', boost: 2.0 },
        // Soft warm ceiling bounce
        { size: [10, 10], pos: [0, 4.2, 0], rot: [Math.PI / 2, 0, 0], col: '#241e19', boost: 1.0 },
        // Rich mahogany bounce floor
        { size: [12, 12], pos: [0, -3.0, 0], rot: [-Math.PI / 2, 0, 0], col: '#28170b', boost: 1.0 }
      ]
    },
    modern_laundry: {
      bg: '#2c323b',
      panels: [
        // Warm-neutral frosted daylight window on left wall
        { size: [4.2, 3.4], pos: [-5.2, 2.1, 0.2], rot: [0, Math.PI / 2, 0], col: '#f2f7ff', boost: 3.2 },
        // Overhead architectural diffused linear fixture
        { size: [6.0, 1.1], pos: [0, 4.3, 0.2], rot: [Math.PI / 2, 0, 0], col: '#fff8ec', boost: 2.9 },
        // Warm terracotta / wood bounce on right
        { size: [8, 5], pos: [5.4, 1.5, 0], rot: [0, -Math.PI / 2, 0], col: '#4a4138', boost: 1.0 },
        // Deep architectural contrast behind camera so chrome porthole bezel pops!
        { size: [12, 6], pos: [0, 1.4, 5.4], rot: [0, Math.PI, 0], col: '#181d25', boost: 1.0 },
        // Honed stone floor bounce
        { size: [14, 14], pos: [0, -3.2, 0], rot: [-Math.PI / 2, 0, 0], col: '#46433e', boost: 1.0 }
      ]
    }
  };

  const cfg = presets[preset] || presets.sunlit_kitchen;
  env.background = new THREE.Color(cfg.bg);
  for (const p of cfg.panels) {
    const col = new THREE.Color(p.col).multiplyScalar(p.boost || 1.0);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(p.size[0], p.size[1]),
      new THREE.MeshBasicMaterial({ color: col, toneMapped: false })
    );
    mesh.position.set(...p.pos);
    mesh.rotation.set(...p.rot);
    env.add(mesh);
  }
  const tex = pmrem.fromScene(env, 0.032).texture;
  pmrem.dispose();
  return tex;
}

/**
 * Adds soft linear ambient occlusion seam gradient (for baseboards, wall-counter caulk seams, cabinet undersides!)
 */
export function createSeamAOStrip(length = 2.0, width = 0.14, opacity = 0.36) {
  const c = document.createElement('canvas'); c.width = 16; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, `rgba(0,0,0,${opacity})`);
  g.addColorStop(0.32, `rgba(0,0,0,${opacity * 0.42})`);
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 128);
  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(length, width),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  );
  mesh.userData.nonPhysical = true;
  return mesh;
}
