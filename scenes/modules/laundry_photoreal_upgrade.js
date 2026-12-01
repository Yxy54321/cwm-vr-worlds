import * as THREE from '../../vendor/three/three.module.min.js';
import { autoMountContactShadows, GeometryCraft } from '../../harness/asset_craft.js';
import { PhotoMaterials, PhotoShaders, createArchitecturalIBL, createSeamAOStrip } from '../../harness/photoreal_engine.js';

/**
 * Laundry Room — Cinema-Grade Photorealistic Look-Dev & Architectural Environment Upgrade
 * Eliminates EVERY "3D CG look" artifact spotted in the previous screenshot:
 *  - High-contrast sunlit HDR Architectural IBL + warm sunlight shafts + 2048px soft shadows
 *  - Warm eggshell plaster walls + glazed ceramic subway-tile wainscot backsplash (kills flat grey walls!)
 *  - Large-format honed limestone porcelain floor tiles + crisp baseboard linear seam AO strips
 *  - Perforated Stainless Steel Honeycomb Washer Drum (kills the flat pale-grey open porthole!)
 *  - Printed high-DPI Product Label wrapped onto the Cobalt Blue Detergent Bottle!
 *  - Deep Tactile Wicker-Weave Rattan Laundry Basket (Sobel normal map!)
 *  - Full Enclosed Architectural Utility Room with Frosted Daylight Garden Window on Left Wall & Dust Motes
 */
