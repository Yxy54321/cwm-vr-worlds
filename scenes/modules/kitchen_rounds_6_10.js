import * as THREE from '../../vendor/three/three.module.min.js';
import { GeometryCraft } from '../../harness/asset_craft.js';
import { PhotoMaterials, PhotoShaders } from '../../harness/photoreal_engine.js';

/**
 * Kitchen Sink Incremental Realism — Rounds 6 to 10
 *  R6: Wall Switch Plate: Garbage Disposal Motor + GFCI Electrical Outlet (Test/Reset interlock!)
 *  R7: Gooseneck Electric Kettle on Power Base (Heating ODE 22°C -> 100°C, Steam Whistle, Pour)
 *  R8: Mechanical Stainless Kitchen Timer (Wind-Up Spring, Real 1Hz Tick Audio, Ringing Bell)
 *  R9: Sunlit Kitchen Window Behind Sink: Casement Latch, Wooden Venetian Blinds & Dynamic Condensation Fog
 * R10: Openable Under-Sink Shaker Cabinets, Chrome P-Trap & Live Hot/Cold Angle Shutoff Valves!
 */
export function installKitchenRounds6To10(ctx) {
  const { scene, harness, vrRig, refs, onTick, onReset } = ctx;
  const audio = vrRig.audio;

  harness.addInitialState({
    gfci_power_ok: true,
    disposal_on: false,
    kettle_water_fill: 0.65,
    kettle_heating: false,
    kettle_temp_c: 22.0,
    timer_seconds: 0.0,
    timer_ringing: false,
    blinds_tilt_deg: 25.0,
    blinds_raised: 0.15,
    window_open: false,
    window_fog: 0.0,
    window_wipe: 0.0,
    cabinet_left_open: false,
    cabinet_right_open: false,
    valve_hot_open: true,
    valve_cold_open: true
  });

  // =========================================================================
  // ROUND 6: WALL DISPOSAL SWITCH + GFCI OUTLET PLATE + SPINNING SHREDDER
  // =========================================================================
  const switchPlate = new THREE.Group();
  switchPlate.position.set(-0.56, 0.25, -0.432);
  const plateWhiteMat = new THREE.MeshPhysicalMaterial({ color: '#f3f2ed', roughness: 0.24, clearcoat: 0.5 });
  const plateBody = new THREE.Mesh(GeometryCraft.beveledBox(0.118, 0.114, 0.010, { radius: 0.005, bevel: 0.002 }), plateWhiteMat);
  plateBody.rotation.x = Math.PI / 2; plateBody.position.z = 0.005;
  switchPlate.add(plateBody);

  // Disposal rocker switch (left half of plate)
  const disposalRocker = new THREE.Mesh(
    GeometryCraft.beveledBox(0.028, 0.056, 0.014, { radius: 0.003, bevel: 0.002 }),
    new THREE.MeshStandardMaterial({ color: '#eef0f3', roughness: 0.32 })
  );
  disposalRocker.position.set(-0.028, -0.028, 0.008);
  switchPlate.add(disposalRocker);

  // GFCI Outlet (right half) + live green/red status LED + Test/Reset buttons
  const gfciLedMat = new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 1.8 });
  const gfciLed = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.004), gfciLedMat);
  gfciLed.position.set(0.028, 0.032, 0.011);
  switchPlate.add(gfciLed);
  const darkSlot = new THREE.MeshStandardMaterial({ color: '#1a1e24', roughness: 0.8 });
  for (const sy of [0.014, -0.024]) {
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.011, 0.004), darkSlot);
    s1.position.set(0.021, sy, 0.011); switchPlate.add(s1);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.009, 0.004), darkSlot);
    s2.position.set(0.035, sy, 0.011); switchPlate.add(s2);
  }
  scene.add(switchPlate);

  // Recessed spinning disposal impeller inside sink drain well!
  const disposalBlades = new THREE.Group();
  disposalBlades.position.set(0.01, -0.205, 0.045);
  const bladeSteel = new THREE.MeshStandardMaterial({ color: '#6b7280', metalness: 0.9, roughness: 0.35 });
  const dDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.004, 18), bladeSteel);
  const dLug1 = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.006, 0.008), bladeSteel);
  const dLug2 = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.006, 0.052), bladeSteel);
  disposalBlades.add(dDisc, dLug1, dLug2);
  scene.add(disposalBlades);

  audio.registerContinuousLoop('disposal_motor', { filterType: 'bandpass', freq: 185, Q: 2.2, pos: [0.01, -0.24, 0.045], refDistance: 0.65 });

  harness.registerEntity('wall_switch_gfci', {
    object3D: switchPlate, category: 'architecture', label: 'Disposal Switch & GFCI Outlet',
    interactable: true, physics: { material: 'plastic', mass_kg: 0.3 }
  });

  harness.registerEdge('wall_switch_gfci', 'sink_drain', {
    label: 'Garbage Disposal Motor Shred & Suction',
    mechanism: 'Energized disposal spins drain shredder blades, unclogs residue & accelerates draining',
    physicsLaw: 'GFCI_ok && switch_on => omega_blades = 1800 RPM; clog -> 0'
  });

  harness.registerAction('r6_disposal_toggle', {
    label: 'R6 Disposal: Flip Wall Switch ON/OFF',
    tier: 'edge', entities: ['wall_switch_gfci', 'sink_drain'],
    physicsLaw: 'Electrical circuit drives 0.5HP induction motor under drain',
    precondition: (s) => (s.disposal_on || s.gfci_power_ok) ? { ok: true } : { ok: false, reason: 'GFCI outlet is tripped! Press GFCI Reset first.' },
    execute: (s) => {
      s.disposal_on = !s.disposal_on;
      if (s.disposal_on) s.drain_clog_factor = 0.0;
      audio.playSwitchSnap(switchPlate.position, { heavy: true });
      return { note: s.disposal_on ? 'Garbage disposal roaring ON! Unclogging drain & grinding residue.' : 'Garbage disposal switched OFF.' };
    }
  });

  harness.registerAction('r6_gfci_test_reset', {
    label: 'R6 GFCI Outlet: Trip Test / Reset Breaker',
    tier: 'node', entities: ['wall_switch_gfci'],
    physicsLaw: 'Ground-fault interrupter disconnects kitchen branch power immediately',
    execute: (s) => {
      s.gfci_power_ok = !s.gfci_power_ok;
      if (!s.gfci_power_ok) { s.disposal_on = false; s.kettle_heating = false; }
      audio.playSwitchSnap(switchPlate.position, { heavy: true });
      return { note: s.gfci_power_ok ? 'GFCI Reset: Kitchen 120V circuit restored (Green LED).' : 'GFCI Tripped! Disposal & Kettle power cut off safely.' };
    }
  });

  vrRig.registerEntityClickHandler('wall_switch_gfci', () => harness.performAction('r6_disposal_toggle'));

  // =========================================================================
  // ROUND 7: GOOSENECK ELECTRIC KETTLE ON POWER BASE (22°C -> 100°C BOIL ODE)
  // =========================================================================
  const kettleBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.076, 0.016, 32),
    new THREE.MeshStandardMaterial({ color: '#1b1e23', roughness: 0.34, metalness: 0.25 })
  );
  kettleBase.position.set(0.64, 0.008, -0.22);
  kettleBase.castShadow = true; kettleBase.receiveShadow = true;
  scene.add(kettleBase);

  const kettleLedMat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#f97316', emissiveIntensity: 0.0 });
  const kettleLed = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.005, 0.006), kettleLedMat);
  kettleLed.position.set(0.64, 0.011, -0.146);
  scene.add(kettleLed);

  const kettleGroup = new THREE.Group();
  kettleGroup.position.set(0.64, 0.016, -0.22);

  const matteBlackMat = new THREE.MeshPhysicalMaterial({ color: '#1c2026', roughness: 0.36, metalness: 0.45, clearcoat: 0.18 });
  const kettleProf = [
    [0.0, 0.0], [0.064, 0.0], [0.068, 0.014], [0.064, 0.095], [0.052, 0.155], [0.048, 0.162], [0.045, 0.155]
  ];
  const kettleBody = new THREE.Mesh(GeometryCraft.sculptedLathe(kettleProf, 36), matteBlackMat);
  kettleBody.castShadow = true; kettleBody.receiveShadow = true;
  kettleGroup.add(kettleBody);

  // Walnut lid knob + lid rim
  const walnutAccent = PhotoMaterials.walnutWoodRich({ repeat: [1, 1] });
  const kettleLid = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.048, 0.008, 28), matteBlackMat);
  kettleLid.position.y = 0.162; kettleGroup.add(kettleLid);
  const kettleKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.011, 0.018, 18), walnutAccent);
  kettleKnob.position.y = 0.175; kettleGroup.add(kettleKnob);

  // Elegant curved gooseneck pour-over spout
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.058, 0.032, 0),
    new THREE.Vector3(-0.098, 0.052, 0),
    new THREE.Vector3(-0.105, 0.125, 0),
    new THREE.Vector3(-0.124, 0.155, 0)
  ]);
  const kettleSpout = new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 24, 0.0072, 12, false), matteBlackMat);
  kettleSpout.castShadow = true;
  kettleGroup.add(kettleSpout);

  // Ergonomic angled counterweight handle
  const kHandleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.054, 0.142, 0),
    new THREE.Vector3(0.102, 0.132, 0),
    new THREE.Vector3(0.108, 0.048, 0),
    new THREE.Vector3(0.062, 0.030, 0)
  ]);
  const kettleHandle = new THREE.Mesh(new THREE.TubeGeometry(kHandleCurve, 20, 0.0085, 12, false), walnutAccent);
  kettleHandle.castShadow = true;
  kettleGroup.add(kettleHandle);

  // Kettle boil steam puffs
  const kSteamPuffs = [];
  const kSteamTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,255,255,0.65)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: kSteamTex, transparent: true, opacity: 0, depthWrite: false }));
    sp.scale.setScalar(0.05);
    sp.userData.nonPhysical = true;
    kettleGroup.add(sp);
    kSteamPuffs.push({ sp, phase: i / 8 });
  }

  scene.add(kettleGroup);
  refs.kettleGroup = kettleGroup;
  audio.registerContinuousLoop('kettle_boil', { filterType: 'bandpass', freq: 1100, Q: 1.8, pos: [0.64, 0.14, -0.22], refDistance: 0.6 });
  let kettlePourAnim = 0;

  harness.registerEntity('electric_kettle', {
    object3D: kettleGroup, category: 'prop', label: 'Gooseneck Electric Kettle',
    supportedBy: 'countertop', interactable: true,
    physics: { material: 'metal', mass_kg: 1.15, friction: 0.45, restitution: 0.14 }
  });
  vrRig.registerMovable('electric_kettle');

  harness.registerEdge('electric_kettle', 'wall_switch_gfci', {
    label: '1500W Resistive Heating Circuit',
    mechanism: 'Kettle boil requires live GFCI circuit + internal water; auto-shuts off at 100°C',
    physicsLaw: 'm*c_p * dT/dt = P_heater - h*A*(T - T_amb); stop at T >= 100C'
  });

  harness.registerAction('r7_kettle_boil', {
    label: 'R7 Kettle: Switch Boil ON/OFF (100°C)',
    tier: 'edge', entities: ['electric_kettle', 'wall_switch_gfci'],
    physicsLaw: '1500W immersion coil heats water continuously 22°C -> 100°C with acoustic cavitation',
    precondition: (s) => {
      if (!s.gfci_power_ok) return { ok: false, reason: 'GFCI outlet tripped — reset power first.' };
      if (s.kettle_water_fill < 0.1) return { ok: false, reason: 'Kettle is empty (dry-boil safety cutoff) — refill first.' };
      return { ok: true };
    },
    execute: (s) => {
      s.kettle_heating = !s.kettle_heating;
      audio.playSwitchSnap(kettleGroup.position, { heavy: false });
      return { note: s.kettle_heating ? 'Electric kettle heating ON — listen to simmer ramp toward 100°C boil!' : 'Kettle heater switched OFF.' };
    }
  });

  harness.registerAction('r7_kettle_refill', {
    label: 'R7 Kettle: Refill With Fresh Water',
    tier: 'edge', entities: ['electric_kettle', 'faucet'],
    physicsLaw: 'Refilling blends cold tap water with residual kettle thermal mass',
    precondition: (s) => s.faucet_flow_actual > 0.05 ? { ok: true } : { ok: false, reason: 'Turn on the faucet first to refill the kettle.' },
    execute: (s) => {
      s.kettle_water_fill = 0.95;
      s.kettle_temp_c = s.kettle_temp_c * 0.3 + s.water_temp_target_c * 0.7;
      audio.playPour(kettleGroup.position, { pitch: 480, duration: 0.8, volume: 0.28 });
      return { note: `Refilled electric kettle (95% full, ${s.kettle_temp_c.toFixed(0)}°C).` };
    }
  });

  harness.registerAction('r7_kettle_pour_mug', {
    label: 'R7 Kettle: Pour Hot Water Into Coffee Mug',
    tier: 'edge', entities: ['electric_kettle', 'coffee_mug'],
    physicsLaw: 'Precision gooseneck pour transfers hot water volume & thermal energy into mug',
    precondition: (s) => s.kettle_water_fill > 0.12 ? { ok: true } : { ok: false, reason: 'Kettle is empty — refill it first.' },
    execute: (s) => {
      s.kettle_water_fill = Math.max(0, s.kettle_water_fill - 0.30);
      s.mug_fill = Math.min(1.0, s.mug_fill + 0.75);
      s.mug_temp_c = s.kettle_temp_c;
      kettlePourAnim = 1.2;
      audio.playPour(refs.mugGroup.position, { pitch: 660, duration: 0.85, volume: 0.30 });
      if (s.kettle_temp_c > 75) audio.playSteamBurst(refs.mugGroup.position, { duration: 0.45, volume: 0.16 });
      return { note: `Poured ${s.kettle_temp_c.toFixed(0)}°C gooseneck water into porcelain mug!` };
    }
  });

  vrRig.registerEntityClickHandler('electric_kettle', () => {
    if (harness.state.kettle_temp_c > 82 && harness.state.kettle_water_fill > 0.15) harness.performAction('r7_kettle_pour_mug');
    else harness.performAction('r7_kettle_boil');
  });

  // =========================================================================
  // ROUND 8: MECHANICAL STAINLESS KITCHEN TIMER (WIND-UP + TICK + BELL RING!)
  // =========================================================================
  const timerGroup = new THREE.Group();
  timerGroup.position.set(0.26, 0.0, -0.31);

  const timerBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.035, 0.022, 28),
    new THREE.MeshStandardMaterial({ color: '#c4cbd3', metalness: 0.92, roughness: 0.24 })
  );
  timerBase.position.y = 0.011; timerBase.castShadow = true;
  timerGroup.add(timerBase);

  // Rotating numbered dial dome
  const cDial = document.createElement('canvas'); cDial.width = 512; cDial.height = 128;
  const dCtx = cDial.getContext('2d');
  dCtx.fillStyle = '#dde3ea'; dCtx.fillRect(0, 0, 512, 128);
  dCtx.fillStyle = '#1e293b'; dCtx.font = 'bold 26px sans-serif'; dCtx.textAlign = 'center';
  for (let i = 0; i < 12; i++) {
    const x = (i / 12) * 512 + 20;
    dCtx.fillRect(x, 10, 3, 28);
    dCtx.fillText(`${i * 5}`, x, 72);
  }
  const dialTex = new THREE.CanvasTexture(cDial); dialTex.colorSpace = THREE.SRGBColorSpace;
  const timerDial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.031, 0.032, 0.032, 28),
    new THREE.MeshStandardMaterial({ map: dialTex, metalness: 0.65, roughness: 0.30 })
  );
  timerDial.position.y = 0.039; timerDial.castShadow = true;
  timerGroup.add(timerDial);
  const timerCap = new THREE.Mesh(new THREE.SphereGeometry(0.031, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), timerBase.material);
  timerCap.position.y = 0.055; timerCap.scale.y = 0.45;
  timerGroup.add(timerCap);
  // Red fixed pointer indicator
  const redTick = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.010, 0.004), new THREE.MeshStandardMaterial({ color: '#dc2626' }));
  redTick.position.set(0, 0.022, 0.035);
  timerGroup.add(redTick);
  scene.add(timerGroup);
  refs.timerGroup = timerGroup;
  let timerTickAccum = 0, timerTock = false, timerRingTimer = 0;

  harness.registerEntity('kitchen_timer', {
    object3D: timerGroup, category: 'prop', label: 'Mechanical Kitchen Timer',
    supportedBy: 'countertop', interactable: true,
    physics: { material: 'metal', mass_kg: 0.19, friction: 0.48, restitution: 0.20 }
  });
  vrRig.registerMovable('kitchen_timer');

  harness.registerAction('r8_timer_wind_15', {
    label: 'R8 Timer: Wind Dial (+15 sec)',
    tier: 'node', entities: ['kitchen_timer'],
    physicsLaw: 'Torsion mainspring unwinds at 1Hz via mechanical escapement -> bell strike at t=0',
    execute: (s) => {
      s.timer_seconds = Math.min(60, s.timer_seconds + 15);
      s.timer_ringing = false;
      audio.playClick(timerGroup.position, { pitch: 1650, volume: 0.24 });
      setTimeout(() => audio.playClick(timerGroup.position, { pitch: 1850, volume: 0.20 }), 65);
      return { note: `Wound kitchen timer to ${Math.ceil(s.timer_seconds)}s — escapement ticking live!` };
    }
  });

  harness.registerAction('r8_timer_ring_now', {
    label: 'R8 Timer: Trigger Bell Ring',
    tier: 'node', entities: ['kitchen_timer'],
    physicsLaw: 'Escapement release strikes brass dome bell producing harmonic overtones',
    execute: (s) => {
      s.timer_seconds = 0;
      s.timer_ringing = true;
      timerRingTimer = 1.6;
      audio.playBellRing(timerGroup.position, { pitch: 2040, duration: 1.5, volume: 0.30 });
      return { note: 'DINGGG! Mechanical kitchen timer bell ringing!' };
    }
  });

  vrRig.registerEntityClickHandler('kitchen_timer', () => harness.performAction('r8_timer_wind_15'));

  // =========================================================================
  // ROUND 9: SUNLIT KITCHEN WINDOW + WOODEN VENETIAN BLINDS + STEAM FOG GLASS
  // =========================================================================
  const winGroup = new THREE.Group();
  winGroup.position.set(0.0, 0.54, -0.405);

  const frameWoodMat = PhotoMaterials.walnutWoodRich({ base: [120, 82, 48], dark: [64, 40, 20], light: [158, 112, 68], repeat: [2, 2] });
  const winW = 0.86, winH = 0.54;
  // Outer recessed timber casement frame
  const topF = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.06, 0.036, 0.048), frameWoodMat); topF.position.set(0, winH / 2 + 0.015, 0);
  const botF = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.09, 0.032, 0.072), frameWoodMat); botF.position.set(0, -winH / 2 - 0.014, 0.012);
  const lefF = new THREE.Mesh(new THREE.BoxGeometry(0.036, winH, 0.048), frameWoodMat); lefF.position.set(-winW / 2 - 0.016, 0, 0);
  const rigF = new THREE.Mesh(new THREE.BoxGeometry(0.036, winH, 0.048), frameWoodMat); rigF.position.set(winW / 2 + 0.016, 0, 0);
  winGroup.add(topF, botF, lefF, rigF);

  // Animated Daylight Garden Bokeh Vista behind glass!
  const gardenMat = PhotoShaders.daylightGardenBackdrop();
  const gardenPane = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), gardenMat);
  gardenPane.position.set(0, 0, -0.022);
  gardenPane.userData.nonPhysical = true;
  winGroup.add(gardenPane);

  // Openable pivoted glass sash with dynamic condensation/steam shader!
  const sashPivot = new THREE.Group();
  sashPivot.position.set(-winW / 2, 0, -0.005);
  const condGlassMat = PhotoShaders.condensationGlass({ tint: '#e4f3fc' });
  const sashGlass = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.02, winH - 0.02), condGlassMat);
  sashGlass.position.set(winW / 2, 0, 0);
  sashGlass.userData.nonPhysical = true;
  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.018, winH - 0.02, 0.018), frameWoodMat);
  mullionV.position.set(winW / 2, 0, 0.004);
  const sashLatch = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.045, 0.016), new THREE.MeshStandardMaterial({ color: '#c9a45c', metalness: 0.88, roughness: 0.25 }));
  sashLatch.position.set(winW - 0.025, -0.02, 0.014);
  sashPivot.add(sashGlass, mullionV, sashLatch);
  winGroup.add(sashPivot);

  // Tiltable & Raisable Wooden Venetian Blinds (12 individual basswood slats!)
  const blindsGroup = new THREE.Group();
  blindsGroup.position.set(0, winH / 2 - 0.02, 0.016);
  const blindSlats = [];
  const slatMat = new THREE.MeshStandardMaterial({ color: '#d8be96', roughness: 0.52 });
  for (let i = 0; i < 12; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.02, 0.004, 0.028), slatMat);
    slat.position.set(0, -0.022 - i * 0.042, 0);
    slat.castShadow = true;
    blindsGroup.add(slat);
    blindSlats.push(slat);
  }
  winGroup.add(blindsGroup);
  scene.add(winGroup);
  refs.kitchenWindow = winGroup;
  refs.condGlassMat = condGlassMat;
  refs.gardenMat = gardenMat;

  audio.registerContinuousLoop('outside_breeze', { filterType: 'bandpass', freq: 620, Q: 1.4, pos: [0, 0.56, -0.45], refDistance: 1.0 });

  harness.registerEntity('kitchen_window', {
    object3D: winGroup, category: 'architecture', label: 'Kitchen Window & Basswood Blinds',
    interactable: true, physics: { material: 'glass', mass_kg: 12 }
  });

  harness.registerEdge('kitchen_window', 'faucet', {
    label: 'Hot Steam Window Condensation & Ventilation',
    mechanism: 'Hot sink/kettle steam fogs window glass; opening casement clears condensation with outdoor breeze',
    physicsLaw: 'dFog/dt = +k_steam * I(T>44C) - k_vent * window_open'
  });

  harness.registerAction('r9_blinds_tilt', {
    label: 'R9 Blinds: Tilt Slats (Open / Diffused / Shut)',
    tier: 'node', entities: ['kitchen_window'],
    physicsLaw: 'Slat angle modulates direct solar irradiance entering kitchen',
    execute: (s) => {
      s.blinds_tilt_deg = s.blinds_tilt_deg < 10 ? 45 : (s.blinds_tilt_deg < 60 ? 82 : 0);
      audio.playPaperRustle(winGroup.position, { volume: 0.22 });
      return { note: `Tilted wooden Venetian blinds to ${s.blinds_tilt_deg}°.` };
    }
  });

  harness.registerAction('r9_blinds_raise', {
    label: 'R9 Blinds: Raise / Lower Pull Cord',
    tier: 'node', entities: ['kitchen_window'],
    physicsLaw: 'Pulley lift compresses slat stack opening full garden daylight vista',
    execute: (s) => {
      s.blinds_raised = s.blinds_raised > 0.5 ? 0.08 : 0.85;
      audio.playNoiseBurst(winGroup.position, { freq: 1400, Q: 2.0, duration: 0.26, volume: 0.20 });
      return { note: s.blinds_raised > 0.5 ? 'Raised Venetian blinds high — full garden daylight!' : 'Lowered Venetian blinds over sink window.' };
    }
  });

  harness.registerAction('r9_window_toggle', {
    label: 'R9 Window: Unlatch & Open / Close Casement',
    tier: 'edge', entities: ['kitchen_window'],
    physicsLaw: 'Opening casement sash exchanges humid air, clearing fog & admitting outdoor breeze',
    execute: (s) => {
      s.window_open = !s.window_open;
      audio.playDoorThud(winGroup.position, { pitch: 240, volume: 0.22 });
      return { note: s.window_open ? 'Opened kitchen casement window — fresh cool breeze clearing steam!' : 'Latched kitchen window shut.' };
    }
  });

  harness.registerAction('r9_window_wipe_fog', {
    label: 'R9 Window: Wipe Steam Fog Clear',
    tier: 'node', entities: ['kitchen_window'],
    physicsLaw: 'Direct swipe clears condensed micro-droplet film across glass pane',
    execute: (s) => {
      s.window_wipe = 1.0;
      s.window_fog = Math.max(0, s.window_fog * 0.25);
      audio.playScrub(winGroup.position, { wet: true, volume: 0.20 });
      return { note: 'Wiped steam condensation clear from the window glass!' };
    }
  });

  vrRig.registerEntityClickHandler('kitchen_window', () => harness.performAction('r9_window_toggle'));

  // =========================================================================
  // ROUND 10: OPENABLE UNDER-SINK SHAKER CABINETS + CHROME P-TRAP + SHUTOFF VALVES!
  // =========================================================================
  const cabGroup = new THREE.Group();
  const cabWoodMat = PhotoMaterials.paintedPlasterWall({ color: [232, 230, 224], roughness: 0.52, repeat: [2, 2] });
  const cabDarkInner = new THREE.MeshStandardMaterial({ color: '#3b3732', roughness: 0.85 });

  // Under-counter cabinet carcass box (open in front so doors reveal plumbing!)
  const cabBack = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.84, 0.03), cabDarkInner);
  cabBack.position.set(0, -0.46, -0.42); cabGroup.add(cabBack);
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.03, 0.84), cabDarkInner);
  cabFloor.position.set(0, -0.86, 0.0); cabGroup.add(cabFloor);
  for (const sx of [-0.76, 0.76]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.84, 0.86), cabWoodMat);
    side.position.set(sx, -0.46, 0.01); cabGroup.add(side);
  }
  // Recessed dark toe-kick base
  const toeKick = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.10, 0.04), new THREE.MeshStandardMaterial({ color: '#24262b', roughness: 0.78 }));
  toeKick.position.set(0, -0.83, 0.36); cabGroup.add(toeKick);

  // Openable Left & Right Shaker Cabinet Doors with brushed brass pulls!
  const makeShakerDoor = (hingeX, dir) => {
    const piv = new THREE.Group();
    piv.position.set(hingeX, -0.41, 0.435);
    const doorW = 0.36, doorH = 0.72;
    const panel = new THREE.Mesh(GeometryCraft.beveledBox(doorW, doorH, 0.020, { radius: 0.004, bevel: 0.002 }), cabWoodMat);
    panel.position.set(dir * doorW / 2, -doorH / 2, -0.010);
    panel.castShadow = true; panel.receiveShadow = true;
    // Recessed inner shaker frame trim
    const inner = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.09, doorH - 0.10, 0.004), new THREE.MeshStandardMaterial({ color: '#dcd9d1', roughness: 0.56 }));
    inner.position.set(dir * doorW / 2, 0, 0.002);
    // Brass vertical bar pull
    const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.14, 12), new THREE.MeshStandardMaterial({ color: '#c8a352', metalness: 0.9, roughness: 0.24 }));
    pull.position.set(dir * (doorW - 0.038), 0.18, 0.024);
    piv.add(panel, inner, pull);
    return piv;
  };
  const doorLeftPivot = makeShakerDoor(-0.37, 1);
  const doorRightPivot = makeShakerDoor(0.37, -1);
  cabGroup.add(doorLeftPivot, doorRightPivot);
  // Fixed outer side drawers
  for (const fx of [-0.56, 0.56]) {
    const fPanel = new THREE.Mesh(GeometryCraft.beveledBox(0.36, 0.72, 0.020, { radius: 0.004, bevel: 0.002 }), cabWoodMat);
    fPanel.position.set(fx, -0.77, 0.425); cabGroup.add(fPanel);
  }

  // REAL UNDER-SINK PLUMBING BAY: Garbage Disposal Cylinder + Chrome P-Trap + Hot/Cold Shutoff Valves!
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#dce2e8', metalness: 0.96, roughness: 0.14 });
  const disposalCan = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.068, 0.22, 24), new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.45, metalness: 0.4 }));
  disposalCan.position.set(0.01, -0.32, 0.045); cabGroup.add(disposalCan);

  // Chrome P-Trap U-Bend curving back into wall drain!
  const pTrapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.01, -0.36, 0.045),
    new THREE.Vector3(0.11, -0.36, 0.045),
    new THREE.Vector3(0.11, -0.54, 0.045),
    new THREE.Vector3(0.11, -0.60, -0.04),
    new THREE.Vector3(0.11, -0.52, -0.14),
    new THREE.Vector3(0.11, -0.52, -0.40)
  ]);
  cabGroup.add(new THREE.Mesh(new THREE.TubeGeometry(pTrapCurve, 32, 0.020, 14, false), chromeMat));

  // Red (Hot) & Blue (Cold) Quarter-Turn Angle Shutoff Valves + Braided Supply Lines!
  const makeShutoffValve = (x, color) => {
    const vg = new THREE.Group();
    vg.position.set(x, -0.56, -0.36);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.055, 14), chromeMat);
    body.rotation.x = Math.PI / 2; vg.add(body);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.012, 0.012), new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.3 }));
    handle.position.set(0, 0, 0.032);
    vg.add(handle);
    // Braided stainless supply line running up to faucet deck!
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.015, 0.0),
      new THREE.Vector3(x * 0.2, 0.18, 0.08),
      new THREE.Vector3(-x * 0.75, 0.54, 0.14)
    ]);
    vg.add(new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 18, 0.006, 8, false), new THREE.MeshStandardMaterial({ color: '#9ca3af', metalness: 0.82, roughness: 0.42 })));
    return { vg, handle };
  };
  const hotValve = makeShutoffValve(-0.18, '#dc2626');
  const coldValve = makeShutoffValve(0.18, '#2563eb');
  cabGroup.add(hotValve.vg, coldValve.vg);
  scene.add(cabGroup);
  refs.cabGroup = cabGroup;

  harness.registerEntity('under_sink_cabinet', {
    object3D: cabGroup, category: 'architecture', label: 'Under-Sink Shaker Cabinet & Plumbing',
    interactable: true, physics: { material: 'wood', mass_kg: 38 }
  });

  harness.registerEdge('under_sink_cabinet', 'faucet', {
    label: 'Hydraulic Supply Line Pressure Gate',
    mechanism: 'Closing Red/Blue under-sink angle valves physically shuts off hot or cold faucet water',
    physicsLaw: 'Q_max = 0.5*(valve_hot + valve_cold); T_actual constrained by open supply lines'
  });

  harness.registerAction('r10_cabinet_doors', {
    label: 'R10 Cabinet: Open / Close Under-Sink Doors',
    tier: 'node', entities: ['under_sink_cabinet'],
    physicsLaw: 'Damped euro-hinges swing shaker doors open revealing chrome P-trap & valves',
    execute: (s) => {
      const open = !(s.cabinet_left_open && s.cabinet_right_open);
      s.cabinet_left_open = open; s.cabinet_right_open = open;
      audio.playDoorThud(new THREE.Vector3(0, -0.45, 0.44), { pitch: open ? 230 : 175, volume: 0.28 });
      return { note: open ? 'Opened under-sink shaker doors — inspect chrome P-trap, disposal & angle valves!' : 'Closed under-sink cabinet doors.' };
    }
  });

  harness.registerAction('r10_valve_hot', {
    label: 'R10 Valve: Turn RED Hot Water Shutoff',
    tier: 'edge', entities: ['under_sink_cabinet', 'faucet'],
    physicsLaw: 'Quarter-turn ball valve isolates hot domestic water riser',
    precondition: (s) => s.cabinet_left_open ? { ok: true } : { ok: false, reason: 'Open the under-sink cabinet doors first to reach the shutoff valves.' },
    execute: (s) => {
      s.valve_hot_open = !s.valve_hot_open;
      audio.playClick(new THREE.Vector3(-0.18, -0.56, -0.36), { pitch: 680, volume: 0.28 });
      return { note: s.valve_hot_open ? 'RED Hot shutoff valve OPEN — hot water restored.' : 'RED Hot shutoff valve CLOSED — faucet limited to cold supply!' };
    }
  });

  harness.registerAction('r10_valve_cold', {
    label: 'R10 Valve: Turn BLUE Cold Water Shutoff',
    tier: 'edge', entities: ['under_sink_cabinet', 'faucet'],
    physicsLaw: 'Quarter-turn ball valve isolates cold domestic water riser',
    precondition: (s) => s.cabinet_right_open ? { ok: true } : { ok: false, reason: 'Open the under-sink cabinet doors first to reach the shutoff valves.' },
    execute: (s) => {
      s.valve_cold_open = !s.valve_cold_open;
      audio.playClick(new THREE.Vector3(0.18, -0.56, -0.36), { pitch: 720, volume: 0.28 });
      return { note: s.valve_cold_open ? 'BLUE Cold shutoff valve OPEN — cold water restored.' : 'BLUE Cold shutoff valve CLOSED — faucet limited to hot supply!' };
    }
  });

  vrRig.registerEntityClickHandler('under_sink_cabinet', () => harness.performAction('r10_cabinet_doors'));

  // =========================================================================
  // CONTINUOUS PHYSICS TICK FOR ROUNDS 6–10
  // =========================================================================
  onTick((dt, t) => {
    const s = harness.state;

    // R6: Disposal switch, GFCI LED, blade rotation, basin vibration & audio
    disposalRocker.rotation.x = s.disposal_on ? -0.26 : 0.26;
    gfciLedMat.color.set(s.gfci_power_ok ? '#22c55e' : '#ef4444');
    gfciLedMat.emissive.set(s.gfci_power_ok ? '#22c55e' : '#ef4444');
    if (s.disposal_on && s.gfci_power_ok) {
      disposalBlades.rotation.y += dt * 48.0;
      if (s.water_level_m > 0.002) s.water_level_m = Math.max(0, s.water_level_m - dt * 0.045);
      audio.updateLoop('disposal_motor', { volume: 0.30, freq: 165 + Math.sin(t * 42) * 35 + (s.water_level_m > 0.01 ? 65 : 0) });
    } else {
      audio.updateLoop('disposal_motor', { volume: 0.0 });
    }

    // R7: Kettle heating ODE (22°C -> 100°C auto-cutoff + steam plume + boiling acoustic rumble)
    if (s.kettle_heating && s.gfci_power_ok && s.kettle_water_fill > 0.05) {
      s.kettle_temp_c = Math.min(100.0, s.kettle_temp_c + dt * (11.5 / Math.max(0.35, s.kettle_water_fill)));
      kettleLedMat.emissiveIntensity = 2.2;
      if (s.kettle_temp_c >= 99.8) {
        s.kettle_heating = false;
        audio.playSwitchSnap(kettleGroup.position, { heavy: true });
        audio.playSteamBurst(kettleGroup.position, { duration: 0.7, volume: 0.22 });
      }
    } else {
      kettleLedMat.emissiveIntensity = 0.0;
      s.kettle_temp_c = Math.max(22.0, s.kettle_temp_c - dt * 0.32);
    }
    const boilFrac = Math.max(0, (s.kettle_temp_c - 58) / 42);
    audio.updateLoop('kettle_boil', {
      volume: s.kettle_heating ? (0.04 + boilFrac * 0.24) : (boilFrac * 0.06),
      freq: 650 + boilFrac * 1850
    });
    for (const p of kSteamPuffs) {
      if (boilFrac > 0.15) {
        p.phase = (p.phase + dt * (0.45 + boilFrac * 0.5)) % 1.0;
        p.sp.visible = true;
        p.sp.position.set(-0.125 + Math.sin(t * 2 + p.phase * 6) * 0.015, 0.165 + p.phase * 0.22, 0);
        p.sp.scale.setScalar(0.03 + p.phase * 0.09);
        p.sp.material.opacity = Math.sin(p.phase * Math.PI) * boilFrac * 0.42;
      } else {
        p.sp.visible = false;
      }
    }
    if (kettlePourAnim > 0.01) {
      kettlePourAnim = Math.max(0, kettlePourAnim - dt * 1.15);
      const a = Math.sin(Math.min(1, kettlePourAnim) * Math.PI);
      if (!vrRig.isEntityManuallyMoved('electric_kettle')) {
        kettleGroup.rotation.z = a * 0.65;
        kettleGroup.position.y = 0.016 + a * 0.14;
      }
    }

    // R8: Kitchen timer countdown ODE + 1Hz spatial escapement tick + bell ring
    if (s.timer_seconds > 0) {
      s.timer_seconds = Math.max(0, s.timer_seconds - dt);
      timerTickAccum += dt;
      if (timerTickAccum >= 0.5) {
        timerTickAccum -= 0.5;
        timerTock = !timerTock;
        audio.playClockTick(timerGroup.position, { loud: true, tock: timerTock });
      }
      if (s.timer_seconds <= 0.001) {
        s.timer_seconds = 0;
        s.timer_ringing = true;
        timerRingTimer = 1.8;
        audio.playBellRing(timerGroup.position, { pitch: 2040, duration: 1.5, volume: 0.30 });
      }
    }
    timerDial.rotation.y = -(s.timer_seconds / 60) * Math.PI * 2;
    if (timerRingTimer > 0) {
      timerRingTimer = Math.max(0, timerRingTimer - dt);
      timerGroup.rotation.z = Math.sin(t * 68) * 0.04 * Math.min(1, timerRingTimer);
      if (timerRingTimer <= 0) { timerGroup.rotation.z = 0; s.timer_ringing = false; }
    }

    // R9: Window blinds tilt/raise, casement open angle, steam fog ODE & outdoor breeze audio
    gardenMat.uniforms.uTime.value = t;
    condGlassMat.uniforms.uTime.value = t;
    const steamSource = ((s.basin_water_temp_c > 42 && s.water_level_m > 0.005) ? 0.09 : 0) + (boilFrac > 0.4 ? 0.12 : 0);
    const ventCool = s.window_open ? 0.24 : 0.012;
    s.window_fog = Math.max(0, Math.min(1.0, s.window_fog + (steamSource - ventCool * s.window_fog) * dt));
    if (s.window_wipe > 0 && steamSource > 0.05) s.window_wipe = Math.max(0, s.window_wipe - dt * 0.08);
    condGlassMat.uniforms.uFog.value = s.window_fog;
    condGlassMat.uniforms.uWipe.value = s.window_wipe;

    const targetSashY = s.window_open ? -0.78 : 0.0;
    sashPivot.rotation.y += (targetSashY - sashPivot.rotation.y) * Math.min(1, dt * 6);
    const slatRad = THREE.MathUtils.degToRad(s.blinds_tilt_deg);
    const packScale = 1.0 - s.blinds_raised * 0.82;
    blindSlats.forEach((slat, i) => {
      slat.position.y += ((-0.022 - i * 0.042 * packScale) - slat.position.y) * Math.min(1, dt * 7);
      slat.rotation.x += (slatRad - slat.rotation.x) * Math.min(1, dt * 8);
    });
    audio.updateLoop('outside_breeze', { volume: s.window_open ? 0.09 : 0.0, freq: 540 + Math.sin(t * 0.7) * 140 });

    // R10: Under-sink cabinet door swing + shutoff valves physically gate faucet supply!
    const lTarget = s.cabinet_left_open ? -1.45 : 0.0;
    const rTarget = s.cabinet_right_open ? 1.45 : 0.0;
    doorLeftPivot.rotation.y += (lTarget - doorLeftPivot.rotation.y) * Math.min(1, dt * 7);
    doorRightPivot.rotation.y += (rTarget - doorRightPivot.rotation.y) * Math.min(1, dt * 7);
    hotValve.handle.rotation.z += ((s.valve_hot_open ? 0 : Math.PI / 2) - hotValve.handle.rotation.z) * Math.min(1, dt * 10);
    coldValve.handle.rotation.z += ((s.valve_cold_open ? 0 : Math.PI / 2) - coldValve.handle.rotation.z) * Math.min(1, dt * 10);

    // Physical hydraulic coupling: closed supply valves actually cap faucet flow & force temperature!
    if (!s.valve_hot_open && !s.valve_cold_open) {
      s.faucet_flow_actual *= Math.exp(-12 * dt);
    } else if (!s.valve_hot_open && s.water_temp_target_c > 24) {
      s.water_temp_target_c = 18.0;
    } else if (!s.valve_cold_open && s.water_temp_target_c < 45) {
      s.water_temp_target_c = 54.0;
    }
  });

  onReset(() => {
    kettleGroup.position.set(0.64, 0.016, -0.22);
    timerGroup.position.set(0.26, 0.0, -0.31);
    kettlePourAnim = 0; timerRingTimer = 0;
  });
}
