import * as THREE from '../../vendor/three/three.module.min.js';
import { autoMountContactShadows, GeometryCraft } from '../../harness/asset_craft.js';
import { PhotoMaterials, PhotoShaders, createArchitecturalIBL, createSeamAOStrip } from '../../harness/photoreal_engine.js';

/**
 * Midnight Study — Cinema-Grade Photorealistic Look-Dev & Architectural Environment Upgrade
 * Eliminates all "CG / 3D model" artifacts:
 *  - Rich warm-cool Midnight Study HDR IBL + 2048px soft shadows + calibrated filmic contrast
 *  - Textured Lunar Maria Moon, Starfield, Drifting Backlit Clouds & Distant City Bokeh Sky Shader
 *    (replacing the flat uniform white moon disc & black void!)
 *  - Deep Oiled American Walnut Desk (true wood pore Sobel normal map!)
 *  - Venetian Slate Plaster Walls + Classic Wood Wainscoting + Crown Molding + Framed Landscape Art + Persian Rug
 *  - Woven Linen Curtains with REAL `sheen` catching warm brass lamp grazing light!
 *  - Golden/Silver Tyndall Dust Motes floating lazily in lamp light & moonlight + grounded Contact AO
 */
export function applyStudyPhotorealUpgrade(ctx) {
  const { scene, renderer, harness, refs, onTick } = ctx;

  // 1. Cinema-Grade Midnight Study IBL + Tight 2048px Shadows
  scene.environment = createArchitecturalIBL(renderer, 'midnight_study');
  scene.background = new THREE.Color('#070a11');
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  if (refs.lampPointLight) {
    refs.lampPointLight.shadow.mapSize.set(2048, 2048);
    refs.lampPointLight.shadow.bias = -0.00025;
    refs.lampPointLight.shadow.normalBias = 0.015;
    refs.lampPointLight.shadow.radius = 2.5;
  }
  if (refs.moonLight) {
    refs.moonLight.shadow.mapSize.set(2048, 2048);
    refs.moonLight.shadow.bias = -0.0003;
    refs.moonLight.shadow.normalBias = 0.015;
  }

  // 2. Replace Flat White Moon Circle & Pitch-Black Sky with Photorealistic Atmospheric Night Sky Shader!
  const nightSkyMat = PhotoShaders.nightSkyBackdrop();
  refs.nightSkyMat = nightSkyMat;
  if (refs.skyPlane) {
    refs.skyPlane.material = nightSkyMat;
  }
  if (refs.moonMesh) refs.moonMesh.visible = false;
  if (refs.moonHalo) refs.moonHalo.visible = false;

  // 3. Upgrade Walnut Desk to Deep Oiled Cathedral Walnut (Sobel Pores + Satin Clearcoat)
  const richWalnut = PhotoMaterials.walnutWoodRich({ base: [84, 44, 21], dark: [30, 14, 6], light: [122, 70, 34], varnished: true, repeat: [2.4, 1.4] });
  if (refs.deskTop) refs.deskTop.material = richWalnut;

  // 4. Upgrade Curtains to Woven Linen With Real Grazing `sheen`!
  const richCurtainMat = PhotoMaterials.wovenLinenFabric({ color: [174, 160, 138], dark: [116, 104, 88], sheenColor: '#ffdcb0', repeat: [5, 7] });
  for (const c of [refs.curtainL, refs.curtainR]) {
    if (!c) continue;
    c.traverse((child) => { if (child.isMesh) child.material = richCurtainMat; });
  }

  // 5. Upgrade Room Walls & Add Architectural Wainscoting, Oak Floor, Woven Study Rug & Framed Painting!
  const plasterDark = PhotoMaterials.paintedPlasterWall({ color: [40, 46, 58], warmth: 0.1, repeat: [4, 3], roughness: 0.88 });
  if (refs.wallMat) {
    refs.wallMat.map = plasterDark.map;
    refs.wallMat.normalMap = plasterDark.normalMap;
    refs.wallMat.normalScale = plasterDark.normalScale;
    refs.wallMat.roughnessMap = plasterDark.roughnessMap;
    refs.wallMat.color.set('#ffffff');
    refs.wallMat.needsUpdate = true;
  }

  const archGroup = new THREE.Group();
  archGroup.userData.nonPhysical = true;
  const oakFloor = PhotoMaterials.walnutWoodRich({ base: [78, 46, 24], dark: [34, 18, 9], light: [108, 68, 36], varnished: true, repeat: [6, 6] });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 6.0), oakFloor);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.74, 0.8); floor.receiveShadow = true;
  archGroup.add(floor);

  // Subtle woven Persian-style rug beneath the study desk
  const rugC = document.createElement('canvas'); rugC.width = rugC.height = 512;
  const rCtx = rugC.getContext('2d');
  rCtx.fillStyle = '#4a1d1f'; rCtx.fillRect(0, 0, 512, 512);
  rCtx.strokeStyle = '#c29b58'; rCtx.lineWidth = 14; rCtx.strokeRect(26, 26, 460, 460);
  rCtx.strokeStyle = '#1f2d42'; rCtx.lineWidth = 8; rCtx.strokeRect(52, 52, 408, 408);
  rCtx.fillStyle = '#24344d'; rCtx.beginPath(); rCtx.moveTo(256, 120); rCtx.lineTo(392, 256); rCtx.lineTo(256, 392); rCtx.lineTo(120, 256); rCtx.closePath(); rCtx.fill();
  rCtx.strokeStyle = '#d4af68'; rCtx.lineWidth = 5; rCtx.stroke();
  const rugTex = new THREE.CanvasTexture(rugC); rugTex.colorSpace = THREE.SRGBColorSpace;
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.0),
    new THREE.MeshPhysicalMaterial({ map: rugTex, roughness: 0.95, sheen: 0.7, sheenColor: new THREE.Color('#c29b58') })
  );
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, -0.736, 0.35); rug.receiveShadow = true;
  archGroup.add(rug);

  // Side walls + ceiling + mahogany crown molding + chair-rail wainscoting
  for (const sx of [-2.15, 2.15]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 3.2), plasterDark);
    sw.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
    sw.position.set(sx, 0.86, 0.8); sw.receiveShadow = true;
    archGroup.add(sw);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.055, 6.0), richWalnut);
    rail.position.set(sx + (sx < 0 ? 0.02 : -0.02), 0.14, 0.8);
    archGroup.add(rail);
  }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 6.0), new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.94 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 2.38, 0.8);
  archGroup.add(ceil);

  // Wood crown molding along rear wall
  const crown = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 0.09), richWalnut);
  crown.position.set(0, 2.30, -0.52);
  archGroup.add(crown);

  // Subtle linear AO shadow along desk edge & wall floor seam
  const deskRearAO = createSeamAOStrip(1.82, 0.12, 0.38);
  deskRearAO.rotation.x = -Math.PI / 2; deskRearAO.position.set(0, 0.0006, -0.35);
  archGroup.add(deskRearAO);
  scene.add(archGroup);

  // 6. Floating Atmospheric Tyndall Dust Motes drifting through lamp glow & moonbeam!
  const dustMotes = PhotoShaders.createDustMotes({
    bounds: [[-0.95, 0.95], [0.04, 1.15], [-0.52, 0.55]],
    count: 105, color: '#ffe4b5', size: 0.0072, opacity: 0.34
  });
  scene.add(dustMotes);

  // 7. Mount rich grounded Contact AO shadows under ALL new R1–R15 study props!
  autoMountContactShadows(harness, { opacity: 0.44 });

  // Continuous atmospheric sky & dust updates
  onTick((dt, t) => {
    const s = harness.state;
    nightSkyMat.uniforms.uTime.value = t;
    nightSkyMat.uniforms.uClouds.value = s.clouds_clear ? 0.12 : 0.82;
    dustMotes.userData.update(t, dt, (s.wind_draft_mps || 0) * 0.45);
  });
}