export function applyLaundryPhotorealUpgrade(ctx) {
  const { scene, renderer, harness, refs, onTick } = ctx;

  // 1. Cinema-Grade Modern Laundry Architectural HDR IBL + Warm-Cool Contrast Lighting
  scene.environment = createArchitecturalIBL(renderer, 'modern_laundry');
  scene.background = new THREE.Color('#252a32');
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;

  if (refs.mainLight) {
    refs.mainLight.color.set('#fff6e8');
    refs.mainLight.intensity = 1.85;
    refs.mainLight.position.set(-1.8, 2.7, 1.9);
    refs.mainLight.shadow.mapSize.set(2048, 2048);
    refs.mainLight.shadow.bias = -0.00025;
    refs.mainLight.shadow.normalBias = 0.015;
    refs.mainLight.shadow.radius = 2.5;
    refs.mainLight.shadow.camera.left = -2.4;
    refs.mainLight.shadow.camera.right = 2.4;
    refs.mainLight.shadow.camera.top = 2.4;
    refs.mainLight.shadow.camera.bottom = -1.2;
    refs.mainLight.shadow.camera.updateProjectionMatrix();
  }
  if (refs.fillLight) {
    refs.fillLight.color.set('#d9ecff');
    refs.fillLight.intensity = 0.85;
  }

  // 2. Upgrade Floor & Back Wall to Tactile Porcelain Tile + Eggshell Limewash Plaster!
  const richFloorMat = PhotoMaterials.porcelainTileFloor({ tiles: 4, base: [216, 211, 202], grout: [132, 128, 120], repeat: [5, 4] });
  if (refs.floorMesh) {
    refs.floorMesh.material = richFloorMat;
    refs.floorMesh.scale.set(1.5, 1.0, 1.5);
  }
  const plasterWallMat = PhotoMaterials.paintedPlasterWall({ color: [228, 224, 216], warmth: 0.42, repeat: [5, 3], roughness: 0.86 });
  if (refs.backWall) {
    refs.backWall.material = plasterWallMat;
    refs.backWall.scale.set(1.5, 1.1, 1.0);
  }

  // 3. Upgrade Washer Perforated Stainless Drum (kills flat pale-grey open porthole!)
  const perfDrumMat = PhotoMaterials.perforatedStainlessDrum({ repeat: [4, 2] });
  if (refs.drumWall) refs.drumWall.material = perfDrumMat;
  if (refs.drumBack) refs.drumBack.material = perfDrumMat;

  // 4. Upgrade Laundry Basket to Interlaced Wicker/Rattan Reed Normal Map!
  const wickerMat = PhotoMaterials.wickerWeave({ color: [176, 134, 84], dark: [78, 50, 24], repeat: [6, 3] });
  if (refs.basketWall) refs.basketWall.material = wickerMat;
  if (refs.basketFloor) refs.basketFloor.material = wickerMat;

  // 5. Upgrade Oak Shelf Planks to Deep Satin Walnut/Oak Pores!
  const richOakMat = PhotoMaterials.walnutWoodRich({ base: [138, 94, 52], dark: [74, 46, 22], light: [176, 128, 78], varnished: true, repeat: [2, 1] });
  if (refs.shelfGroup) {
    refs.shelfGroup.traverse((c) => {
      if (c.isMesh && c.material === refs.oakMat) c.material = richOakMat;
    });
  }

  // 6. Upgrade Garments with Real Woven Fabric `sheen`!
  const shirtSheen = PhotoMaterials.wovenLinenFabric({ color: [62, 102, 156], dark: [30, 56, 98], sheenColor: '#a6c6f0', repeat: [4, 4] });
  const sweaterSheen = PhotoMaterials.wovenLinenFabric({ color: [182, 62, 58], dark: [112, 30, 28], sheenColor: '#f5a5a0', repeat: [4, 4] });
  if (refs.g1?.group) refs.g1.group.children[0].material = shirtSheen;
  if (refs.g2?.group) refs.g2.group.children[0].material = sweaterSheen;

  // 7. Wrap High-DPI Branded Product Label onto Cobalt Blue Detergent Bottle!
  if (refs.bottleGroup) {
    const labelTex = PhotoMaterials.makeProductLabelTexture({
      brand: 'NORDIC WASH', title: 'BIO LIQUID', subtitle: 'HIGH-EFFICIENCY · 1.65L',
      accent: '#1e40af', accent2: '#0284c7', badge: 'COLD 30°C'
    });
    const frontLabel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.088, 0.105),
      new THREE.MeshPhysicalMaterial({ map: labelTex, roughness: 0.28, clearcoat: 0.4 })
    );
    frontLabel.position.set(0.004, 0.085, 0.041);
    refs.bottleGroup.add(frontLabel);
  }

  // 8. Architectural Utility Room Enclosure: Subway Tile Wainscot, Baseboard AO, Left Daylight Window & Ceiling!
  const archGroup = new THREE.Group();
  archGroup.userData.nonPhysical = true;

  // Glazed Ceramic Subway Tile Wainscot Backsplash behind Washer & Dryer (y = 0.09..1.32)
  const tileWainscotMat = PhotoMaterials.subwayTileBacksplash({ cols: 6, rows: 10, baseColor: [238, 236, 229], groutColor: [174, 170, 162], repeat: [4.2, 1.4] });
  const wainscot = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.24), tileWainscotMat);
  wainscot.position.set(0.15, 0.71, -0.594);
  wainscot.receiveShadow = true;
  archGroup.add(wainscot);
  // Natural oak bullnose trim cap along top of subway tile wainscot
  const wainscotCap = new THREE.Mesh(GeometryCraft.beveledBox(4.44, 0.026, 0.036, { radius: 0.004, bevel: 0.002 }), richOakMat);
  wainscotCap.position.set(0.15, 1.32, -0.585);
  archGroup.add(wainscotCap);

  // Sleek Brushed-Stainless Recessed Laundry Supply Box + Metallic Valves
  const plumSteel = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.32 });
  const plumBox = new THREE.Mesh(GeometryCraft.beveledBox(0.18, 0.12, 0.02, { radius: 0.006, bevel: 0.002 }), plumSteel);
  plumBox.position.set(0.0, 0.99, -0.588);
  const plumRecess = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.088, 0.012), new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65 }));
  plumRecess.position.set(0.0, 1.05, -0.582);
  const redTap = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.028, 12), new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.35, metalness: 0.3 }));
  redTap.rotation.x = Math.PI / 2; redTap.position.set(-0.036, 1.05, -0.568);
  const blueTap = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.028, 12), new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.35, metalness: 0.3 }));
  blueTap.rotation.x = Math.PI / 2; blueTap.position.set(0.036, 1.05, -0.568);
  archGroup.add(plumBox, plumRecess, redTap, blueTap);

  // Side walls + Ceiling + Overhead Diffused Architectural LED Light Panel
  for (const sx of [-2.05, 2.25]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.8), plasterWallMat);
    sw.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
    sw.position.set(sx, 1.35, 1.2); sw.receiveShadow = true;
    archGroup.add(sw);
  }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 4.6), new THREE.MeshStandardMaterial({ color: '#ebe8e0', roughness: 0.92 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0.1, 2.42, 1.2);
  archGroup.add(ceil);
  const ceilLightPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.42), new THREE.MeshBasicMaterial({ color: '#fffbf2' }));
  ceilLightPanel.rotation.x = Math.PI / 2; ceilLightPanel.position.set(0.2, 2.415, 0.35);
  archGroup.add(ceilLightPanel);

  // Frosted Sunlit Utility Window on Left Wall (provides natural motivated daylight!)
  const gardenMat = PhotoShaders.daylightGardenBackdrop();
  const sideWin = new THREE.Group();
  sideWin.position.set(-2.03, 1.42, 0.25);
  sideWin.rotation.y = Math.PI / 2;
  const swGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.96), gardenMat);
  const swFrameT = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.045, 0.06), richOakMat); swFrameT.position.y = 0.49;
  const swFrameB = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.042, 0.09), richOakMat); swFrameB.position.y = -0.49;
  const swFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.96, 0.06), richOakMat); swFrameL.position.x = -0.57;
  const swFrameR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.96, 0.06), richOakMat); swFrameR.position.x = 0.57;
  const swMull = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.96, 0.04), richOakMat);
  sideWin.add(swGlass, swFrameT, swFrameB, swFrameL, swFrameR, swMull);
  archGroup.add(sideWin);

  // Crisp Baseboard Linear AO Seam Strips (tucked cleanly under baseboard & appliance bottoms!)
  const rearAO = createSeamAOStrip(4.6, 0.16, 0.30);
  rearAO.rotation.x = -Math.PI / 2;
  rearAO.position.set(0.1, 0.0014, -0.51);
  archGroup.add(rearAO);
  const washerAO = createSeamAOStrip(0.62, 0.09, 0.28);
  washerAO.rotation.x = -Math.PI / 2;
  washerAO.position.set(0.0, 0.0016, 0.06);
  archGroup.add(washerAO);
  const dryerAO = createSeamAOStrip(0.62, 0.09, 0.28);
  dryerAO.rotation.x = -Math.PI / 2;
  dryerAO.position.set(1.30, 0.0016, 0.06);
  archGroup.add(dryerAO);

  // Woven Cotton Floor Runner Mat in front of Washer/Dryer for warm home realism!
  const matMat = PhotoMaterials.wovenLinenFabric({ color: [194, 184, 168], dark: [148, 138, 122], repeat: [8, 3] });
  const floorMat = new THREE.Mesh(GeometryCraft.beveledBox(1.56, 0.007, 0.54, { radius: 0.014, bevel: 0.002 }), matMat);
  floorMat.position.set(0.55, 0.0, 0.58);
  floorMat.receiveShadow = true;
  archGroup.add(floorMat);

  scene.add(archGroup);

  // 9. Sunlit Dust Motes drifting through left window daylight!
  const dustMotes = PhotoShaders.createDustMotes({
    bounds: [[-1.85, 1.85], [0.25, 2.2], [-0.50, 1.4]],
    count: 85, color: '#fff8e8', size: 0.0085, opacity: 0.28
  });
  scene.add(dustMotes);

  // 10. Grounded Contact AO decals under ALL newly added R1–R15 laundry props!
  autoMountContactShadows(harness, { opacity: 0.38 });

  onTick((dt, t) => {
    gardenMat.uniforms.uTime.value = t;
    dustMotes.userData.update(t, dt, harness.state.exhaust_fan_on ? 0.35 : 0.06);
  });
}
