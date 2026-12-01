import * as THREE from '../vendor/three/three.module.min.js';

/**
 * CWM-Harness Universal Loop 1 Asset Craft Library (Domain-Agnostic)
 * Eliminates the "primitive 3D model" look across ANY scene via:
 *  - Sculpted beveled/lathe/welded-displaced/pleated/curved geometry primitives
 *  - 10+ Coupled PBR Material generators (Albedo + Roughness + Bump)
 *  - High-contrast procedural Studio/Scene IBL (PMREMGenerator)
 *  - Automatic grounded Contact AO decals for supported entities
 */

function spatialFbm(x, y, z, seed = 0) {
  const s = seed * 1.37;
  return 0.55 * Math.sin(x * 1.4 + z * 0.9 + s) * Math.cos(y * 1.3 - z * 0.7 - s)
       + 0.28 * Math.sin(x * 3.1 - z * 2.4 + y * 2.0 + s * 1.7)
       + 0.17 * Math.cos(x * 6.2 + z * 5.1 - y * 4.5 - s * 2.3);
}

export const GeometryCraft = {
  roundedRectShape(w, h, r) {
    const s = new THREE.Shape();
    const rad = Math.min(r, w * 0.45, h * 0.45);
    const x = -w / 2, y = -h / 2;
    s.moveTo(x + rad, y);
    s.lineTo(x + w - rad, y); s.quadraticCurveTo(x + w, y, x + w, y + rad);
    s.lineTo(x + w, y + h - rad); s.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    s.lineTo(x + rad, y + h); s.quadraticCurveTo(x, y + h, x, y + h - rad);
    s.lineTo(x, y + rad); s.quadraticCurveTo(x, y, x + rad, y);
    return s;
  },

  /**
   * Smooth beveled box centered in X/Z, resting at Y = 0 on bottom (replaces raw BoxGeometry!)
   */
  beveledBox(w, h, d, { radius = 0.014, bevel = 0.008, bevelSegments = 6, curveSegments = 24 } = {}) {
    const b = Math.min(bevel, w * 0.2, h * 0.2, d * 0.2);
    const shape = this.roundedRectShape(Math.max(0.005, w - b * 2), Math.max(0.005, h - b * 2), radius);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.005, d - b * 2),
      curveSegments,
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments
    });
    geo.computeBoundingBox();
    const c = new THREE.Vector3();
    geo.boundingBox.getCenter(c);
    geo.translate(-c.x, -geo.boundingBox.min.y, -c.z);
    return geo;
  },

  /**
   * Smooth revolution body (bottles, pots, drums, knobs, lamps, handles)
   */
  sculptedLathe(profilePairs, segments = 36) {
    const pts = profilePairs.map(([r, y]) => new THREE.Vector2(r, y));
    return new THREE.LatheGeometry(pts, segments);
  },

  /**
   * Vertex-welded spatial noise displacement (rocks, crumpled cloth, organic mounds — NEVER splits faces!)
   */
  weldedDisplaced(geometry, { amp = 0.04, freq = 4.0, seed = 1, flattenBottom = false } = {}) {
    const pos = geometry.attributes.position;
    geometry.computeBoundingBox();
    const minY = geometry.boundingBox.min.y;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const keep = (flattenBottom && vy < minY + 0.02) ? 0.0 : 1.0;
      const n = spatialFbm(vx * freq, vy * freq, vz * freq, seed);
      const len = Math.hypot(vx, vy, vz) || 1;
      pos.setXYZ(
        i,
        vx + (vx / len) * n * amp * keep,
        vy + (vy / len) * n * amp * keep,
        vz + (vz / len) * n * amp * keep
      );
    }
    geometry.computeVertexNormals();
    return geometry;
  },

  /**
   * Soft folded garment / towel / curtain geometry with realistic fabric folds
   */
  foldedFabric(w = 0.28, h = 0.05, d = 0.24, { seed = 1 } = {}) {
    const geo = new THREE.BoxGeometry(w, h, d, 18, 5, 16);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const rx = x / (w * 0.5), rz = z / (d * 0.5);
      // Taper edges softly like folded fabric pillow
      const edgeTaper = Math.max(0.25, 1.0 - 0.55 * Math.pow(Math.max(Math.abs(rx), Math.abs(rz)), 3));
      const wrinkle = spatialFbm(x * 14, y * 10, z * 14, seed) * 0.008;
      pos.setXYZ(i, x + wrinkle * 0.4, (y * edgeTaper) + wrinkle + h * 0.5, z + wrinkle * 0.4);
    }
    geo.computeVertexNormals();
    return geo;
  },

  /**
   * Grounded soft Contact Ambient Occlusion shadow decal (marked nonPhysical!)
   */
  contactShadow(rx = 0.14, rz = 0.14, opacity = 0.40) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, `rgba(0,0,0,${opacity})`);
    g.addColorStop(0.55, `rgba(0,0,0,${opacity * 0.42})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(rx * 2, rz * 2),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.userData.nonPhysical = true;
    return mesh;
  }
};

/**
 * 10+ Coupled PBR Procedural Material Generators (Albedo + Roughness + Bump)
 */
export const MaterialCraft = {
  radialGlowTex(innerCol, midCol, outerCol = 'rgba(0,0,0,0)') {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 3, 128, 128, 126);
    g.addColorStop(0, innerCol); g.addColorStop(0.35, midCol); g.addColorStop(1, outerCol);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  },

  brushedMetal({ base = '#bcc3cb', dark = '#757d88', roughness = 0.72, metalness = 0.92, waterSpots = false, repeat = [2, 2] } = {}) {
    const size = 512;
    const cA = document.createElement('canvas'), cR = document.createElement('canvas');
    cA.width = cA.height = cR.width = cR.height = size;
    const a = cA.getContext('2d'), r = cR.getContext('2d');
    a.fillStyle = base; a.fillRect(0, 0, size, size);
    r.fillStyle = '#484848'; r.fillRect(0, 0, size, size);
    for (let i = 0; i < 2800; i++) {
      const y = Math.random() * size, w = 80 + Math.random() * size, x = Math.random() * size - 40;
      const hi = i % 2 === 0;
      a.fillStyle = hi ? '#dfe5ec' : dark; a.globalAlpha = 0.04 + Math.random() * 0.09;
      a.fillRect(x, y, w, 0.7 + Math.random());
      r.fillStyle = hi ? '#343434' : '#6a6a6a'; r.globalAlpha = 0.08 + Math.random() * 0.14;
      r.fillRect(x, y, w, 0.8 + Math.random());
    }
    if (waterSpots) {
      for (let i = 0; i < 110; i++) {
        const wx = Math.random() * size, wy = Math.random() * size, wr = 1.5 + Math.random() * 4.2;
        r.fillStyle = '#121212'; r.globalAlpha = 0.55; r.beginPath(); r.arc(wx, wy, wr, 0, Math.PI * 2); r.fill();
      }
    }
    const map = new THREE.CanvasTexture(cA), rMap = new THREE.CanvasTexture(cR);
    map.wrapS = map.wrapT = rMap.wrapS = rMap.wrapT = THREE.RepeatWrapping;
    map.repeat.set(...repeat); rMap.repeat.set(...repeat); map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
      map, roughnessMap: rMap, bumpMap: rMap, bumpScale: 0.0018, roughness, metalness, envMapIntensity: 1.2
    });
  },

  paintedApplianceEnamel({ color = '#f1f3f6', roughness = 0.18, clearcoat = 0.85 } = {}) {
    const size = 256;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = color; ctx.fillRect(0, 0, size, size);
    // Subtle micro orange-peel powdercoat variation
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.025)';
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshPhysicalMaterial({
      map, roughness, metalness: 0.08, clearcoat, clearcoatRoughness: 0.14, envMapIntensity: 1.15
    });
  },

  wood({ base = '#63381b', grain = '#2d1507', highlight = '#8c552b', varnished = true, repeat = [2, 2] } = {}) {
    const size = 512;
    const cA = document.createElement('canvas'), cR = document.createElement('canvas');
    cA.width = cA.height = cR.width = cR.height = size;
    const a = cA.getContext('2d'), r = cR.getContext('2d');
    a.fillStyle = base; a.fillRect(0, 0, size, size);
    r.fillStyle = varnished ? '#4e4e4e' : '#969696'; r.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      const band = Math.sin(y * 0.045 + Math.sin(y * 0.012) * 4.0);
      a.fillStyle = band > 0 ? highlight : grain; a.globalAlpha = 0.09 + 0.10 * Math.abs(band);
      a.fillRect(0, y, size, 1.6);
      r.fillStyle = band > 0 ? '#404040' : '#767676'; r.globalAlpha = 0.14; r.fillRect(0, y, size, 1.5);
    }
    const map = new THREE.CanvasTexture(cA), rMap = new THREE.CanvasTexture(cR);
    map.wrapS = map.wrapT = rMap.wrapS = rMap.wrapT = THREE.RepeatWrapping;
    map.repeat.set(...repeat); rMap.repeat.set(...repeat); map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshPhysicalMaterial({
      map, roughnessMap: rMap, bumpMap: rMap, bumpScale: 0.0035,
      roughness: varnished ? 0.55 : 0.85, metalness: 0.02, clearcoat: varnished ? 0.38 : 0.0, clearcoatRoughness: 0.28
    });
  },

  wovenFabric({ color = '#4f6d9a', weaveDark = '#2d4161', roughness = 0.92, repeat = [4, 4] } = {}) {
    const size = 256;
    const cA = document.createElement('canvas'), cB = document.createElement('canvas');
    cA.width = cA.height = cB.width = cB.height = size;
    const a = cA.getContext('2d'), b = cB.getContext('2d');
    a.fillStyle = color; a.fillRect(0, 0, size, size);
    b.fillStyle = '#808080'; b.fillRect(0, 0, size, size);
    for (let i = 0; i < size; i += 4) {
      a.fillStyle = weaveDark; a.globalAlpha = 0.18; a.fillRect(i, 0, 2, size); a.fillRect(0, i, size, 2);
      b.fillStyle = '#b0b0b0'; b.fillRect(i, 0, 2, size);
      b.fillStyle = '#505050'; b.fillRect(0, i, size, 2);
    }
    const map = new THREE.CanvasTexture(cA), bumpMap = new THREE.CanvasTexture(cB);
    map.wrapS = map.wrapT = bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    map.repeat.set(...repeat); bumpMap.repeat.set(...repeat); map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 0.006, roughness, metalness: 0.0, side: THREE.DoubleSide });
  },

  tileFloor({ base = '#e4e2dc', grout = '#b2afa6', tiles = 6, repeat = [3, 3] } = {}) {
    const size = 512;
    const cA = document.createElement('canvas'), cR = document.createElement('canvas');
    cA.width = cA.height = cR.width = cR.height = size;
    const a = cA.getContext('2d'), r = cR.getContext('2d');
    a.fillStyle = base; a.fillRect(0, 0, size, size);
    r.fillStyle = '#484848'; r.fillRect(0, 0, size, size);
    for (let i = 0; i < 3200; i++) {
      a.fillStyle = i % 2 ? 'rgba(255,255,255,0.08)' : 'rgba(120,115,105,0.07)';
      a.fillRect(Math.random() * size, Math.random() * size, 3, 3);
    }
    const step = size / tiles;
    a.strokeStyle = grout; a.lineWidth = 4;
    r.strokeStyle = '#d0d0d0'; r.lineWidth = 5;
    for (let i = 0; i <= tiles; i++) {
      const p = i * step;
      a.beginPath(); a.moveTo(p, 0); a.lineTo(p, size); a.stroke();
      a.beginPath(); a.moveTo(0, p); a.lineTo(size, p); a.stroke();
      r.beginPath(); r.moveTo(p, 0); r.lineTo(p, size); r.stroke();
      r.beginPath(); r.moveTo(0, p); r.lineTo(size, p); r.stroke();
    }
    const map = new THREE.CanvasTexture(cA), rMap = new THREE.CanvasTexture(cR);
    map.wrapS = map.wrapT = rMap.wrapS = rMap.wrapT = THREE.RepeatWrapping;
    map.repeat.set(...repeat); rMap.repeat.set(...repeat); map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshPhysicalMaterial({
      map, roughnessMap: rMap, bumpMap: rMap, bumpScale: 0.004, roughness: 0.48, clearcoat: 0.22, clearcoatRoughness: 0.30
    });
  },

  glossyPlastic({ color = '#2563eb', roughness = 0.24, clearcoat = 0.58, opacity = 1.0 } = {}) {
    return new THREE.MeshPhysicalMaterial({
      color, roughness, metalness: 0.0, clearcoat, clearcoatRoughness: 0.16,
      transparent: opacity < 1.0, opacity
    });
  },

  temperedGlass({ tint = '#cfe8f7', opacity = 0.34, roughness = 0.06 } = {}) {
    return new THREE.MeshPhysicalMaterial({
      color: tint, transparent: true, opacity, roughness, metalness: 0.05,
      clearcoat: 1.0, clearcoatRoughness: 0.05, ior: 1.52, side: THREE.DoubleSide
    });
  },

  glazedCeramic({ color = '#f3f2ee', roughness = 0.18 } = {}) {
    return new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.82, clearcoatRoughness: 0.10 });
  }
};

/**
 * Universal High-Contrast Procedural IBL Builder (PMREMGenerator)
 * Guarantees metals, glass & clearcoats look physical instead of chalky/black!
 */
export function createStudioIBL(renderer, preset = 'bright_interior') {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const configs = {
    bright_interior: { bg: '#3e444e', ceil: '#b0b8c2', strip: '#ffffff', win: '#eef6ff', back: '#1d222b', floor: '#2a2e35' },
    utility_room:    { bg: '#38404a', ceil: '#a6b0bc', strip: '#fffdf7', win: '#e2f1ff', back: '#202630', floor: '#343942' },
    warm_night:      { bg: '#0f1219', ceil: '#252834', strip: '#ffb866', win: '#395a8a', back: '#0a0c12', floor: '#2b1b0f' },
    outdoor_daylight:{ bg: '#6da4dc', ceil: '#b8dcff', strip: '#fff9e6', win: '#eef6ff', back: '#7ca3cc', floor: '#585c54' },
    damp_cave:       { bg: '#0b0d11', ceil: '#16181e', strip: '#d7e3f0', win: '#1d2530', back: '#08090c', floor: '#262018' }
  };
  const cfg = configs[preset] || configs.bright_interior;
  envScene.background = new THREE.Color(cfg.bg);

  const addPanel = (w, h, col, pos, rot) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col }));
    m.position.set(...pos); m.rotation.set(...rot); envScene.add(m);
  };
  addPanel(12, 12, cfg.ceil, [0, 4.2, 0], [Math.PI / 2, 0, 0]);
  addPanel(5.5, 1.5, cfg.strip, [0, 4.1, -0.5], [Math.PI / 2, 0, 0]);
  addPanel(4.5, 3.2, cfg.win, [-5.2, 1.8, 0.2], [0, Math.PI / 2, 0]);
  addPanel(10, 6, cfg.back, [0, 1.2, 5.2], [0, Math.PI, 0]);
  addPanel(12, 12, cfg.floor, [0, -3.5, 0], [-Math.PI / 2, 0, 0]);

  const envTex = pmrem.fromScene(envScene, 0.035).texture;
  pmrem.dispose();
  return envTex;
}

/**
 * Automatically mounts grounded Contact AO shadows under every resting prop entity!
 */
export function autoMountContactShadows(harness, { opacity = 0.36 } = {}) {
  harness.scene.updateMatrixWorld(true);
  for (const ent of harness.entities.values()) {
    if (!ent.supportedBy || !ent.object3D || ent.object3D.userData._hasAutoAO) continue;
    const box = harness._computePhysicalBox(ent.object3D);
    if (box.isEmpty()) continue;
    const sz = new THREE.Vector3(), center = new THREE.Vector3();
    box.getSize(sz); box.getCenter(center);
    const ao = GeometryCraft.contactShadow(Math.max(0.04, sz.x * 0.62), Math.max(0.04, sz.z * 0.62), opacity);
    // Attach in world-aligned local position at bottom of entity
    const localPos = ent.object3D.worldToLocal(new THREE.Vector3(center.x, box.min.y + 0.0012, center.z));
    ao.position.copy(localPos);
    ent.object3D.add(ao);
    ent.object3D.userData._hasAutoAO = true;
  }
}
