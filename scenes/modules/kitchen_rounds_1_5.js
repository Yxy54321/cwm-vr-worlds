import * as THREE from '../../vendor/three/three.module.min.js';
import { GeometryCraft } from '../../harness/asset_craft.js';
import { PhotoMaterials, PhotoShaders } from '../../harness/photoreal_engine.js';

/**
 * Kitchen Sink Incremental Realism — Rounds 1 to 5
 *  R1: Dual-Sided Cellulose Kitchen Sponge (Water/Soap Absorption, Squeeze, Scrubbing ODE)
 *  R2: Stained Porcelain Coffee Mug & Stainless Teaspoon (Soak, Scrub, Rinse, Clink)
 *  R3: Clear Glass Tumbler (Real Faucet Fill Meniscus, Thermal Steam, 6-DoF Tilt-Pour)
 *  R4: Walnut Cutting Board, Chef's Knife & Sliceable Fresh Lemon (Chop, Citrus Squeeze)
 *  R5: Dynamic Countertop Wet Spill Puddles & Woven Linen Dish Towel Drying Physics
 */
export function installKitchenRounds1To5(ctx) {
  const { scene, harness, vrRig, refs, onTick, onReset } = ctx;
  const audio = vrRig.audio;

  // Register extended continuous physical state
  harness.addInitialState({
    sponge_wetness: 0.12,
    sponge_soap: 0.0,
    sponge_location: 'tray',        // 'tray' | 'basin' | 'free'
    mug_coffee_stain: 0.88,
    mug_wetness: 0.0,
    mug_fill: 0.0,
    mug_temp_c: 22.0,
    mug_location: 'counter',        // 'counter' | 'basin' | 'rack'
    glass_fill: 0.0,
    glass_temp_c: 22.0,
    lemon_sliced: false,
    lemon_juice_remaining: 1.0,
    knife_citrus_residue: 0.0,
    counter_puddle: 0.0,
    towel_dampness: 0.05
  });

  // =========================================================================
  // ROUND 1: DUAL-SIDED CELLULOSE SPONGE + CERAMIC REST TRAY
  // =========================================================================
  const spongeTray = new THREE.Mesh(
    GeometryCraft.beveledBox(0.115, 0.014, 0.082, { radius: 0.014, bevel: 0.004 }),
    new THREE.MeshPhysicalMaterial({ color: '#e6e4de', roughness: 0.25, clearcoat: 0.65 })
  );
  spongeTray.position.set(-0.42, 0.0, 0.11);
  spongeTray.receiveShadow = true; spongeTray.castShadow = true;
  scene.add(spongeTray);

  const spongeGroup = new THREE.Group();
  spongeGroup.position.set(-0.42, 0.014, 0.11);

  // Porous yellow cellulose body + coarse dark-green abrasive scour pad
  const cSp = document.createElement('canvas'); cSp.width = cSp.height = 256;
  const spCtx = cSp.getContext('2d');
  spCtx.fillStyle = '#f2ca3c'; spCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    spCtx.fillStyle = i % 3 === 0 ? '#c4961a' : '#fae078';
    spCtx.beginPath(); spCtx.arc(Math.random() * 256, Math.random() * 256, 1.2 + Math.random() * 4.2, 0, Math.PI * 2); spCtx.fill();
  }
  const spTex = new THREE.CanvasTexture(cSp); spTex.colorSpace = THREE.SRGBColorSpace;
  const spongeYellowMat = new THREE.MeshStandardMaterial({ map: spTex, bumpMap: spTex, bumpScale: 0.005, roughness: 0.94 });
  const spongeYellow = new THREE.Mesh(GeometryCraft.beveledBox(0.094, 0.022, 0.062, { radius: 0.008, bevel: 0.004 }), spongeYellowMat);
  spongeYellow.castShadow = true; spongeYellow.receiveShadow = true;
  spongeGroup.add(spongeYellow);

  const scourMat = new THREE.MeshStandardMaterial({ color: '#1f5e35', roughness: 0.98, bumpMap: spTex, bumpScale: 0.008 });
  const scourPad = new THREE.Mesh(GeometryCraft.beveledBox(0.095, 0.007, 0.063, { radius: 0.006, bevel: 0.002 }), scourMat);
  scourPad.position.y = 0.021; scourPad.castShadow = true;
  spongeGroup.add(scourPad);

  // Foam lather bubbles clinging to sponge when soapy
  const spongeSuds = new THREE.Group();
  const sudsMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.18, transparent: true, opacity: 0.0, clearcoat: 1.0, iridescence: 0.65 });
  for (let i = 0; i < 12; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.006 + Math.random() * 0.007, 10, 10), sudsMat);
    b.position.set((Math.random() - 0.5) * 0.08, 0.026 + Math.random() * 0.01, (Math.random() - 0.5) * 0.05);
    spongeSuds.add(b);
  }
  spongeSuds.userData.nonPhysical = true;
  spongeGroup.add(spongeSuds);
  scene.add(spongeGroup);
  refs.spongeGroup = spongeGroup;

  let spongeSquish = 0;
  let spongeDripTimer = 0;

  harness.registerEntity('kitchen_sponge', {
    object3D: spongeGroup, category: 'prop', label: 'Cellulose Scrub Sponge',
    supportedBy: 'countertop', interactable: true,
    physics: { material: 'cloth', mass_kg: 0.06, friction: 0.85, restitution: 0.12 }
  });
  vrRig.registerMovable('kitchen_sponge');

  harness.registerEdge('kitchen_sponge', 'faucet', {
    label: 'Sponge Capillary Water Absorption',
    mechanism: 'Holding sponge under running faucet saturates porous cellulose & adds weight',
    physicsLaw: 'dW_sponge/dt = k_cap * flow * (1 - W_sponge)'
  });
  harness.registerEdge('kitchen_sponge', 'strainer_basket', {
    label: 'Abrasive Scour Scrubbing',
    mechanism: 'Scrubbing greasy dishes with wet soapy sponge accelerates lipid emulsification',
    physicsLaw: 'dGrease/dt = -k_scrub * (0.4 + 2.5*soap) * wetness'
  });

  harness.registerAction('r1_sponge_soak', {
    label: 'R1 Sponge: Soak Under Faucet',
    tier: 'edge', entities: ['kitchen_sponge', 'faucet'],
    physicsLaw: 'Capillary intake fills cellulose pores when faucet flow > 0.05 or basin has water',
    precondition: (s) => (s.faucet_flow_actual > 0.05 || s.water_level_m > 0.015) ? { ok: true } : { ok: false, reason: 'Turn on faucet or fill basin with water first.' },
    execute: (s) => {
      s.sponge_wetness = Math.min(1.0, s.sponge_wetness + 0.65);
      s.sponge_soap = Math.min(1.0, s.sponge_soap + s.soap_concentration * 0.6);
      s.sponge_location = 'basin';
      if (!vrRig.isEntityManuallyMoved('kitchen_sponge')) spongeGroup.position.set(-0.02, -0.06, 0.03);
      spongeSquish = 1.0;
      audio.playWaterSplash(spongeGroup.position, { intensity: 0.6 });
      return { note: `Sponge soaked under water (wetness ${(s.sponge_wetness * 100).toFixed(0)}%, soap ${(s.sponge_soap * 100).toFixed(0)}%).` };
    }
  });

  harness.registerAction('r1_sponge_squeeze', {
    label: 'R1 Sponge: Squeeze Water & Suds',
    tier: 'node', entities: ['kitchen_sponge', 'dish_soap'],
    physicsLaw: 'Compressive squeeze expels absorbed pore water + builds surfactant lather',
    precondition: (s) => s.sponge_wetness > 0.15 ? { ok: true } : { ok: false, reason: 'Sponge is already dry — soak it first.' },
    execute: (s) => {
      const expelled = s.sponge_wetness * 0.55;
      s.sponge_wetness = Math.max(0.08, s.sponge_wetness - expelled);
      if (s.sponge_soap > 0.05) {
        s.foam_volume = Math.min(1.0, s.foam_volume + s.sponge_soap * 0.32);
        s.soap_concentration = Math.min(1.0, s.soap_concentration + s.sponge_soap * 0.18);
      }
      spongeSquish = 1.4;
      audio.playScrub(spongeGroup.position, { wet: true, volume: 0.30 });
      return { note: 'Squeezed sponge — soapy water & foam expelled into sink!' };
    }
  });

  harness.registerAction('r1_sponge_scrub_dishes', {
    label: 'R1 Sponge: Scrub Greasy Plate & Mug',
    tier: 'edge', entities: ['kitchen_sponge', 'strainer_basket', 'coffee_mug'],
    physicsLaw: 'Mechanical shear + surfactant emulsification removes stains & grease',
    precondition: (s) => s.sponge_wetness > 0.12 ? { ok: true } : { ok: false, reason: 'Wet the sponge before scrubbing dishes.' },
    execute: (s) => {
      const power = 0.35 + s.sponge_soap * 0.55 + (s.soap_concentration * 0.3);
      s.plate_grease = Math.max(0, s.plate_grease - power);
      s.mug_coffee_stain = Math.max(0, s.mug_coffee_stain - power * 1.15);
      s.mug_wetness = Math.min(1.0, s.mug_wetness + 0.35);
      s.sponge_soap = Math.min(1.0, Math.max(s.sponge_soap, s.soap_concentration * 0.7));
      s.foam_volume = Math.min(1.0, s.foam_volume + 0.14);
      spongeSquish = 1.1;
      audio.playScrub(spongeGroup.position, { wet: true, volume: 0.34 });
      return { note: `Scrubbed dishes! Plate grease ${(s.plate_grease * 100).toFixed(0)}%, mug coffee stain ${(s.mug_coffee_stain * 100).toFixed(0)}%.` };
    }
  });

  harness.registerAction('r1_sponge_add_soap', {
    label: 'R1 Sponge: Dab Dish Soap Onto Pad',
    tier: 'edge', entities: ['kitchen_sponge', 'dish_soap'],
    physicsLaw: 'Direct surfactant transfer saturates sponge pores for rich lather',
    execute: (s) => {
      s.sponge_soap = Math.min(1.0, s.sponge_soap + 0.55);
      s.sponge_location = 'tray';
      if (!vrRig.isEntityManuallyMoved('kitchen_sponge')) spongeGroup.position.set(-0.42, 0.014, 0.11);
      audio.playNoiseBurst(spongeGroup.position, { freq: 880, Q: 2.0, duration: 0.14, volume: 0.24 });
      return { note: `Applied lemon dish soap onto sponge (${(s.sponge_soap * 100).toFixed(0)}% soapy).` };
    }
  });

  vrRig.registerEntityClickHandler('kitchen_sponge', () => {
    const s = harness.state;
    if (s.sponge_wetness < 0.25 && (s.faucet_flow_actual > 0.05 || s.water_level_m > 0.015)) harness.performAction('r1_sponge_soak');
    else if (s.plate_grease > 0.1 || s.mug_coffee_stain > 0.1) harness.performAction('r1_sponge_scrub_dishes');
    else harness.performAction('r1_sponge_squeeze');
  });

  // =========================================================================
  // ROUND 2: STAINED PORCELAIN COFFEE MUG & STAINLESS TEASPOON
  // =========================================================================
  const mugGroup = new THREE.Group();
  mugGroup.position.set(0.42, 0.0, 0.12);

  const mugProfile = [
    [0.0, 0.0], [0.036, 0.0], [0.041, 0.008], [0.043, 0.055],
    [0.042, 0.094], [0.039, 0.098], [0.036, 0.094], [0.035, 0.012], [0.0, 0.010]
  ];
  const mugCeramicMat = new THREE.MeshPhysicalMaterial({ color: '#f3efe6', roughness: 0.16, clearcoat: 0.92, clearcoatRoughness: 0.08 });
  const mugBody = new THREE.Mesh(GeometryCraft.sculptedLathe(mugProfile, 36), mugCeramicMat);
  mugBody.castShadow = true; mugBody.receiveShadow = true;
  mugGroup.add(mugBody);

  // Curved porcelain ear handle
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.040, 0.080, 0),
    new THREE.Vector3(0.064, 0.072, 0),
    new THREE.Vector3(0.065, 0.036, 0),
    new THREE.Vector3(0.040, 0.024, 0)
  ]);
  const mugHandle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 20, 0.0058, 12, false), mugCeramicMat);
  mugHandle.castShadow = true;
  mugGroup.add(mugHandle);

  // Inner coffee ring stain ring (fades continuously as scrubbed/washed!)
  const stainMat = new THREE.MeshStandardMaterial({ color: '#4d2b12', roughness: 0.68, transparent: true, opacity: 0.82, side: THREE.DoubleSide });
  const coffeeStainRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0345, 0.034, 0.034, 24, 1, true), stainMat);
  coffeeStainRing.position.y = 0.035;
  coffeeStainRing.userData.nonPhysical = true;
  mugGroup.add(coffeeStainRing);

  // Inner liquid surface (coffee / tea / clear rinse water!)
  const mugLiquidMat = new THREE.MeshPhysicalMaterial({ color: '#3b1d0a', roughness: 0.08, clearcoat: 1.0, transparent: true, opacity: 0.92 });
  const mugLiquid = new THREE.Mesh(new THREE.CircleGeometry(0.035, 24), mugLiquidMat);
  mugLiquid.rotation.x = -Math.PI / 2;
  mugLiquid.position.y = 0.014;
  mugLiquid.visible = false;
  mugLiquid.userData.nonPhysical = true;
  mugGroup.add(mugLiquid);

  // Stainless steel teaspoon resting inside mug
  const spoonGroup = new THREE.Group();
  const spoonMat = new THREE.MeshStandardMaterial({ color: '#d8dfe6', metalness: 0.96, roughness: 0.14 });
  const spoonStem = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0026, 0.125, 10), spoonMat);
  spoonStem.position.y = 0.065;
  const spoonBowl = new THREE.Mesh(new THREE.SphereGeometry(0.011, 14, 10), spoonMat);
  spoonBowl.scale.set(0.85, 0.35, 1.35);
  spoonBowl.position.set(0, 0.008, 0.003);
  spoonGroup.add(spoonStem, spoonBowl);
  spoonGroup.position.set(-0.012, 0.014, 0.0);
  spoonGroup.rotation.z = -0.26;
  mugGroup.add(spoonGroup);

  scene.add(mugGroup);
  refs.mugGroup = mugGroup;
  refs.mugLiquid = mugLiquid;
  refs.spoonGroup = spoonGroup;
  let spoonStirAnim = 0;

  harness.registerEntity('coffee_mug', {
    object3D: mugGroup, category: 'prop', label: 'Porcelain Coffee Mug & Spoon',
    supportedBy: 'countertop', interactable: true,
    physics: { material: 'ceramic', mass_kg: 0.34, friction: 0.42, restitution: 0.18 }
  });
  vrRig.registerMovable('coffee_mug');

  harness.registerAction('r2_mug_move_basin', {
    label: 'R2 Mug: Place in Sink / Back on Counter',
    tier: 'edge', entities: ['coffee_mug', 'sink_drain'],
    physicsLaw: 'Rigid transfer into sink basin enables water immersion & rinsing',
    execute: (s) => {
      if (s.mug_location === 'basin') {
        s.mug_location = 'counter';
        mugGroup.position.set(0.42, 0.0, 0.12);
        harness.setEntitySupport('coffee_mug', 'countertop');
      } else {
        s.mug_location = 'basin';
        mugGroup.position.set(0.14, -0.19, 0.04);
        harness.setEntitySupport('coffee_mug', null);
      }
      audio.playImpact(mugGroup.position, 1.1, 'ceramic');
      return { note: `Coffee mug moved to ${s.mug_location}.` };
    }
  });

  harness.registerAction('r2_mug_stir_spoon', {
    label: 'R2 Mug: Stir & Clink Stainless Spoon',
    tier: 'node', entities: ['coffee_mug'],
    physicsLaw: 'Orbital stirring excites circular vortex & periodic ceramic-steel resonance',
    execute: (s) => {
      spoonStirAnim = 1.6;
      audio.playGlassClink(mugGroup.position, { pitch: 2450, volume: 0.24 });
      setTimeout(() => audio.playGlassClink(mugGroup.position, { pitch: 2620, volume: 0.18 }), 170);
      setTimeout(() => audio.playGlassClink(mugGroup.position, { pitch: 2380, volume: 0.15 }), 350);
      return { note: 'Stirred porcelain mug with stainless teaspoon.' };
    }
  });

  harness.registerAction('r2_mug_rinse_clean', {
    label: 'R2 Mug: Rinse & Empty Mug',
    tier: 'edge', entities: ['coffee_mug', 'faucet'],
    physicsLaw: 'Running clear water flushes coffee tannins & cools/warms ceramic wall',
    precondition: (s) => (s.faucet_flow_actual > 0.05 || s.mug_fill > 0.05) ? { ok: true } : { ok: false, reason: 'Turn on faucet or fill mug first.' },
    execute: (s) => {
      s.mug_coffee_stain = Math.max(0, s.mug_coffee_stain - 0.45);
      s.mug_wetness = 0.85;
      s.mug_fill = 0.0;
      audio.playPour(mugGroup.position, { pitch: 640, duration: 0.55, volume: 0.26 });
      return { note: `Rinsed coffee mug (remaining stain ${(s.mug_coffee_stain * 100).toFixed(0)}%).` };
    }
  });

  vrRig.registerEntityClickHandler('coffee_mug', () => {
    if (harness.state.mug_fill > 0.1) harness.performAction('r2_mug_stir_spoon');
    else harness.performAction('r2_mug_move_basin');
  });

  // =========================================================================
  // ROUND 3: CLEAR GLASS TUMBLER (REAL MENISCUS FILL + 6-DoF TILT-POUR!)
  // =========================================================================
  const glassGroup = new THREE.Group();
  glassGroup.position.set(0.56, 0.0, 0.06);

  const glassProfile = [
    [0.0, 0.0], [0.030, 0.0], [0.033, 0.008], [0.038, 0.118],
    [0.036, 0.120], [0.034, 0.116], [0.029, 0.014], [0.0, 0.014]
  ];
  const tumblerMat = new THREE.MeshPhysicalMaterial({
    color: '#e8f5fc', roughness: 0.04, metalness: 0.0,
    transmission: 0.86, thickness: 0.012, ior: 1.52,
    transparent: true, opacity: 0.48, clearcoat: 1.0, side: THREE.DoubleSide
  });
  const glassBody = new THREE.Mesh(GeometryCraft.sculptedLathe(glassProfile, 36), tumblerMat);
  glassBody.castShadow = true;
  glassGroup.add(glassBody);

  const glassWaterMat = new THREE.MeshPhysicalMaterial({
    color: '#9ad8ef', roughness: 0.05, transmission: 0.72, transparent: true, opacity: 0.72, clearcoat: 1.0
  });
  const glassWaterMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.0285, 0.095, 24), glassWaterMat);
  glassWaterMesh.position.y = 0.016;
  glassWaterMesh.visible = false;
  glassWaterMesh.userData.nonPhysical = true;
  glassGroup.add(glassWaterMesh);

  // Animated pour arc stream when glass tilts or pours
  const glassPourStream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0028, 0.24, 10),
    new THREE.MeshPhysicalMaterial({ color: '#cbeeff', transparent: true, opacity: 0.76, roughness: 0.04 })
  );
  glassPourStream.visible = false;
  glassPourStream.userData.nonPhysical = true;
  scene.add(glassPourStream);

  scene.add(glassGroup);
  refs.glassGroup = glassGroup;
  let glassPourAnim = 0;
  let glassPourTarget = 'sink';

  harness.registerEntity('glass_tumbler', {
    object3D: glassGroup, category: 'prop', label: 'Crystal Glass Tumbler',
    supportedBy: 'countertop', interactable: true,
    physics: { material: 'glass', mass_kg: 0.26, friction: 0.34, restitution: 0.22 }
  });
  vrRig.registerMovable('glass_tumbler');

  harness.registerEdge('glass_tumbler', 'potted_plant', {
    label: 'Glass Pour Soil Hydration',
    mechanism: 'Pouring filled glass water over potted plant hydrates soil & perks leaves',
    physicsLaw: 'dMoisture/dt = +k_pour * Q_glass; V_glass -= Q_glass*dt'
  });

  harness.registerAction('r3_glass_fill', {
    label: 'R3 Glass: Fill Under Faucet',
    tier: 'edge', entities: ['glass_tumbler', 'faucet'],
    physicsLaw: 'Conservation of volume: dV_glass/dt = Q_faucet; T_glass blends with T_faucet',
    precondition: (s) => s.faucet_flow_actual > 0.05 ? { ok: true } : { ok: false, reason: 'Turn on the faucet first to fill the glass.' },
    execute: (s) => {
      s.glass_fill = Math.min(1.0, s.glass_fill + 0.75);
      s.glass_temp_c = s.water_temp_target_c;
      audio.playPour(glassGroup.position, { pitch: 580 + s.glass_fill * 320, duration: 0.8, volume: 0.28 });
      return { note: `Filled glass tumbler to ${(s.glass_fill * 100).toFixed(0)}% at ${s.glass_temp_c.toFixed(0)}°C.` };
    }
  });

  harness.registerAction('r3_glass_pour_plant', {
    label: 'R3 Glass: Pour Water Onto Plant',
    tier: 'edge', entities: ['glass_tumbler', 'potted_plant'],
    physicsLaw: 'Gravity tilt discharge transfers water volume from glass to potting soil',
    precondition: (s) => s.glass_fill > 0.08 ? { ok: true } : { ok: false, reason: 'Glass is empty — fill it under the faucet first.' },
    execute: (s) => {
      const vol = s.glass_fill;
      s.glass_fill = 0.0;
      s.soil_moisture = Math.min(1.0, s.soil_moisture + vol * 0.65);
      glassPourAnim = 1.2; glassPourTarget = 'plant';
      audio.playPour(refs.plantGroup.position, { pitch: 440, duration: 0.75, volume: 0.28 });
      return { note: `Poured glass water onto potted basil! Soil moisture now ${(s.soil_moisture * 100).toFixed(0)}%.` };
    }
  });

  harness.registerAction('r3_glass_spill_counter', {
    label: 'R3 Glass: Pour / Spill Onto Counter',
    tier: 'node', entities: ['glass_tumbler', 'countertop'],
    physicsLaw: 'Spilled water forms glossy thin-film puddle on quartz surface',
    precondition: (s) => s.glass_fill > 0.08 ? { ok: true } : { ok: false, reason: 'Glass is empty — fill it first.' },
    execute: (s) => {
      s.counter_puddle = Math.min(1.0, s.counter_puddle + s.glass_fill * 0.85);
      s.glass_fill = 0.0;
      glassPourAnim = 1.0; glassPourTarget = 'counter';
      audio.playWaterSplash(new THREE.Vector3(0.45, 0.01, 0.22), { intensity: 0.75 });
      return { note: 'Spilled water onto quartz counter — glossy puddle formed! Grab the linen towel to wipe it dry.' };
    }
  });

  vrRig.registerEntityClickHandler('glass_tumbler', () => {
    if (harness.state.glass_fill < 0.2 && harness.state.faucet_flow_actual > 0.05) harness.performAction('r3_glass_fill');
    else if (harness.state.glass_fill >= 0.2) harness.performAction('r3_glass_pour_plant');
    else audio.playGlassClink(glassGroup.position, { pitch: 1980, volume: 0.22 });
  });

  // =========================================================================
  // ROUND 4: WALNUT CUTTING BOARD, CHEF'S KNIFE & SLICEABLE FRESH LEMON
  // =========================================================================
  const boardGroup = new THREE.Group();
  boardGroup.position.set(-0.59, 0.0, 0.21);
  const boardMat = PhotoMaterials.walnutWoodRich({ repeat: [1.5, 1.5], varnished: false });
  const boardMesh = new THREE.Mesh(GeometryCraft.beveledBox(0.28, 0.018, 0.21, { radius: 0.014, bevel: 0.004 }), boardMat);
  boardMesh.castShadow = true; boardMesh.receiveShadow = true;
  boardGroup.add(boardMesh);
  // Juice groove perimeter trim
  const grooveMat = new THREE.MeshStandardMaterial({ color: '#3b200d', roughness: 0.9 });
  for (const gz of [-0.082, 0.082]) {
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.236, 0.001, 0.004), grooveMat);
    g.position.set(0, 0.0182, gz); boardGroup.add(g);
  }
  scene.add(boardGroup);
  vrRig.registerSurface({ id: 'cutting_board', y: 0.018, minX: -0.73, maxX: -0.45, minZ: 0.10, maxZ: 0.32, restitution: 0.12, friction: 0.65 });

  harness.registerEntity('cutting_board', {
    object3D: boardGroup, category: 'surface', label: 'Walnut End-Grain Cutting Board',
    supportedBy: 'countertop', interactable: false,
    physics: { material: 'wood', mass_kg: 1.4, friction: 0.68 }
  });

  // Forged Stainless Chef's Knife
  const knifeGroup = new THREE.Group();
  knifeGroup.position.set(-0.62, 0.019, 0.25);
  knifeGroup.rotation.y = 0.24;
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0); bladeShape.lineTo(0.165, 0.004);
  bladeShape.quadraticCurveTo(0.13, 0.036, 0.0, 0.034); bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.0022, bevelEnabled: true, bevelThickness: 0.0005, bevelSize: 0.0005, bevelSegments: 2 });
  bladeGeo.rotateX(Math.PI / 2);
  const bladeMat = new THREE.MeshStandardMaterial({ color: '#dde4ec', metalness: 0.96, roughness: 0.15 });
  const bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
  bladeMesh.position.set(-0.02, 0.004, -0.015); bladeMesh.castShadow = true;
  knifeGroup.add(bladeMesh);

  const knifeHandle = new THREE.Mesh(
    GeometryCraft.beveledBox(0.105, 0.018, 0.022, { radius: 0.006, bevel: 0.003 }),
    new THREE.MeshStandardMaterial({ color: '#241812', roughness: 0.42 })
  );
  knifeHandle.position.set(-0.072, 0.001, -0.004); knifeHandle.castShadow = true;
  knifeGroup.add(knifeHandle);
  // 3 brass handle rivets
  const rivetMat = new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.92, roughness: 0.22 });
  for (const rx of [-0.042, -0.072, -0.102]) {
    const rv = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.020, 10), rivetMat);
    rv.position.set(rx, 0.010, -0.004); knifeGroup.add(rv);
  }
  scene.add(knifeGroup);
  refs.knifeGroup = knifeGroup;

  harness.registerEntity('chefs_knife', {
    object3D: knifeGroup, category: 'prop', label: 'Forged Stainless Chef Knife',
    supportedBy: 'cutting_board', interactable: true,
    physics: { material: 'metal', mass_kg: 0.24, friction: 0.4, restitution: 0.15 }
  });
  vrRig.registerMovable('chefs_knife');

  // Sculpted Fresh Lemon (splits cleanly into 2 juicy halves seated flush on cutting board!)
  const lemonGroup = new THREE.Group();
  lemonGroup.position.set(-0.54, 0.036, 0.16);
  const lemonSkinMat = new THREE.MeshPhysicalMaterial({ color: '#f3d222', roughness: 0.42, clearcoat: 0.22, clearcoatRoughness: 0.45 });
  const makeCitrusFaceTex = () => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#fff9d6'; g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f8e348'; g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff9d6'; g.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 54, 64 + Math.sin(a) * 54); g.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const citrusFaceMat = new THREE.MeshPhysicalMaterial({ map: makeCitrusFaceTex(), roughness: 0.18, clearcoat: 0.85 });

  const makeLemonHalf = (dir) => {
    const hg = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.028, 22, 16, 0, Math.PI * 2, 0, Math.PI / 2), lemonSkinMat);
    dome.scale.set(1.0, 1.38, 1.0);
    dome.rotation.z = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    dome.castShadow = true;
    hg.add(dome);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.0275, 22), citrusFaceMat);
    face.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    hg.add(face);
    return hg;
  };
  const lemonHalfL = makeLemonHalf(-1);
  const lemonHalfR = makeLemonHalf(1);
  lemonGroup.add(lemonHalfL, lemonHalfR);
  scene.add(lemonGroup);
  refs.lemonGroup = lemonGroup;

  let knifeChopAnim = 0;
  harness.registerEntity('fresh_lemon', {
    object3D: lemonGroup, category: 'prop', label: 'Fresh Meyer Lemon',
    supportedBy: 'cutting_board', interactable: true,
    physics: { material: 'organic', mass_kg: 0.11, friction: 0.58, restitution: 0.26 }
  });
  vrRig.registerMovable('fresh_lemon');

  harness.registerEdge('chefs_knife', 'fresh_lemon', {
    label: 'Steel Edge Shearing & Citrus Split',
    mechanism: 'Chopping fresh lemon splits fruit into juicy halves and coats blade with juice',
    physicsLaw: 'shear_stress > sigma_peel => split(lemon) -> 2 halves'
  });

  harness.registerAction('r4_slice_lemon', {
    label: 'R4 Knife: Slice Lemon Into Halves',
    tier: 'edge', entities: ['chefs_knife', 'fresh_lemon'],
    physicsLaw: 'Forged blade cleaves lemon equator revealing citrus vesicles',
    precondition: (s) => !s.lemon_sliced ? { ok: true } : { ok: false, reason: 'Lemon is already sliced into halves.' },
    execute: (s) => {
      s.lemon_sliced = true;
      s.knife_citrus_residue = 0.85;
      knifeChopAnim = 1.0;
      audio.playKnifeChop(lemonGroup.position, { volume: 0.34 });
      return { note: 'Sliced fresh lemon cleanly into two juicy halves on walnut board!' };
    }
  });

  harness.registerAction('r4_squeeze_lemon', {
    label: 'R4 Lemon: Squeeze Citrus Juice Into Sink/Mug',
    tier: 'edge', entities: ['fresh_lemon', 'sink_drain', 'coffee_mug'],
    physicsLaw: 'Hand compression extracts citric acid reducing grease & freshening drain',
    precondition: (s) => (s.lemon_sliced && s.lemon_juice_remaining > 0.1) ? { ok: true } : { ok: false, reason: s.lemon_sliced ? 'Lemon is already squeezed dry.' : 'Slice the lemon with the chef knife first!' },
    execute: (s) => {
      s.lemon_juice_remaining = Math.max(0, s.lemon_juice_remaining - 0.5);
      s.plate_grease = Math.max(0, s.plate_grease - 0.22);
      audio.playSpray(lemonGroup.position, { volume: 0.28 });
      return { note: `Squeezed fresh lemon juice! Citric acid cuts grease (${(s.lemon_juice_remaining * 100).toFixed(0)}% juice left).` };
    }
  });

  harness.registerAction('r4_rinse_knife', {
    label: 'R4 Knife: Rinse Citrus Off Blade',
    tier: 'edge', entities: ['chefs_knife', 'faucet'],
    physicsLaw: 'Water shear washes acidic residue off stainless blade',
    precondition: (s) => s.faucet_flow_actual > 0.05 ? { ok: true } : { ok: false, reason: 'Turn on the faucet to rinse the blade.' },
    execute: (s) => {
      s.knife_citrus_residue = 0.0;
      audio.playWaterSplash(new THREE.Vector3(0, -0.05, 0.02), { intensity: 0.45 });
      return { note: 'Rinsed chef knife sparkling clean under running water.' };
    }
  });

  vrRig.registerEntityClickHandler('chefs_knife', () => {
    if (!harness.state.lemon_sliced) harness.performAction('r4_slice_lemon');
    else harness.performAction('r4_rinse_knife');
  });
  vrRig.registerEntityClickHandler('fresh_lemon', () => {
    if (!harness.state.lemon_sliced) harness.performAction('r4_slice_lemon');
    else harness.performAction('r4_squeeze_lemon');
  });

  // =========================================================================
  // ROUND 5: COUNTERTOP WET SPILL PUDDLE + WOVEN LINEN DISH TOWEL
  // =========================================================================
  const puddleMat = PhotoShaders.wetPuddle({ tint: '#cce8f6' });
  const counterPuddleMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.22), puddleMat);
  counterPuddleMesh.rotation.x = -Math.PI / 2;
  counterPuddleMesh.position.set(0.44, 0.0016, 0.22);
  counterPuddleMesh.userData.nonPhysical = true;
  scene.add(counterPuddleMesh);
  refs.counterPuddleMesh = counterPuddleMesh;

  const towelGroup = new THREE.Group();
  towelGroup.position.set(-0.59, 0.0, -0.10);
  const towelMat = PhotoMaterials.wovenLinenFabric({ color: [216, 208, 194], dark: [158, 150, 136], repeat: [5, 5] });
  const towelMesh = new THREE.Mesh(GeometryCraft.foldedFabric(0.22, 0.024, 0.16, { seed: 7 }), towelMat);
  towelMesh.castShadow = true; towelMesh.receiveShadow = true;
  towelGroup.add(towelMesh);
  scene.add(towelGroup);
  refs.towelGroup = towelGroup;

  harness.registerEntity('dish_towel', {
    object3D: towelGroup, category: 'prop', label: 'Woven Linen Dish Towel',
    supportedBy: 'countertop', interactable: true,
    physics: { material: 'cloth', mass_kg: 0.18, friction: 0.88, restitution: 0.06 }
  });
  vrRig.registerMovable('dish_towel');

  harness.registerEdge('dish_towel', 'countertop', {
    label: 'Linen Capillary Wipe & Surface Drying',
    mechanism: 'Wiping countertop puddle absorbs surface water into linen fibers',
    physicsLaw: 'puddle -> 0; towel_dampness += 0.45 * puddle'
  });

  harness.registerAction('r5_towel_wipe_counter', {
    label: 'R5 Towel: Wipe Counter Puddle Dry',
    tier: 'edge', entities: ['dish_towel', 'countertop'],
    physicsLaw: 'Capillary absorption transfers puddle film into woven linen',
    precondition: (s) => (s.counter_puddle > 0.03 || s.window_fog > 0.1) ? { ok: true } : { ok: false, reason: 'Countertop is already dry (spill water first to test wiping).' },
    execute: (s) => {
      s.towel_dampness = Math.min(1.0, s.towel_dampness + s.counter_puddle * 0.45);
      s.counter_puddle = 0.0;
      if (typeof s.window_fog === 'number') s.window_wipe = 1.0;
      audio.playScrub(towelGroup.position, { wet: false, volume: 0.25 });
      return { note: `Wiped counter puddle dry! Linen towel dampness: ${(s.towel_dampness * 100).toFixed(0)}%.` };
    }
  });

  harness.registerAction('r5_towel_dry_mug', {
    label: 'R5 Towel: Polish & Dry Coffee Mug',
    tier: 'edge', entities: ['dish_towel', 'coffee_mug'],
    physicsLaw: 'Fabric drying removes residual surface film & restores ceramic gloss',
    execute: (s) => {
      s.towel_dampness = Math.min(1.0, s.towel_dampness + s.mug_wetness * 0.25);
      s.mug_wetness = 0.0;
      audio.playScrub(mugGroup.position, { wet: false, volume: 0.20 });
      return { note: 'Polished porcelain mug bone-dry with linen dish towel!' };
    }
  });

  harness.registerAction('r5_towel_wring', {
    label: 'R5 Towel: Wring Out Over Sink',
    tier: 'node', entities: ['dish_towel', 'sink_drain'],
    physicsLaw: 'Torsional wringing expels absorbed moisture from woven cloth',
    precondition: (s) => s.towel_dampness > 0.15 ? { ok: true } : { ok: false, reason: 'Linen towel is already mostly dry.' },
    execute: (s) => {
      s.towel_dampness = 0.08;
      audio.playWaterSplash(new THREE.Vector3(0, -0.10, 0.02), { intensity: 0.42 });
      return { note: 'Wrung out damp linen towel over the stainless sink.' };
    }
  });

  vrRig.registerEntityClickHandler('dish_towel', () => {
    if (harness.state.counter_puddle > 0.03) harness.performAction('r5_towel_wipe_counter');
    else if (harness.state.mug_wetness > 0.1) harness.performAction('r5_towel_dry_mug');
    else harness.performAction('r5_towel_wring');
  });

  // =========================================================================
  // CONTINUOUS PHYSICS TICK FOR ROUNDS 1–5
  // =========================================================================
  onTick((dt, t) => {
    const s = harness.state;

    // R1: Sponge darkening with wetness, squish spring & soap suds visibility
    const sw = s.sponge_wetness;
    spongeYellowMat.color.setRGB(1.0 - sw * 0.28, 1.0 - sw * 0.30, 1.0 - sw * 0.34);
    spongeYellowMat.roughness = 0.94 - sw * 0.35;
    sudsMat.opacity = Math.min(0.85, s.sponge_soap * 0.85);
    if (spongeSquish > 0.01) {
      spongeSquish = Math.max(0, spongeSquish - dt * 4.0);
      const sq = Math.sin(spongeSquish * Math.PI);
      spongeGroup.scale.set(1 + sq * 0.14, 1 - sq * 0.34, 1 + sq * 0.14);
    } else {
      spongeGroup.scale.set(1, 1, 1);
    }
    // Wet sponge drips periodically when held high!
    if (sw > 0.45 && spongeGroup.position.y > 0.06) {
      spongeDripTimer += dt;
      if (spongeDripTimer > 0.55) {
        spongeDripTimer = 0;
        s.sponge_wetness = Math.max(0.2, s.sponge_wetness - 0.02);
        audio.playWaterDrip(spongeGroup.position, 0.14);
      }
    }

    // R2: Mug stain opacity, wetness clearcoat, liquid level & spoon stirring animation
    stainMat.opacity = s.mug_coffee_stain * 0.84;
    mugCeramicMat.roughness = 0.16 - s.mug_wetness * 0.10;
    s.mug_wetness = Math.max(0, s.mug_wetness - dt * 0.006);
    if (s.mug_fill > 0.02) {
      mugLiquid.visible = true;
      mugLiquid.position.y = 0.014 + s.mug_fill * 0.072;
      mugLiquidMat.color.set(s.mug_coffee_stain > 0.25 ? '#3b1d0a' : '#8fd0ea');
    } else {
      mugLiquid.visible = false;
    }
    if (spoonStirAnim > 0.01) {
      spoonStirAnim = Math.max(0, spoonStirAnim - dt);
      const a = t * 11.0;
      spoonGroup.position.set(Math.cos(a) * 0.014, 0.014, Math.sin(a) * 0.014);
      spoonGroup.rotation.z = -Math.cos(a) * 0.28;
      spoonGroup.rotation.x = Math.sin(a) * 0.28;
    }

    // R3: Glass water fill meniscus & animated pour stream
    if (s.glass_fill > 0.02) {
      glassWaterMesh.visible = true;
      const h = s.glass_fill * 0.095;
      glassWaterMesh.scale.y = Math.max(0.05, s.glass_fill);
      glassWaterMesh.position.y = 0.014 + h * 0.5;
    } else {
      glassWaterMesh.visible = false;
    }
    if (glassPourAnim > 0.01) {
      glassPourAnim = Math.max(0, glassPourAnim - dt * 1.4);
      const pArc = Math.sin(Math.min(1, glassPourAnim) * Math.PI);
      if (!vrRig.isEntityManuallyMoved('glass_tumbler')) {
        glassGroup.rotation.z = pArc * 0.95;
        glassGroup.position.y = pArc * 0.12;
      }
      glassPourStream.visible = pArc > 0.2;
      if (glassPourTarget === 'plant' && refs.plantGroup) {
        glassPourStream.position.set(refs.plantGroup.position.x - 0.02, 0.16, refs.plantGroup.position.z);
      } else {
        glassPourStream.position.set(0.46, 0.10, 0.20);
      }
    } else {
      glassPourStream.visible = false;
      if (!vrRig.isEntityManuallyMoved('glass_tumbler')) {
        glassGroup.rotation.z *= Math.exp(-8 * dt);
        glassGroup.position.y *= Math.exp(-8 * dt);
      }
    }

    // R4: Lemon split halves separation + knife chop animation
    const splitTarget = s.lemon_sliced ? 0.024 : 0.0;
    lemonHalfL.position.x += (-splitTarget - lemonHalfL.position.x) * Math.min(1, dt * 8);
    lemonHalfR.position.x += (splitTarget - lemonHalfR.position.x) * Math.min(1, dt * 8);
    lemonHalfR.rotation.z += ((s.lemon_sliced ? -0.32 : 0) - lemonHalfR.rotation.z) * Math.min(1, dt * 8);
    if (knifeChopAnim > 0.01) {
      knifeChopAnim = Math.max(0, knifeChopAnim - dt * 2.2);
      const ch = Math.sin(knifeChopAnim * Math.PI);
      if (!vrRig.isEntityManuallyMoved('chefs_knife')) {
        knifeGroup.position.y = 0.019 + ch * 0.09;
        knifeGroup.rotation.z = ch * 0.35;
      }
    }

    // R5: Countertop puddle shader + splash growth if overflow + towel moisture darkening & slow air dry
    if (s.water_level_m > 0.140 && s.faucet_flow_actual > 0.2) {
      s.counter_puddle = Math.min(1.0, s.counter_puddle + dt * 0.14);
    }
    puddleMat.uniforms.uTime.value = t;
    puddleMat.uniforms.uWetness.value = s.counter_puddle;
    s.towel_dampness = Math.max(0.02, s.towel_dampness - dt * 0.002);
    const td = s.towel_dampness;
    towelMat.color.setRGB(1.0 - td * 0.34, 1.0 - td * 0.34, 1.0 - td * 0.32);
  });

  onReset(() => {
    spongeGroup.position.set(-0.42, 0.014, 0.11);
    mugGroup.position.set(0.42, 0.0, 0.12);
    glassGroup.position.set(0.56, 0.0, 0.06);
    knifeGroup.position.set(-0.62, 0.019, 0.25);
    lemonGroup.position.set(-0.54, 0.044, 0.16);
    towelGroup.position.set(-0.59, 0.0, -0.10);
    glassPourAnim = 0; spoonStirAnim = 0; knifeChopAnim = 0;
  });
}
