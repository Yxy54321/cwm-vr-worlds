import * as THREE from '../../vendor/three/three.module.min.js';
import { GeometryCraft } from '../../harness/asset_craft.js';

/**
 * Midnight Study Incremental Realism — Rounds 11 to 15
 * R11: Cast-Iron Steam Radiator + Brass Handwheel Valve (Room Thermal Balance ODE + Pipe Clank!)
 * R12: Carved Brass Sandalwood Incense Burner (Match/Candle Ignition + Draft-Bending Smoke Ribbon)
 * R13: Folded Origami Paper Airplane (Aerodynamic Glide Coupled to Open-Window Wind Draft!)
 * R14: Wall Electrical Breaker Panel + Saddle-Leather Desk Blotter Pad + Lamp Braided Power Cord
 * R15: Full 6-DoF VR Direct Proximity & Tilt Physics Symphony + Grand Multi-Object Combos!
 */
export function installStudyRounds11To15(ctx) {
  const { scene, harness, vrRig, refs, onTick, onReset } = ctx;
  const audio = vrRig.audio;

  harness.addInitialState({
    radiator_valve_open: false,
    room_temp_c: 19.2,
    incense_lit: false,
    incense_remaining: 1.0,
    plane_in_flight: false,
    breaker_door_open: false
  });

  const brassMat = new THREE.MeshStandardMaterial({ color: '#c8a24c', metalness: 0.92, roughness: 0.24 });

  // =========================================================================
  // ROUND 11: CAST-IRON STEAM RADIATOR + BRASS HANDWHEEL VALVE
  // =========================================================================
  const radGroup = new THREE.Group();
  radGroup.position.set(0.0, -0.45, -0.46);
  const ironMat = new THREE.MeshStandardMaterial({ color: '#2b2d32', metalness: 0.65, roughness: 0.56 });
  for (let i = -4; i <= 4; i++) {
    const fin = new THREE.Mesh(GeometryCraft.beveledBox(0.036, 0.44, 0.12, { radius: 0.012, bevel: 0.005 }), ironMat);
    fin.position.set(i * 0.056, -0.22, 0); fin.castShadow = true; fin.receiveShadow = true;
    radGroup.add(fin);
  }
  const radValveWheel = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 8, 18), new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.42 }));
  radValveWheel.rotation.x = Math.PI / 2;
  radValveWheel.position.set(-0.30, 0.18, 0.02);
  radGroup.add(radValveWheel);
  scene.add(radGroup);

  audio.registerContinuousLoop('radiator_hiss', { filterType: 'highpass', freq: 3200, Q: 1.0, pos: [-0.30, -0.28, -0.44], refDistance: 0.75 });
  let pipeClankTimer = 4.0;

  harness.registerEntity('steam_radiator', {
    object3D: radGroup, category: 'architecture', label: 'Cast-Iron Steam Radiator',
    interactable: true, physics: { material: 'metal', mass_kg: 45 }
  });

  harness.registerEdge('steam_radiator', 'window', {
    label: 'Room Convective Thermal Balance',
    mechanism: 'Steam radiator heats study air while open midnight window induces cold convective heat loss',
    physicsLaw: 'dT_room/dt = k_rad * valve - k_loss * (0.04 + window_sash) * (T_room - 8C)'
  });

  harness.registerAction('s11_radiator_valve', {
    label: 'R11 Radiator: Turn Cast-Iron Steam Valve ON/OFF',
    tier: 'edge', entities: ['steam_radiator', 'window'],
    physicsLaw: 'Opening brass steam valve admits pressurized vapor warming room air & clanking pipes',
    execute: (s) => {
      s.radiator_valve_open = !s.radiator_valve_open;
      audio.playImpact(radGroup.position, 1.5, 'metal');
      if (s.radiator_valve_open) audio.playSteamBurst(radGroup.position, { duration: 0.55, volume: 0.20 });
      return { note: s.radiator_valve_open ? 'Opened cast-iron steam radiator — warm hiss & pipe clanks heating the study!' : 'Closed steam radiator valve.' };
    }
  });
  vrRig.registerEntityClickHandler('steam_radiator', () => harness.performAction('s11_radiator_valve'));

  // =========================================================================
  // ROUND 12: CARVED BRASS SANDALWOOD INCENSE BURNER & EMBER SMOKE
  // =========================================================================
  const incGroup = new THREE.Group();
  incGroup.position.set(0.18, 0.0, -0.22);
  const incDish = new THREE.Mesh(
    GeometryCraft.sculptedLathe([[0, 0], [0.028, 0], [0.036, 0.008], [0.038, 0.014], [0.032, 0.014], [0.020, 0.006], [0, 0.005]], 24),
    brassMat
  );
  incDish.castShadow = true; incGroup.add(incDish);
  const incStick = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0018, 0.13, 8), new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.92 }));
  incStick.position.set(0.018, 0.062, 0); incStick.rotation.z = -0.32;
  incGroup.add(incStick);
  const emberMat = new THREE.MeshStandardMaterial({ color: '#3b1c0e', emissive: '#ff4500', emissiveIntensity: 0.0 });
  const incEmber = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 10, 8), emberMat);
  incEmber.position.set(0.038, 0.122, 0);
  incGroup.add(incEmber);
  scene.add(incGroup);
  refs.incGroup = incGroup;

  harness.registerEntity('incense_burner', {
    object3D: incGroup, category: 'prop', label: 'Brass Sandalwood Incense Burner',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'metal', mass_kg: 0.18, friction: 0.5, restitution: 0.2 }
  });
  vrRig.registerMovable('incense_burner');

  harness.registerAction('s12_incense_ignite', {
    label: 'R12 Incense: Light Sandalwood Stick (Candle/Match)',
    tier: 'edge', entities: ['incense_burner', 'candle', 'matchbox'],
    physicsLaw: 'Ignition requires active flame source; ember burns continuously & smoke bends with window draft',
    precondition: (s) => (s.candle_lit || s.match_state === 'lit' || s.incense_lit) ? { ok: true } : { ok: false, reason: 'Requires a lit candle or lit match to ignite the sandalwood incense!' },
    execute: (s) => {
      s.incense_lit = !s.incense_lit;
      audio.playNoiseBurst(incGroup.position, { freq: 2800, Q: 2.0, duration: 0.16, volume: 0.18 });
      return { note: s.incense_lit ? 'Lit sandalwood incense — glowing orange ember drifting fragrant smoke!' : 'Snuffed sandalwood incense ember.' };
    }
  });
  vrRig.registerEntityClickHandler('incense_burner', () => harness.performAction('s12_incense_ignite'));

  // =========================================================================
  // ROUND 13: FOLDED ORIGAMI PAPER AIRPLANE (AERODYNAMIC WIND-DRAFT GLIDE!)
  // =========================================================================
  const planeGroup = new THREE.Group();
  planeGroup.position.set(0.25, 0.008, 0.14);
  planeGroup.rotation.y = -0.55;
  const pShape = new THREE.Shape();
  pShape.moveTo(0, 0.075); pShape.lineTo(-0.044, -0.055); pShape.lineTo(0, -0.032); pShape.lineTo(0.044, -0.055); pShape.closePath();
  const wingGeo = new THREE.ShapeGeometry(pShape);
  wingGeo.rotateX(-Math.PI / 2);
  const paperPlaneMat = new THREE.MeshStandardMaterial({ color: '#f8f5ec', roughness: 0.85, side: THREE.DoubleSide });
  const wings = new THREE.Mesh(wingGeo, paperPlaneMat);
  wings.castShadow = true;
  const keel = new THREE.Mesh(new THREE.PlaneGeometry(0.095, 0.018), paperPlaneMat);
  keel.rotation.y = Math.PI / 2; keel.position.set(0, -0.006, 0.008);
  planeGroup.add(wings, keel);
  scene.add(planeGroup);
  let planeFlightT = 0;

  harness.registerEntity('paper_airplane', {
    object3D: planeGroup, category: 'prop', label: 'Folded Paper Airplane',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'paper', mass_kg: 0.008, friction: 0.35, restitution: 0.05 }
  });
  vrRig.registerMovable('paper_airplane');

  harness.registerAction('s13_launch_plane', {
    label: 'R13 Origami: Launch Paper Airplane Across Study',
    tier: 'edge', entities: ['paper_airplane', 'window'],
    physicsLaw: 'Glider lift & bank angle dynamically deflected by open-window crosswind draft',
    execute: (s) => {
      s.plane_in_flight = true;
      planeFlightT = 0.001;
      audio.playPaperRustle(planeGroup.position, { volume: 0.28 });
      return { note: 'Launched paper airplane — gliding smoothly across the study draft!' };
    }
  });
  vrRig.registerEntityClickHandler('paper_airplane', () => harness.performAction('s13_launch_plane'));

  // =========================================================================
  // ROUND 14: WALL CIRCUIT BREAKER PANEL + SADDLE-LEATHER DESK BLOTTER PAD
  // =========================================================================
  // Stitched Saddle-Leather Desk Blotter Pad beneath laptop & writing zone
  const blotter = new THREE.Mesh(
    GeometryCraft.beveledBox(0.76, 0.003, 0.44, { radius: 0.010, bevel: 0.001 }),
    new THREE.MeshPhysicalMaterial({ color: '#2b1c14', roughness: 0.62, clearcoat: 0.14 })
  );
  blotter.position.set(-0.04, 0.0002, 0.14);
  blotter.receiveShadow = true;
  blotter.userData.nonPhysical = true;
  scene.add(blotter);

  // Wall Steel Electrical Breaker Box on right wall
  const breakerGroup = new THREE.Group();
  breakerGroup.position.set(0.92, 0.48, -0.49);
  const brkBox = new THREE.Mesh(GeometryCraft.beveledBox(0.18, 0.24, 0.04, { radius: 0.004, bevel: 0.002 }), new THREE.MeshStandardMaterial({ color: '#525866', metalness: 0.6, roughness: 0.42 }));
  brkBox.position.y = -0.12; breakerGroup.add(brkBox);
  const brkSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.022, 0.022), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 }));
  brkSwitch.position.set(0, 0, 0.025); breakerGroup.add(brkSwitch);
  scene.add(breakerGroup);

  harness.registerEntity('breaker_panel', {
    object3D: breakerGroup, category: 'architecture', label: 'Wall Electrical Breaker Panel',
    interactable: true, physics: { material: 'metal', mass_kg: 3.5 }
  });

  harness.registerAction('s14_breaker_toggle', {
    label: 'R14 Breaker Box: Flip Main Study AC Power',
    tier: 'edge', entities: ['breaker_panel', 'desk_lamp', 'tube_radio', 'laptop'],
    physicsLaw: 'Main 15A breaker cuts/restores AC bus to lamp, tube radio & laptop charger simultaneously',
    execute: (s) => {
      s.grid_power = !s.grid_power;
      s.lamp_lit = s.grid_power && s.lamp_plugged && s.lamp_switch;
      audio.playSwitchSnap(breakerGroup.position, { heavy: true });
      return { note: s.grid_power ? 'Main study breaker ON — lamp, radio & charger energized!' : 'Main study breaker TRIPPED — plunged into moonlight & candlelight!' };
    }
  });
  vrRig.registerEntityClickHandler('breaker_panel', () => harness.performAction('s14_breaker_toggle'));

  // =========================================================================
  // ROUND 15: FULL 6-DoF VR DIRECT PROXIMITY / TILT SYMPHONY + GRAND COMBOS!
  // =========================================================================
  // 1) Lower brass snuffer over lit candle -> SNUFFS FLAME!
  vrRig.registerProximityRule({
    id: 'vr_snuffer_over_candle',
    sourceId: 'candle_snuffer',
    targetId: 'candle',
    radius: 0.22,
    requireGrabbed: true,
    onEnter: () => { if (harness.state.candle_lit) harness.performAction('s2_snuff_candle'); }
  });

  // 2) Dip fountain pen into uncapped glass inkwell -> RELOADS INK TO 100%!
  vrRig.registerProximityRule({
    id: 'vr_pen_dip_inkwell',
    sourceId: 'fountain_pen',
    targetId: 'glass_inkwell',
    radius: 0.14,
    requireGrabbed: true,
    onEnter: () => { if (harness.state.inkwell_open && harness.state.pen_ink_pct < 95) harness.performAction('s1_pen_dip'); }
  });

  // 3) Tilt teapot near teacup past 35° -> POURS STEAMING TEA!
  vrRig.registerProximityRule({
    id: 'vr_teapot_tilt_pour',
    sourceId: 'porcelain_teapot',
    targetId: 'teacup_saucer',
    radius: 0.26,
    minTiltDeg: 35,
    requireGrabbed: true,
    onEnter: () => { if (harness.state.teapot_fill > 0.1) harness.performAction('s3_pour_tea'); }
  });

  // 4) Hold lit candle near incense stick -> IGNITES SANDALWOOD INCENSE!
  vrRig.registerProximityRule({
    id: 'vr_candle_ignite_incense',
    sourceId: 'candle',
    targetId: 'incense_burner',
    radius: 0.18,
    requireGrabbed: true,
    onEnter: () => { if (harness.state.candle_lit && !harness.state.incense_lit) harness.performAction('s12_incense_ignite'); }
  });

  // Grand Nocturnal Multi-Object Combos
  harness.registerAction('s15_combo_rainy_lofi_tea', {
    label: 'Combo 4: Rainstorm + Lo-Fi Radio + Pour Tea + Write Journal',
    tier: 'combo', entities: ['window', 'tube_radio', 'porcelain_teapot', 'teacup_saucer', 'fountain_pen', 'leather_journal'],
    physicsLaw: 'Coupled rain-on-glass acoustics, 3D radio broadcast, thermal tea pour & ink writing',
    execute: (s) => {
      s.grid_power = true; s.lamp_lit = true;
      s.rainstorm_active = true; s.clouds_clear = false;
      s.radio_on = true; s.radio_station = 1;
      s.tea_cup_fill = 0.82; s.tea_temp_c = 85.0;
      s.inkwell_open = true; s.pen_ink_pct = 80;
      s.radiator_valve_open = true;
      audio.playPour(refs.teacupGroup.position, { pitch: 680, duration: 0.8, volume: 0.26 });
      return { note: 'Cozy Storm Combo: Midnight rain tapping glass, Lo-Fi radio glowing, hot tea steaming & steam radiator warming!' };
    }
  });

  harness.registerAction('s15_combo_candle_seal_incense', {
    label: 'Combo 5: Candlelight + Light Incense + Wax Seal Letter + Chime',
    tier: 'combo', entities: ['candle', 'incense_burner', 'wax_seal_letter', 'mantel_clock'],
    physicsLaw: 'Thermal flame transfer ignites incense & melts wax for crest seal under midnight chimes',
    execute: (s) => {
      s.grid_power = false; s.lamp_lit = false;
      s.candle_lit = true; s.candle_wax_pool_mm = 4.5;
      s.incense_lit = true;
      s.envelope_sealed = true;
      s.clouds_clear = true; s.curtains_open = 1.0;
      harness.performAction('s4_clock_chime');
      return { note: 'Candlelight Ritual: Power out, moonlight streaming, sandalwood incense glowing, letter wax-sealed & clock chiming!' };
    }
  });

  // Additional closeup camera presets
  harness.registerCameraPreset('closeup_tea_radio', { position: [0.42, 0.30, 0.50], target: [0.64, 0.08, -0.06], fov: 40 });
  harness.registerCameraPreset('closeup_journal_pen', { position: [-0.08, 0.34, 0.66], target: [-0.14, 0.04, 0.26], fov: 40 });
  harness.registerCameraPreset('closeup_clock_globe', { position: [-0.46, 0.32, 0.42], target: [-0.50, 0.12, -0.22], fov: 42 });

  // =========================================================================
  // CONTINUOUS PHYSICS TICK FOR STUDY ROUNDS 11–15
  // =========================================================================
  onTick((dt, t) => {
    const s = harness.state;

    // R11: Room thermal balance ODE (steam radiator vs cold open midnight window)
    const heatIn = s.radiator_valve_open ? 0.55 : 0.0;
    const coldLoss = (0.04 + s.window_sash_open * 0.42) * (s.room_temp_c - 8.0) * 0.08;
    s.room_temp_c = Math.max(10.0, Math.min(26.5, s.room_temp_c + (heatIn - coldLoss) * dt));
    radValveWheel.rotation.z += ((s.radiator_valve_open ? 1.8 : 0) - radValveWheel.rotation.z) * Math.min(1, dt * 8);
    audio.updateLoop('radiator_hiss', { volume: s.radiator_valve_open ? 0.045 : 0.0, freq: 3400 + Math.sin(t * 3) * 280 });
    if (s.radiator_valve_open) {
      pipeClankTimer -= dt;
      if (pipeClankTimer <= 0) {
        pipeClankTimer = 5.0 + Math.random() * 6.0;
        audio.playImpact(radGroup.position, 0.9, 'metal');
      }
    }

    // R12: Sandalwood incense ember pulse + continuous rising smoke curl!
    if (s.incense_lit && s.incense_remaining > 0.02) {
      s.incense_remaining = Math.max(0.02, s.incense_remaining - dt * 0.002);
      emberMat.emissiveIntensity = 2.4 + Math.sin(t * 9) * 0.5;
      if (Math.random() < 0.16 && refs.spawnSmoke) {
        refs.spawnSmoke(incGroup.position.clone().add(new THREE.Vector3(0.038, 0.125, 0)), 1);
      }
    } else {
      emberMat.emissiveIntensity = 0.0;
    }

    // R13: Paper airplane gliding arc deflected by open window wind_draft_mps!
    if (planeFlightT > 0) {
      planeFlightT += dt * 0.48;
      if (planeFlightT >= 1.0) {
        planeFlightT = 0; s.plane_in_flight = false;
        if (!vrRig.isEntityManuallyMoved('paper_airplane')) {
          planeGroup.position.set(0.14, 0.008, 0.13);
          planeGroup.rotation.set(0, -0.65, 0);
        }
      } else {
        const u = planeFlightT;
        const windPush = (s.wind_draft_mps || 0) * 0.22;
        const arcY = 0.02 + Math.sin(u * Math.PI) * (0.42 + windPush * 0.4);
        const arcX = 0.14 - Math.sin(u * Math.PI * 2) * 0.48 + windPush * Math.sin(u * Math.PI);
        const arcZ = 0.13 - Math.sin(u * Math.PI) * 0.35;
        planeGroup.position.set(arcX, arcY, arcZ);
        planeGroup.rotation.set(Math.cos(u * Math.PI) * 0.35, -0.65 + u * Math.PI * 2, Math.sin(u * Math.PI * 2) * 0.45);
      }
    }

    // R14: Breaker switch visual toggle
    brkSwitch.rotation.x = s.grid_power ? -0.32 : 0.32;
  });

  onReset(() => {
    incGroup.position.set(0.18, 0.0, -0.22);
    planeGroup.position.set(0.14, 0.008, 0.13);
    planeFlightT = 0;
  });
}
