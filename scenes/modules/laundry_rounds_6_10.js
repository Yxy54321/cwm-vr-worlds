import * as THREE from '../../vendor/three/three.module.min.js';
import { GeometryCraft } from '../../harness/asset_craft.js';
import { PhotoMaterials, PhotoShaders } from '../../harness/photoreal_engine.js';

/**
 * Laundry Room Incremental Realism — Rounds 6 to 10
 *  R6: Collapsible Wooden Drying Rack & Clothespins (Natural Air-Drying ODE)
 *  R7: Foldable Ironing Board & Corded Steam Iron (Heating -> 190°C, Live Steam Burst & Wrinkle Smoothing!)
 *  R8: Washer Emergency Coin/Drain Filter Access Hatch + Tile Floor Flood Puddle + Trapped Brass Coin!
 *  R9: High-RPM Unbalanced Centrifugal Wobble Physics (Chassis Vibration + Rattling Bottle + Thumping Bass!)
 * R10: Wall Switch Plate (Overhead Shop Light + Ceiling Exhaust Vent Fan lowering Room Humidity!)
 */
export function installLaundryRounds6To10(ctx) {
  const { scene, harness, vrRig, refs, onTick, onReset } = ctx;
  const audio = vrRig.audio;

  harness.addInitialState({
    drying_rack_unfolded: true,
    towel_on_drying_rack: false,
    iron_on: false,
    iron_temp_c: 22.0,
    garment_wrinkles: 0.82,
    drain_hatch_open: false,
    coin_retrieved: false,
    floor_puddle: 0.0,
    imbalance_test: false,
    shop_light_on: true,
    exhaust_fan_on: false,
    room_humidity_pct: 52.0
  });

  // =========================================================================
  // ROUND 6: COLLAPSIBLE WOODEN DRYING RACK & CLOTHESPINS
  // =========================================================================
  const rackGroup = new THREE.Group();
  rackGroup.position.set(-1.42, 0.0, 0.42);
  rackGroup.rotation.y = 0.42;
  const beechMat = PhotoMaterials.walnutWoodRich({ base: [188, 152, 108], dark: [132, 98, 62], light: [216, 184, 140], varnished: false, repeat: [1, 1] });
  const legA = new THREE.Group();
  const legB = new THREE.Group();
  for (const lz of [-0.28, 0.28]) {
    const pA = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.98, 10), beechMat);
    pA.position.set(0, 0.46, lz); pA.castShadow = true; legA.add(pA);
    const pB = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.98, 10), beechMat);
    pB.position.set(0, 0.46, lz); pB.castShadow = true; legB.add(pB);
  }
  for (const ry of [0.58, 0.74, 0.90]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.58, 10), beechMat);
    rod.rotation.x = Math.PI / 2; rod.position.set(0, ry, 0); legA.add(rod);
  }
  legA.rotation.z = 0.28; legB.rotation.z = -0.28;
  rackGroup.add(legA, legB);
  scene.add(rackGroup);
  refs.dryingRackGroup = rackGroup;

  harness.registerEntity('drying_rack_wood', {
    object3D: rackGroup, category: 'prop', label: 'Folding Beechwood Drying Rack',
    supportedBy: 'tile_floor', interactable: true,
    physics: { material: 'wood', mass_kg: 3.1, friction: 0.65 }
  });

  harness.registerAction('l6_rack_fold', {
    label: 'R6 Drying Rack: Fold / Unfold Wooden Frame',
    tier: 'node', entities: ['drying_rack_wood'],
    physicsLaw: 'Scissor-hinged timber legs collapse flat for utility storage',
    execute: (s) => {
      s.drying_rack_unfolded = !s.drying_rack_unfolded;
      audio.playDoorThud(rackGroup.position, { pitch: 310, volume: 0.22 });
      return { note: s.drying_rack_unfolded ? 'Unfolded beechwood drying rack.' : 'Folded wooden drying rack flat.' };
    }
  });

  harness.registerAction('l6_hang_towel_rack', {
    label: 'R6 Drying Rack: Hang Wet Towel With Clothespins',
    tier: 'edge', entities: ['drying_rack_wood', 'white_towel'],
    physicsLaw: 'Evaporation rate proportional to (100 - humidity)% * airflow',
    precondition: (s) => s.drying_rack_unfolded ? { ok: true } : { ok: false, reason: 'Unfold the drying rack first!' },
    execute: (s) => {
      s.towel_on_drying_rack = !s.towel_on_drying_rack;
      s.white_towel_loc = s.towel_on_drying_rack ? 'rack' : 'basket';
      audio.playPaperRustle(rackGroup.position, { volume: 0.26 });
      return { note: s.towel_on_drying_rack ? 'Hung towel on drying rack — air-drying naturally with room airflow!' : 'Took towel off drying rack into basket.' };
    }
  });
  vrRig.registerEntityClickHandler('drying_rack_wood', () => harness.performAction('l6_hang_towel_rack'));

  // =========================================================================
  // ROUND 7: IRONING BOARD & CORDED STEAM IRON (190°C + STEAM BURST!)
  // =========================================================================
  const boardGroup = new THREE.Group();
  boardGroup.position.set(1.24, 0.0, 0.72);
  boardGroup.rotation.y = -0.58;
  const boardPadMat = PhotoMaterials.wovenLinenFabric({ color: [222, 226, 232], dark: [184, 190, 198], repeat: [5, 3] });
  const padShape = new THREE.Shape();
  padShape.moveTo(-0.46, -0.15); padShape.lineTo(0.24, -0.15);
  padShape.quadraticCurveTo(0.46, -0.10, 0.50, 0);
  padShape.quadraticCurveTo(0.46, 0.10, 0.24, 0.15);
  padShape.lineTo(-0.46, 0.15); padShape.closePath();
  const padGeo = new THREE.ExtrudeGeometry(padShape, { depth: 0.026, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 4 });
  padGeo.rotateX(Math.PI / 2);
  const padMesh = new THREE.Mesh(padGeo, boardPadMat);
  padMesh.position.y = 0.84; padMesh.castShadow = true; padMesh.receiveShadow = true;
  boardGroup.add(padMesh);

  const legSteel = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7, roughness: 0.35 });
  const ibLeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 1.05, 12), legSteel);
  ibLeg1.position.set(0, 0.42, 0); ibLeg1.rotation.z = 0.62; ibLeg1.castShadow = true;
  const ibLeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 1.05, 12), legSteel);
  ibLeg2.position.set(0, 0.42, 0); ibLeg2.rotation.z = -0.62; ibLeg2.castShadow = true;
  boardGroup.add(ibLeg1, ibLeg2);
  scene.add(boardGroup);
  vrRig.registerSurface({ id: 'ironing_board', y: 0.85, minX: 0.78, maxX: 1.72, minZ: 0.32, maxZ: 1.12, restitution: 0.10, friction: 0.75 });

  // Sculpted Steam Iron resting on ironing board!
  const ironGroup = new THREE.Group();
  ironGroup.position.set(1.12, 0.85, 0.64);
  ironGroup.rotation.y = -0.58;
  const ironSole = new THREE.Mesh(
    GeometryCraft.beveledBox(0.22, 0.014, 0.105, { radius: 0.036, bevel: 0.004 }),
    new THREE.MeshStandardMaterial({ color: '#d8e0e8', metalness: 0.96, roughness: 0.12 })
  );
  ironSole.castShadow = true; ironGroup.add(ironSole);
  const ironTank = new THREE.Mesh(
    GeometryCraft.beveledBox(0.18, 0.068, 0.092, { radius: 0.022, bevel: 0.008 }),
    new THREE.MeshPhysicalMaterial({ color: '#0284c7', roughness: 0.16, clearcoat: 0.9, transparent: true, opacity: 0.86 })
  );
  ironTank.position.set(-0.01, 0.014, 0); ironTank.castShadow = true; ironGroup.add(ironTank);
  const ironHandle = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.08, 0.075, 0), new THREE.Vector3(-0.02, 0.125, 0), new THREE.Vector3(0.07, 0.115, 0), new THREE.Vector3(0.08, 0.062, 0)]), 18, 0.012, 10, false),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 })
  );
  const ironLedMat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#f97316', emissiveIntensity: 0.0 });
  const ironLed = new THREE.Mesh(new THREE.SphereGeometry(0.007, 10, 8), ironLedMat);
  ironLed.position.set(-0.07, 0.088, 0);
  ironGroup.add(ironHandle, ironLed);
  scene.add(ironGroup);
  refs.ironGroup = ironGroup;
  let ironPressAnim = 0;

  harness.registerEntity('steam_iron', {
    object3D: ironGroup, category: 'prop', label: 'Ceramic Soleplate Steam Iron',
    supportedBy: 'ironing_board', interactable: true,
    physics: { material: 'metal', mass_kg: 1.35, friction: 0.24, restitution: 0.12 }
  });
  vrRig.registerMovable('steam_iron');

  harness.registerAction('l7_iron_power', {
    label: 'R7 Steam Iron: Switch Heater ON/OFF (190°C)',
    tier: 'node', entities: ['steam_iron'],
    physicsLaw: '1800W soleplate thermostat heats from 22°C -> 190°C for steam vaporization',
    execute: (s) => {
      s.iron_on = !s.iron_on;
      audio.playSwitchSnap(ironGroup.position, { heavy: false });
      return { note: s.iron_on ? 'Steam iron switched ON — heating soleplate toward 190°C!' : 'Steam iron switched OFF.' };
    }
  });

  harness.registerAction('l7_iron_steam_press', {
    label: 'R7 Steam Iron: Blast Steam & Smooth Wrinkles',
    tier: 'edge', entities: ['steam_iron', 'garment_01'],
    physicsLaw: 'Superheated steam relaxes cotton hydrogen bonds removing fabric creases',
    precondition: (s) => (s.iron_on && s.iron_temp_c > 110) ? { ok: true } : { ok: false, reason: 'Turn the steam iron ON and let soleplate heat above 110°C!' },
    execute: (s) => {
      s.garment_wrinkles = Math.max(0, Number((s.garment_wrinkles - 0.45).toFixed(2)));
      ironPressAnim = 1.2;
      audio.playSteamBurst(ironGroup.position, { duration: 0.65, volume: 0.34 });
      return { note: `WHOOSH! Pressed with steam burst — fabric wrinkles reduced to ${(s.garment_wrinkles * 100).toFixed(0)}%!` };
    }
  });
  vrRig.registerEntityClickHandler('steam_iron', () => {
    if (!harness.state.iron_on) harness.performAction('l7_iron_power');
    else harness.performAction('l7_iron_steam_press');
  });

  // =========================================================================
  // ROUND 8: WASHER EMERGENCY DRAIN FILTER HATCH + FLOOR PUDDLE + TRAPPED COIN!
  // =========================================================================
  const hatchPivot = new THREE.Group();
  hatchPivot.position.set(0.21, 0.055, 0.058);
  const hatchPanel = new THREE.Mesh(
    GeometryCraft.beveledBox(0.115, 0.095, 0.012, { radius: 0.005, bevel: 0.002 }),
    refs.enamelMat || new THREE.MeshStandardMaterial({ color: '#eef0f4' })
  );
  hatchPanel.position.y = 0.048; hatchPivot.add(hatchPanel);
  scene.add(hatchPivot);

  // Brass Trapped Coin popped out of drain trap!
  const coinMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.003, 20),
    new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.96, roughness: 0.18 })
  );
  coinMesh.position.set(0.21, 0.003, 0.22);
  coinMesh.visible = false;
  scene.add(coinMesh);

  // Reflective Floor Spill Puddle Shader right in front of washer!
  const floorPuddleMat = PhotoShaders.wetPuddle({ tint: '#c5e4f5' });
  const floorPuddle = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.58), floorPuddleMat);
  floorPuddle.rotation.x = -Math.PI / 2;
  floorPuddle.position.set(0.18, 0.002, 0.34);
  floorPuddle.userData.nonPhysical = true;
  scene.add(floorPuddle);
  refs.floorPuddle = floorPuddle;

  harness.registerEntity('drain_filter_hatch', {
    object3D: hatchPivot, category: 'architecture', label: 'Washer Coin Trap & Emergency Drain',
    interactable: true, physics: { material: 'plastic', mass_kg: 0.2 }
  });

  harness.registerAction('l8_open_drain_hatch', {
    label: 'R8 Coin Trap: Open Kickplate Hatch & Retrieve Coin',
    tier: 'edge', entities: ['drain_filter_hatch', 'washer_body'],
    physicsLaw: 'Opening pump trap while drum holds water floods tile floor; retrieves lost brass coin',
    execute: (s) => {
      s.drain_hatch_open = !s.drain_hatch_open;
      if (s.drain_hatch_open) {
        s.coin_retrieved = true;
        coinMesh.visible = true;
        if (s.drum_water_level_m > 0.005 || s.washer_status === 'paused') {
          s.floor_puddle = 0.95;
          audio.playWaterSplash(new THREE.Vector3(0.20, 0.02, 0.24), { intensity: 0.9 });
          return { note: 'SPLASH! Opened emergency drain trap with water inside — flooded floor puddle & popped out a lost brass coin!' };
        }
        s.floor_puddle = Math.max(s.floor_puddle, 0.35);
        audio.playGlassClink(coinMesh.position, { pitch: 3200, volume: 0.24 });
        return { note: 'Opened lower drain filter trap — retrieved a trapped brass coin (+ small residual floor puddle)!' };
      }
      audio.playClick(hatchPivot.position, { pitch: 620, volume: 0.22 });
      return { note: 'Snapped kickplate coin trap hatch shut.' };
    }
  });
  vrRig.registerEntityClickHandler('drain_filter_hatch', () => harness.performAction('l8_open_drain_hatch'));

  // =========================================================================
  // ROUND 9: HIGH-RPM UNBALANCED LOAD VIBRATION & WALKING DETERGENT BOTTLE
  // =========================================================================
  harness.registerAction('l9_imbalance_toggle', {
    label: 'R9 Physics: Simulate Unbalanced 1200-RPM Load Wobble',
    tier: 'edge', entities: ['washer_body', 'detergent_bottle'],
    physicsLaw: 'Eccentric mass F_c = m*r*ω² excites chassis lateral shudder & walks bottle across top',
    execute: (s) => {
      s.imbalance_test = !s.imbalance_test;
      if (s.imbalance_test) audio.playImpact(new THREE.Vector3(0, 0.4, -0.2), 2.4, 'metal');
      return { note: s.imbalance_test ? 'Unbalanced spin load active — feel chassis shake & watch detergent bottle rattle!' : 'Load re-balanced smoothly inside stainless drum.' };
    }
  });

  // =========================================================================
  // ROUND 10: WALL SWITCH PLATE (OVERHEAD LIGHT + CEILING EXHAUST VENT FAN!)
  // =========================================================================
  const wallSw = new THREE.Group();
  wallSw.position.set(-0.46, 1.32, -0.595);
  const swPlate = new THREE.Mesh(GeometryCraft.beveledBox(0.11, 0.11, 0.010, { radius: 0.004, bevel: 0.002 }), new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.3 }));
  swPlate.rotation.x = Math.PI / 2; swPlate.position.z = 0.005; wallSw.add(swPlate);
  const lightSw = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.044, 0.012), new THREE.MeshStandardMaterial({ color: '#e2e8f0' }));
  lightSw.position.set(-0.022, 0, 0.010);
  const fanSw = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.044, 0.012), new THREE.MeshStandardMaterial({ color: '#e2e8f0' }));
  fanSw.position.set(0.022, 0, 0.010);
  wallSw.add(lightSw, fanSw);
  scene.add(wallSw);

  // Ceiling Exhaust Vent Fan Grille overhead
  const ventGroup = new THREE.Group();
  ventGroup.position.set(0.0, 2.38, -0.10);
  const ventFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.32), new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.5 }));
  const fanBlades = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.004, 0.042), new THREE.MeshStandardMaterial({ color: '#334155' }));
    bl.rotation.y = (i / 4) * Math.PI; fanBlades.add(bl);
  }
  fanBlades.position.y = -0.015;
  ventGroup.add(ventFrame, fanBlades);
  scene.add(ventGroup);
  audio.registerContinuousLoop('exhaust_fan', { filterType: 'bandpass', freq: 420, Q: 1.6, pos: [0.0, 2.38, -0.10], refDistance: 1.3 });

  harness.registerEntity('wall_switches', {
    object3D: wallSw, category: 'architecture', label: 'Utility Light & Exhaust Fan Switches',
    interactable: true, physics: { material: 'plastic', mass_kg: 0.3 }
  });

  harness.registerAction('l10_toggle_exhaust_fan', {
    label: 'R10 Vent Fan: Switch Ceiling Exhaust ON/OFF',
    tier: 'edge', entities: ['wall_switches', 'drying_rack_wood'],
    physicsLaw: 'Ceiling CFM extraction lowers room humidity accelerating drying & clearing steam',
    execute: (s) => {
      s.exhaust_fan_on = !s.exhaust_fan_on;
      audio.playSwitchSnap(wallSw.position, { heavy: false });
      return { note: s.exhaust_fan_on ? 'Overhead exhaust vent fan spinning — pulling steam out & drying laundry faster!' : 'Switched ceiling exhaust fan OFF.' };
    }
  });

  harness.registerAction('l10_toggle_shop_light', {
    label: 'R10 Light: Toggle Overhead Utility Lighting',
    tier: 'node', entities: ['wall_switches'],
    physicsLaw: 'Wall rocker toggles overhead architectural ceiling luminaire',
    execute: (s) => {
      s.shop_light_on = !s.shop_light_on;
      audio.playSwitchSnap(wallSw.position, { heavy: false });
      return { note: s.shop_light_on ? 'Overhead utility light ON.' : 'Overhead light dimmed OFF (daylight ambience only).' };
    }
  });
  vrRig.registerEntityClickHandler('wall_switches', () => harness.performAction('l10_toggle_exhaust_fan'));

  // =========================================================================
  // CONTINUOUS PHYSICS TICK FOR LAUNDRY ROUNDS 6–10
  // =========================================================================
  onTick((dt, t) => {
    const s = harness.state;

    // R6: Drying rack fold angle + draped towel position & air drying
    const foldA = s.drying_rack_unfolded ? 0.30 : 0.04;
    legA.rotation.z += (foldA - legA.rotation.z) * Math.min(1, dt * 7);
    legB.rotation.z += (-foldA - legB.rotation.z) * Math.min(1, dt * 7);
    if (s.white_towel_loc === 'rack' && refs.whiteTowelGroup && !vrRig.isEntityManuallyMoved('white_towel')) {
      refs.whiteTowelGroup.position.lerp(new THREE.Vector3(-1.42, 0.90, 0.42), Math.min(1, dt * 8));
      const dryRate = (0.015 + (s.exhaust_fan_on ? 0.055 : 0)) * (1.0 - s.room_humidity_pct / 130);
      s.white_towel_wetness = Math.max(0, s.white_towel_wetness - dryRate * dt);
    }

    // R7: Steam iron thermal curve (22°C -> 190°C) + press glide animation
    if (s.iron_on) {
      s.iron_temp_c = Math.min(190.0, s.iron_temp_c + dt * 26.0);
      ironLedMat.emissiveIntensity = s.iron_temp_c < 185 ? 2.4 : 0.4;
    } else {
      s.iron_temp_c = Math.max(22.0, s.iron_temp_c - dt * 6.0);
      ironLedMat.emissiveIntensity = 0.0;
    }
    if (ironPressAnim > 0.01) {
      ironPressAnim = Math.max(0, ironPressAnim - dt * 1.4);
      if (!vrRig.isEntityManuallyMoved('steam_iron')) {
        ironGroup.position.x = 1.12 + Math.sin(ironPressAnim * Math.PI * 2) * 0.14;
      }
    }

    // R8: Coin trap hatch open angle + floor puddle shader
    hatchPivot.rotation.x += ((s.drain_hatch_open ? 1.45 : 0.0) - hatchPivot.rotation.x) * Math.min(1, dt * 9);
    floorPuddleMat.uniforms.uTime.value = t;
    floorPuddleMat.uniforms.uWetness.value = s.floor_puddle;

    // R9: High-RPM Unbalanced Load Centrifugal Wobble!
    const singleGarmentSpin = s.drum_rpm > 400 && ((s.garment_01_loc === 'drum') !== (s.garment_02_loc === 'drum'));
    const wobbleAmp = (s.imbalance_test || singleGarmentSpin) ? (s.imbalance_test ? 0.0085 : 0.0055 * (s.drum_rpm / 1200)) : 0;
    if (refs.washerGroup) {
      refs.washerGroup.position.x = wobbleAmp > 0 ? Math.sin(t * 58) * wobbleAmp : 0;
      if (wobbleAmp > 0 && refs.bottleGroup && !vrRig.isEntityManuallyMoved('detergent_bottle')) {
        refs.bottleGroup.rotation.z = Math.sin(t * 62) * 0.055;
      }
    }

    // R10: Overhead light dimming, spinning ceiling exhaust fan & room humidity ODE!
    if (refs.mainLight) refs.mainLight.intensity += ((s.shop_light_on ? 1.55 : 0.42) - refs.mainLight.intensity) * Math.min(1, dt * 8);
    lightSw.rotation.x = s.shop_light_on ? -0.25 : 0.25;
    fanSw.rotation.x = s.exhaust_fan_on ? -0.25 : 0.25;
    if (s.exhaust_fan_on) {
      fanBlades.rotation.y += dt * 16.0;
      s.room_humidity_pct = Math.max(32.0, s.room_humidity_pct - dt * 2.4);
      audio.updateLoop('exhaust_fan', { volume: 0.10, freq: 380 + Math.sin(t * 2) * 20 });
    } else {
      const humAdd = (s.porthole_steam_fog > 0.1 || s.floor_puddle > 0.1) ? 1.1 : 0.0;
      s.room_humidity_pct = Math.min(82.0, s.room_humidity_pct + humAdd * dt);
      audio.updateLoop('exhaust_fan', { volume: 0.0 });
    }
  });

  onReset(() => {
    ironGroup.position.set(1.12, 0.85, 0.64);
    coinMesh.visible = false;
    if (refs.washerGroup) refs.washerGroup.position.x = 0;
    ironPressAnim = 0;
  });
}
