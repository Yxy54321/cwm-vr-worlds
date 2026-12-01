import * as THREE from '../../vendor/three/three.module.min.js';
import { autoMountContactShadows, GeometryCraft } from '../../harness/asset_craft.js';
import { PhotoMaterials, PhotoShaders, createArchitecturalIBL, createSeamAOStrip } from '../../harness/photoreal_engine.js';

/**
 * Kitchen Sink — Cinema-Grade Photorealistic Look-Dev & Architectural Environment Upgrade
 * Eliminates all "CG / 3D model" artifacts:
 *  - High-contrast sunlit HDR Architectural IBL + calibrated ACESFilmic lighting + 2048px soft shadows
 *  - Calacatta veined engineered quartz countertop (Sobel normal + clearcoat reflections!)
 *  - Handcrafted glazed ceramic subway tile backsplash + silicone caulk bead & linear seam AO
 *  - Enclosed realistic architectural kitchen room (side walls, upper cabinetry flanking sunlit window, oak floor, ceiling)
 *  - GLSL Fresnel ripple & caustic water surface inside stainless steel basin
 *  - Sculpted curved botanical basil leaves (replacing flat cutout almonds!)
 *  - Warm golden morning sunbeam & Tyndall floating dust motes + full grounded Contact AO
 */
export function applyKitchenPhotorealUpgrade(ctx) {
  const { scene, renderer, harness, refs, onTick } = ctx;

  // 1. Upgrade Environment IBL + Renderer Exposure & Shadow Quality
  scene.environment = createArchitecturalIBL(renderer, 'sunlit_kitchen');
  scene.background = new THREE.Color('#20242c');
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;

  if (refs.keyLight) {
    refs.keyLight.color.set('#fff5e4');
    refs.keyLight.intensity = 2.05;
    refs.keyLight.position.set(0.65, 2.15, 0.95);
    refs.keyLight.shadow.mapSize.set(2048, 2048);
    refs.keyLight.shadow.bias = -0.00025;
    refs.keyLight.shadow.normalBias = 0.014;
    refs.keyLight.shadow.radius = 2.5;
    refs.keyLight.shadow.camera.left = -1.4;
    refs.keyLight.shadow.camera.right = 1.4;
    refs.keyLight.shadow.camera.top = 1.4;
    refs.keyLight.shadow.camera.bottom = -1.2;
    refs.keyLight.shadow.camera.updateProjectionMatrix();
  }
  if (refs.rimLight) {
    refs.rimLight.color.set('#d8ebff');
    refs.rimLight.intensity = 0.95;
  }
  // Subtle warm window backlight bouncing daylight across brushed stainless & marble!
  const winBounce = new THREE.DirectionalLight('#fff2d6', 0.95);
  winBounce.position.set(-0.4, 1.4, -1.6);
  scene.add(winBounce);

  // 2. Upgrade Countertop & Splash Strip to Domain-Warped Calacatta Quartz (Sobel Normal + Clearcoat!)
  const quartzMat = PhotoMaterials.calacattaQuartz({ repeat: [2.2, 1.6], warmth: 0.55 });
  if (refs.counterSlab) refs.counterSlab.material = quartzMat;
  if (refs.splashStrip) refs.splashStrip.material = quartzMat;

  // 3. Upgrade Backsplash Wall to Handcrafted Glazed Ceramic Subway Tile with Recessed Matte Grout!
  const subwayMat = PhotoMaterials.subwayTileBacksplash({ cols: 5, rows: 9, baseColor: [242, 239, 232], groutColor: [176, 172, 164], repeat: [3.2, 1.5] });
  if (refs.backWall) {
    refs.backWall.material = subwayMat;
    refs.backWall.scale.set(1.8, 1.3, 1.0);
  }
  // Clean linear seam AO strips along counter-backsplash & upper-cabinet underside
  const counterSeamAO = createSeamAOStrip(1.56, 0.11, 0.34);
  counterSeamAO.rotation.x = -Math.PI / 2;
  counterSeamAO.position.set(0, 0.0012, -0.37);
  scene.add(counterSeamAO);

  // 4. Full Enclosed Architectural Kitchen Room (Upper Flanking Cabinets, Plastered Side Walls, Oak Floor, Ceiling!)
  const archGroup = new THREE.Group();
  archGroup.userData.nonPhysical = true;
  const plasterWall = PhotoMaterials.paintedPlasterWall({ color: [232, 228, 220], warmth: 0.45, repeat: [4, 3] });
  const oakFloorMat = PhotoMaterials.walnutWoodRich({ base: [152, 114, 72], dark: [92, 64, 36], light: [188, 146, 98], varnished: true, repeat: [5, 5] });
  const upperCabMat = PhotoMaterials.paintedPlasterWall({ color: [236, 234, 228], roughness: 0.44, repeat: [2, 2] });
  const brassPullMat = new THREE.MeshStandardMaterial({ color: '#c8a352', metalness: 0.92, roughness: 0.22 });

  // Kitchen floor at y = -0.88 (matches Quest local-floor level & under-sink cabinets!)
  const kitchenFloor = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 5.5), oakFloorMat);
  kitchenFloor.rotation.x = -Math.PI / 2;
  kitchenFloor.position.set(0, -0.88, 0.9);
  kitchenFloor.receiveShadow = true;
  archGroup.add(kitchenFloor);

  // Extended rear architectural wall + left/right walls + ceiling
  const rearUpperWall = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 3.2), plasterWall);
  rearUpperWall.position.set(0, 0.72, -0.49);
  rearUpperWall.receiveShadow = true;
  archGroup.add(rearUpperWall);

  for (const sx of [-1.95, 1.95]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 3.2), plasterWall);
    sw.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
    sw.position.set(sx, 0.72, 1.0);
    sw.receiveShadow = true;
    archGroup.add(sw);
    // Floor baseboard seam AO
    const bAO = createSeamAOStrip(5.0, 0.16, 0.28);
    bAO.rotation.x = -Math.PI / 2;
    bAO.rotation.z = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
    bAO.position.set(sx + (sx < 0 ? 0.08 : -0.08), -0.878, 1.0);
    archGroup.add(bAO);
  }
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 5.5), new THREE.MeshStandardMaterial({ color: '#edeae3', roughness: 0.92 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 2.15, 0.9);
  archGroup.add(ceiling);

  // Upper Shaker Kitchen Cabinets flanking the sunlit window (left & right!)
  for (const cx of [-0.94, 0.94]) {
    const uCab = new THREE.Mesh(GeometryCraft.beveledBox(0.86, 0.78, 0.34, { radius: 0.006, bevel: 0.003 }), upperCabMat);
    uCab.position.set(cx, 0.46, -0.28);
    uCab.castShadow = true; uCab.receiveShadow = true;
    archGroup.add(uCab);
    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.66, 0.006), new THREE.MeshStandardMaterial({ color: '#e2dfd7', roughness: 0.5 }));
    doorTrim.position.set(cx, 0.85, -0.108);
    archGroup.add(doorTrim);
    const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.14, 10), brassPullMat);
    pull.position.set(cx + (cx < 0 ? 0.34 : -0.34), 0.62, -0.09);
    archGroup.add(pull);
  }
  // Upper wood crown valance spanning across window top
  const valance = new THREE.Mesh(GeometryCraft.beveledBox(1.06, 0.14, 0.34, { radius: 0.004, bevel: 0.002 }), upperCabMat);
  valance.position.set(0, 0.92, -0.28);
  archGroup.add(valance);

  // Stainless Wall Utensil Rail with Hanging Whisk & Wooden Spoon on Left Backsplash!
  const railBar = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.38, 12), new THREE.MeshStandardMaterial({ color: '#cfd6de', metalness: 0.94, roughness: 0.18 }));
  railBar.rotation.z = Math.PI / 2;
  railBar.position.set(-0.66, 0.38, -0.415);
  archGroup.add(railBar);
  const woodSpoon = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 0.18, 10), PhotoMaterials.walnutWoodRich({ repeat: [1, 1] }));
  woodSpoon.position.set(-0.74, 0.28, -0.412);
  const spoonHead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), woodSpoon.material);
  spoonHead.scale.set(0.85, 1.25, 0.35); spoonHead.position.set(-0.74, 0.18, -0.412);
  archGroup.add(woodSpoon, spoonHead);
  scene.add(archGroup);

  // 5. Upgrade Sink Water Surface to Realistic GLSL Fresnel Ripple & Caustic Water Shader!
  const waterShaderMat = PhotoShaders.realisticWater({ shallowColor: '#77c2da', deepColor: '#1b4f66', foamColor: '#f6fbfe' });
  if (refs.waterSurface) {
    refs.waterSurface.material = waterShaderMat;
  }

  // 6. Upgrade Potted Plant Leaves from Flat Dark Cutouts to Lush Curved Veined Botanical Foliage!
  if (refs.plantGroup) {
    // Hide old dark un-normalized ShapeGeometry flat leaves so ONLY our curved veined botanical foliage shows!
    refs.plantGroup.traverse((child) => {
      if (child.isMesh && child.geometry?.type === 'ShapeGeometry') child.visible = false;
    });
    const { geo: leafGeo, mat: leafMat } = PhotoMaterials.createBotanicalLeafMesh({ length: 0.088, width: 0.048, color: '#2f6d2c', veinColor: '#69a851', curl: 0.34 });
    const lushCanopy = new THREE.Group();
    lushCanopy.position.set(0, 0.125, 0);
    for (let i = 0; i < 22; i++) {
      const a = i * 2.39996; // Golden phyllotaxis angle!
      const tier = Math.floor(i / 6);
      const r = 0.015 + (i % 6) * 0.0085;
      const lf = new THREE.Mesh(leafGeo, leafMat);
      lf.position.set(Math.cos(a) * r, tier * 0.032 + Math.random() * 0.015, Math.sin(a) * r);
      lf.rotation.set(0.35 + (i % 4) * 0.22, a, (Math.random() - 0.5) * 0.25);
      const sc = 0.72 + (1 - tier * 0.14) * 0.45;
      lf.scale.setScalar(sc);
      lf.castShadow = true;
      lushCanopy.add(lf);
    }
    refs.plantGroup.add(lushCanopy);
  }

  // 7. Gentle Morning Sunbeam Dust Motes drifting above sink!
  const dustMotes = PhotoShaders.createDustMotes({
    bounds: [[-0.85, 0.85], [0.05, 0.92], [-0.42, 0.48]],
    count: 75, color: '#fff4da', size: 0.0065, opacity: 0.30
  });
  scene.add(dustMotes);

  // 8. Auto-mount crisp Contact AO decals beneath ALL new R1–R15 kitchen props!
  autoMountContactShadows(harness, { opacity: 0.38 });

  // Continuous shader updates
  onTick((dt, t) => {
    const s = harness.state;
    waterShaderMat.uniforms.uTime.value = t;
    waterShaderMat.uniforms.uFoam.value = Math.min(1.0, (s.foam_volume || 0) * 1.15);
    waterShaderMat.uniforms.uRipple.value = Math.min(1.4, 0.22 + (s.faucet_flow_actual || 0) * 1.1 + (s.disposal_on ? 0.6 : 0));
    waterShaderMat.uniforms.uTurbidity.value = Math.min(0.8, (1.0 - (s.plate_grease || 0)) * 0.35);
    dustMotes.userData.update(t, dt, s.window_open ? 0.45 : 0.05);
  });
}
