import * as THREE from '../../vendor/three/three.module.min.js';
import { GeometryCraft } from '../../harness/asset_craft.js';
import { PhotoMaterials } from '../../harness/photoreal_engine.js';

/**
 * Kitchen Sink Incremental Realism — Rounds 11 to 15
 * R11: Stainless Dish Drying Rack with Sloped Drainboard (Dock Dishes + Evaporation)
 * R12: Upright Paper Towel Roll (Tear-Off Sheets + Shrinking Roll + Blot Spills)
 * R13: Under-Cabinet Warm LED Task Light Bar & Dimmer Switch
 * R14: Herb Harvesting, Pot Terracotta Drip Saucer & Olive-Wood Salt Pinch Bowl
 * R15: Full 6-DoF VR Direct Proximity & Tilt Physics Symphony + Grand Multi-Object Combos!
 */
export function installKitchenRounds11To15(ctx) {
  const { scene, harness, vrRig, refs, onTick, onReset } = ctx;
  const audio = vrRig.audio;

  harness.addInitialState({
    rack_has_mug: false,
    paper_towel_sheets: 40,
    torn_sheet_on_counter: false,
    under_cabinet_light_mode: 1, // 0=Off, 1=Warm 2700K, 2=Bright 5000K
    basil_leaves_harvested: 0,
    salt_lid_open: false,
    salt_pinches_used: 0
  });

  // =========================================================================
  // ROUND 11: STAINLESS WIRE DISH DRYING RACK + ANGLED DRAIN TRAY
  // =========================================================================
  const rackGroup = new THREE.Group();
  rackGroup.position.set(0.57, 0.0, 0.27);
  const trayMat = new THREE.MeshPhysicalMaterial({ color: '#d9dde2', roughness: 0.34, clearcoat: 0.35 });
  const rackTray = new THREE.Mesh(GeometryCraft.beveledBox(0.28, 0.012, 0.22, { radius: 0.012, bevel: 0.003 }), trayMat);
  rackTray.receiveShadow = true; rackTray.castShadow = true;
  rackGroup.add(rackTray);

  const wireMat = new THREE.MeshStandardMaterial({ color: '#c8d0d8', metalness: 0.94, roughness: 0.20 });
  // Perimeter wire rail + vertical plate slots
  for (const rz of [-0.095, 0.095]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.26, 10), wireMat);
    bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.068, rz); rackGroup.add(bar);
  }
  for (let i = -3; i <= 3; i++) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.0024, 8, 20, Math.PI), wireMat);
    hoop.rotation.y = Math.PI / 2;
    hoop.position.set(i * 0.036, 0.014, 0);
    rackGroup.add(hoop);
  }
  scene.add(rackGroup);
  refs.rackGroup = rackGroup;
  vrRig.registerSurface({ id: 'drying_rack', y: 0.014, minX: 0.43, maxX: 0.71, minZ: 0.16, maxZ: 0.38, restitution: 0.16, friction: 0.55 });

  harness.registerEntity('drying_rack', {
    object3D: rackGroup, category: 'prop', label: 'Stainless Wire Drying Rack',
    supportedBy: 'countertop', interactable: true,
    physics: { material: 'metal', mass_kg: 0.92, friction: 0.58, restitution: 0.18 }
  });
  vrRig.registerMovable('drying_rack');

  harness.registerAction('r11_rack_dock_mug', {
    label: 'R11 Rack: Place / Remove Mug on Drying Rack',
    tier: 'edge', entities: ['drying_rack', 'coffee_mug'],
    physicsLaw: 'Elevated wire airflow accelerates convective film evaporation',
    execute: (s) => {
      s.rack_has_mug = !s.rack_has_mug;
      if (s.rack_has_mug) {
        s.mug_location = 'rack';
        refs.mugGroup.position.set(0.56, 0.014, 0.27);
        harness.setEntitySupport('coffee_mug', 'drying_rack');
      } else {
        s.mug_location = 'counter';
        refs.mugGroup.position.set(0.42, 0.0, 0.12);
        harness.setEntitySupport('coffee_mug', 'countertop');
      }
      audio.playImpact(rackGroup.position, 0.9, 'metal');
      return { note: s.rack_has_mug ? 'Placed coffee mug onto stainless drying rack — air drying faster!' : 'Took dry mug off drying rack.' };
    }
  });
  vrRig.registerEntityClickHandler('drying_rack', () => harness.performAction('r11_rack_dock_mug'));

  // =========================================================================
  // ROUND 12: COUNTERTOP PAPER TOWEL ROLL (SHRINKING DIAMETER + TEAR SHEET!)
  // =========================================================================
  const ptGroup = new THREE.Group();
  ptGroup.position.set(-0.69, 0.0, -0.27);
  const ptBase = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.072, 0.014, 28), wireMat);
  ptBase.position.y = 0.007; ptBase.castShadow = true; ptGroup.add(ptBase);
  const ptRod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.295, 16), wireMat);
  ptRod.position.y = 0.155; ptGroup.add(ptRod);

  const paperMat = new THREE.MeshStandardMaterial({ color: '#faf8f2', roughness: 0.95 });
  const ptRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.245, 32), paperMat);
  ptRoll.position.y = 0.138; ptRoll.castShadow = true; ptRoll.receiveShadow = true;
  ptGroup.add(ptRoll);
  const ptCore = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.247, 20), new THREE.MeshStandardMaterial({ color: '#9c7d5c', roughness: 0.9 }));
  ptCore.position.y = 0.138; ptGroup.add(ptCore);
  scene.add(ptGroup);

  // Torn paper towel sheet lying on counter when torn off
  const tornSheet = new THREE.Mesh(GeometryCraft.foldedFabric(0.14, 0.004, 0.14, { seed: 19 }), paperMat);
  tornSheet.position.set(-0.46, 0.001, 0.28);
  tornSheet.visible = false;
  scene.add(tornSheet);

  harness.registerEntity('paper_towel_roll', {
    object3D: ptGroup, category: 'prop', label: 'Stainless Paper Towel Roll',
    supportedBy: 'countertop', interactable: true,
    physics: { material: 'wood', mass_kg: 0.65, friction: 0.6, restitution: 0.12 }
  });
  vrRig.registerMovable('paper_towel_roll');

  harness.registerAction('r12_tear_paper_towel', {
    label: 'R12 Paper Towel: Tear Sheet & Blot Spill',
    tier: 'edge', entities: ['paper_towel_roll', 'countertop'],
    physicsLaw: 'Perforation tear reduces roll radius & absorbs surface water/grease',
    precondition: (s) => s.paper_towel_sheets > 0 ? { ok: true } : { ok: false, reason: 'Paper towel roll is down to the cardboard tube!' },
    execute: (s) => {
      s.paper_towel_sheets -= 1;
      s.torn_sheet_on_counter = true;
      tornSheet.visible = true;
      if (s.counter_puddle > 0.01) s.counter_puddle = Math.max(0, s.counter_puddle - 0.65);
      audio.playPaperRustle(ptGroup.position, { volume: 0.30 });
      return { note: `Tore off crisp paper towel sheet (${s.paper_towel_sheets} sheets left) and blotted counter.` };
    }
  });
  vrRig.registerEntityClickHandler('paper_towel_roll', () => harness.performAction('r12_tear_paper_towel'));

  // =========================================================================
  // ROUND 13: UNDER-CABINET WARM LED TASK LIGHT BAR & DIMMER SWITCH
  // =========================================================================
  const valanceBar = new THREE.Group();
  valanceBar.position.set(0.0, 0.89, -0.35);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.022, 0.044), new THREE.MeshStandardMaterial({ color: '#d0d5dc', metalness: 0.8, roughness: 0.3 }));
  const ledStripMat = new THREE.MeshStandardMaterial({ color: '#fff4df', emissive: '#ffdfad', emissiveIntensity: 2.2 });
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.005, 0.018), ledStripMat);
  ledStrip.position.y = -0.012;
  valanceBar.add(housing, ledStrip);
  scene.add(valanceBar);

  const taskLight = new THREE.PointLight('#ffe7c2', 1.25, 2.8, 1.8);
  taskLight.position.set(0, 0.82, -0.25);
  scene.add(taskLight);
  refs.taskLight = taskLight;

  harness.registerEntity('under_cabinet_led', {
    object3D: valanceBar, category: 'architecture', label: 'Under-Cabinet LED Task Light',
    interactable: true, physics: { material: 'metal', mass_kg: 1.2 }
  });

  harness.registerAction('r13_task_light_cycle', {
    label: 'R13 Task LED: Off / Warm 2700K / Daylight 5000K',
    tier: 'node', entities: ['under_cabinet_led'],
    physicsLaw: 'PWM dimmer modulates color temperature & specular radiance on wet steel',
    execute: (s) => {
      s.under_cabinet_light_mode = (s.under_cabinet_light_mode + 1) % 3;
      audio.playSwitchSnap(valanceBar.position, { heavy: false });
      const names = ['OFF', 'Warm 2700K', 'Crisp Daylight 5000K'];
      return { note: `Under-cabinet task light switched to ${names[s.under_cabinet_light_mode]}.` };
    }
  });
  vrRig.registerEntityClickHandler('under_cabinet_led', () => harness.performAction('r13_task_light_cycle'));

  // =========================================================================
  // ROUND 14: BASIL LEAF HARVESTING + TERRACOTTA SAUCER + OLIVE-WOOD SALT BOWL
  // =========================================================================
  // Terracotta drip saucer mounted concentrically inside potted plant so it carries with the pot in VR!
  const saucerMat = new THREE.MeshStandardMaterial({ color: '#b5633f', roughness: 0.82 });
  const plantSaucer = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.070, 0.012, 28), saucerMat);
  plantSaucer.position.set(0, 0.005, 0);
  plantSaucer.receiveShadow = true;
  refs.plantGroup.add(plantSaucer);

  const harvestedLeafMeshes = [];
  const leafMat = new THREE.MeshStandardMaterial({ color: '#2f6e2d', roughness: 0.42, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const lf = new THREE.Mesh(new THREE.CircleGeometry(0.016, 10), leafMat);
    lf.scale.set(0.65, 1.35, 1);
    lf.rotation.x = -Math.PI / 2;
    lf.position.set(-0.52 + i * 0.018, 0.020, 0.22 + (i % 2) * 0.018);
    lf.visible = false;
    scene.add(lf);
    harvestedLeafMeshes.push(lf);
  }

  // Olive-wood Salt Pinch Bowl with Swivel Lid
  const saltGroup = new THREE.Group();
  saltGroup.position.set(-0.43, 0.0, -0.02);
  const oliveMat = PhotoMaterials.walnutWoodRich({ base: [138, 96, 52], dark: [78, 48, 22], light: [178, 134, 82], repeat: [1, 1] });
  const saltCup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.044, 24), oliveMat);
  saltCup.position.y = 0.022; saltCup.castShadow = true; saltGroup.add(saltCup);
  const saltCrystals = new THREE.Mesh(new THREE.CircleGeometry(0.030, 20), new THREE.MeshStandardMaterial({ color: '#fafaf9', roughness: 0.58 }));
  saltCrystals.rotation.x = -Math.PI / 2; saltCrystals.position.y = 0.039; saltGroup.add(saltCrystals);
  const saltLidPivot = new THREE.Group();
  saltLidPivot.position.set(-0.032, 0.045, 0);
  const saltLid = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.008, 24), oliveMat);
  saltLid.position.x = 0.032; saltLid.castShadow = true;
  saltLidPivot.add(saltLid);
  saltGroup.add(saltLidPivot);
  scene.add(saltGroup);

  harness.registerEntity('salt_cellar', {
    object3D: saltGroup, category: 'prop', label: 'Olive-Wood Sea Salt Cellar',
    supportedBy: 'countertop', interactable: true,
    physics: { material: 'wood', mass_kg: 0.22, friction: 0.56, restitution: 0.18 }
  });
  vrRig.registerMovable('salt_cellar');

  harness.registerAction('r14_harvest_basil', {
    label: 'R14 Plant: Pinch Fresh Basil Leaf -> Board',
    tier: 'edge', entities: ['potted_plant', 'cutting_board'],
    physicsLaw: 'Stem pinch detaches aromatic leaf onto walnut prep board',
    precondition: (s) => s.basil_leaves_harvested < 4 ? { ok: true } : { ok: false, reason: 'Already harvested 4 fresh basil leaves — let the plant regrow!' },
    execute: (s) => {
      harvestedLeafMeshes[s.basil_leaves_harvested].visible = true;
      s.basil_leaves_harvested += 1;
      audio.playPaperRustle(refs.plantGroup.position, { volume: 0.22 });
      return { note: `Pinched fresh aromatic basil leaf #${s.basil_leaves_harvested} onto cutting board!` };
    }
  });

  harness.registerAction('r14_salt_swivel_pinch', {
    label: 'R14 Salt Cellar: Swivel Lid / Sprinkle Pinch',
    tier: 'node', entities: ['salt_cellar'],
    physicsLaw: 'Magnetic swivel pivot reveals sea salt crystals for culinary seasoning',
    execute: (s) => {
      if (!s.salt_lid_open) {
        s.salt_lid_open = true;
        audio.playDoorThud(saltGroup.position, { pitch: 380, volume: 0.18 });
        return { note: 'Swiveled olive-wood salt cellar lid open.' };
      }
      s.salt_pinches_used += 1;
      audio.playNoiseBurst(saltGroup.position, { freq: 4800, Q: 1.4, duration: 0.14, volume: 0.16 });
      return { note: `Sprinkled flaky sea salt pinch #${s.salt_pinches_used}!` };
    }
  });
  vrRig.registerEntityClickHandler('salt_cellar', () => harness.performAction('r14_salt_swivel_pinch'));

  // =========================================================================
  // ROUND 15: FULL 6-DoF VR DIRECT PROXIMITY / TILT SYMPHONY + GRAND COMBOS!
  // =========================================================================
  // 1) Bring glass tumbler under running faucet -> CONTINUOUSLY FILLS IN REAL TIME!
  vrRig.registerProximityRule({
    id: 'vr_glass_under_faucet',
    sourceId: 'glass_tumbler',
    targetPoint: [0.01, -0.02, 0.03],
    radius: 0.16,
    onTick: (dt) => {
      const s = harness.state;
      if (s.faucet_flow_actual > 0.08 && s.glass_fill < 1.0) {
        s.glass_fill = Math.min(1.0, s.glass_fill + s.faucet_flow_actual * 0.45 * dt);
        s.glass_temp_c = s.water_temp_target_c;
      }
    }
  });

  // 2) Bring sponge under running faucet -> CONTINUOUSLY SOAKS!
  vrRig.registerProximityRule({
    id: 'vr_sponge_under_faucet',
    sourceId: 'kitchen_sponge',
    targetPoint: [0.01, -0.04, 0.03],
    radius: 0.18,
    onTick: (dt) => {
      const s = harness.state;
      if (s.faucet_flow_actual > 0.08) {
        s.sponge_wetness = Math.min(1.0, s.sponge_wetness + dt * 0.65);
      }
    }
  });

  // 3) Rub wet sponge near coffee mug -> CONTINUOUSLY SCRUBS STAIN CLEAN!
  vrRig.registerProximityRule({
    id: 'vr_sponge_scrub_mug',
    sourceId: 'kitchen_sponge',
    targetId: 'coffee_mug',
    radius: 0.14,
    onEnter: () => { if (harness.state.sponge_wetness > 0.15) audio.playScrub(refs.mugGroup.position, { wet: true, volume: 0.25 }); },
    onTick: (dt) => {
      const s = harness.state;
      if (s.sponge_wetness > 0.15 && s.mug_coffee_stain > 0) {
        s.mug_coffee_stain = Math.max(0, s.mug_coffee_stain - dt * (0.4 + s.sponge_soap * 0.9));
      }
    }
  });

  // 4) Tilt filled glass tumbler past 42° in VR -> POURS WATER!
  vrRig.registerProximityRule({
    id: 'vr_glass_tilt_pour',
    sourceId: 'glass_tumbler',
    radius: 99,
    minTiltDeg: 42,
    requireGrabbed: true,
    onEnter: () => { if (harness.state.glass_fill > 0.08) audio.playPour(refs.glassGroup.position, { pitch: 580, duration: 0.6, volume: 0.26 }); },
    onTick: (dt, { srcPos }) => {
      const s = harness.state;
      if (s.glass_fill <= 0.01) return;
      const poured = Math.min(s.glass_fill, dt * 0.6);
      s.glass_fill -= poured;
      if (srcPos.distanceTo(refs.plantGroup.position) < 0.26) s.soil_moisture = Math.min(1.0, s.soil_moisture + poured * 0.9);
      else if (Math.abs(srcPos.x) < 0.30 && srcPos.z > -0.17 && srcPos.z < 0.21) s.water_level_m = Math.min(0.145, s.water_level_m + poured * 0.02);
      else s.counter_puddle = Math.min(1.0, s.counter_puddle + poured * 0.8);
    }
  });

  // 5) Bring linen towel near counter puddle -> WIPES DRY!
  vrRig.registerProximityRule({
    id: 'vr_towel_wipe_puddle',
    sourceId: 'dish_towel',
    targetPoint: [0.44, 0.02, 0.22],
    radius: 0.22,
    onEnter: () => {
      if (harness.state.counter_puddle > 0.03) harness.performAction('r5_towel_wipe_counter');
    }
  });

  // Grand Realistic Multi-Object Combos (Step 2.3)
  harness.registerAction('r15_combo_coffee_lemon', {
    label: 'Combo 4: Boil Kettle -> Brew Mug -> Slice Lemon',
    tier: 'combo', entities: ['electric_kettle', 'coffee_mug', 'chefs_knife', 'fresh_lemon', 'kitchen_timer'],
    physicsLaw: 'Coupled thermal boil + gooseneck pour + mechanical blade shear + timer countdown',
    execute: (s) => {
      s.gfci_power_ok = true;
      s.kettle_water_fill = 0.85;
      s.kettle_temp_c = 98.5;
      s.kettle_heating = true;
      s.mug_fill = 0.80;
      s.mug_temp_c = 96.0;
      s.lemon_sliced = true;
      s.timer_seconds = 15.0;
      audio.playPour(refs.mugGroup.position, { pitch: 660, duration: 0.8, volume: 0.28 });
      audio.playKnifeChop(refs.lemonGroup.position, { volume: 0.28 });
      return { note: 'Morning Brew Combo: 98°C kettle boiling, mug brewed, fresh lemon sliced & 15s timer ticking!' };
    }
  });

  harness.registerAction('r15_combo_deep_clean', {
    label: 'Combo 5: Soak Sponge -> Scrub Mug -> Rack Dry -> Disposal',
    tier: 'combo', entities: ['kitchen_sponge', 'coffee_mug', 'drying_rack', 'wall_switch_gfci', 'sink_drain'],
    physicsLaw: 'End-to-end capillary soak -> abrasive wash -> drain grind -> convective air dry',
    execute: (s) => {
      s.gfci_power_ok = true;
      s.faucet_flow_target = 0.65;
      s.water_temp_target_c = 52.0;
      s.sponge_wetness = 0.92;
      s.sponge_soap = 0.85;
      s.plate_grease = 0.05;
      s.mug_coffee_stain = 0.0;
      s.mug_wetness = 0.75;
      s.rack_has_mug = true;
      s.mug_location = 'rack';
      refs.mugGroup.position.set(0.56, 0.014, 0.27);
      s.disposal_on = true;
      s.drain_open = true;
      audio.playScrub(refs.spongeGroup.position, { wet: true, volume: 0.30 });
      return { note: 'Deep Clean Combo: Mug scrubbed spotless & racked to dry, disposal clearing drain!' };
    }
  });

  harness.registerAction('r15_combo_plumbing_inspect', {
    label: 'Combo 6: Open Cabinets + Shutoff Hot Valve + Open Window',
    tier: 'combo', entities: ['under_sink_cabinet', 'faucet', 'kitchen_window'],
    physicsLaw: 'Architectural door hinges + hydraulic pressure isolation + convective cross-ventilation',
    execute: (s) => {
      s.cabinet_left_open = true; s.cabinet_right_open = true;
      s.valve_hot_open = false; s.valve_cold_open = true;
      s.window_open = true; s.blinds_raised = 0.85;
      audio.playDoorThud(new THREE.Vector3(0, -0.45, 0.44), { pitch: 220, volume: 0.26 });
      return { note: 'Plumbing & Ventilation Combo: Under-sink cabinets open, Hot valve shut off, garden window open!' };
    }
  });

  // Add camera presets for new areas (Under-Sink Plumbing, Prep Board, Kettle & Window)
  harness.registerCameraPreset('closeup_plumbing', { position: [0.0, -0.34, 1.08], target: [0.0, -0.46, -0.15], fov: 44 });
  harness.registerCameraPreset('closeup_prep_board', { position: [-0.36, 0.30, 0.62], target: [-0.56, 0.04, 0.16], fov: 40 });
  harness.registerCameraPreset('closeup_kettle_mug', { position: [0.34, 0.32, 0.56], target: [0.54, 0.08, -0.02], fov: 40 });

  // =========================================================================
  // CONTINUOUS TICK FOR ROUNDS 11–15
  // =========================================================================
  onTick((dt) => {
    const s = harness.state;

    // R11: Faster evaporation when mug sits on drying rack
    if (s.rack_has_mug && s.mug_wetness > 0) {
      s.mug_wetness = Math.max(0, s.mug_wetness - dt * 0.045);
    }

    // R12: Paper towel roll visibly shrinks as sheets are torn off!
    const rollFrac = Math.max(0.42, 0.42 + (s.paper_towel_sheets / 40) * 0.58);
    ptRoll.scale.set(rollFrac, 1.0, rollFrac);

    // R13: Under-cabinet LED task light smooth mode switching
    if (s.under_cabinet_light_mode === 0) {
      taskLight.intensity += (0 - taskLight.intensity) * Math.min(1, dt * 10);
      ledStripMat.emissiveIntensity = 0.0;
    } else if (s.under_cabinet_light_mode === 1) {
      taskLight.color.set('#ffdfad');
      taskLight.intensity += (1.35 - taskLight.intensity) * Math.min(1, dt * 10);
      ledStripMat.emissive.set('#ffdfad'); ledStripMat.emissiveIntensity = 2.0;
    } else {
      taskLight.color.set('#f4f9ff');
      taskLight.intensity += (1.85 - taskLight.intensity) * Math.min(1, dt * 10);
      ledStripMat.emissive.set('#eef6ff'); ledStripMat.emissiveIntensity = 2.6;
    }

    // R14: Salt cellar lid swivel + terracotta saucer darkens when plant soil is wet!
    const saltTargetRot = s.salt_lid_open ? 2.1 : 0.0;
    saltLidPivot.rotation.y += (saltTargetRot - saltLidPivot.rotation.y) * Math.min(1, dt * 9);
    const wetS = Math.max(0, s.soil_moisture - 0.5) * 2.0;
    saucerMat.color.setRGB(0.71 - wetS * 0.24, 0.39 - wetS * 0.16, 0.25 - wetS * 0.10);
    saucerMat.roughness = 0.82 - wetS * 0.45;
  });

  onReset(() => {
    rackGroup.position.set(0.57, 0.0, 0.27);
    ptGroup.position.set(-0.69, 0.0, -0.27);
    saltGroup.position.set(-0.43, 0.0, -0.02);
    tornSheet.visible = false;
    harvestedLeafMeshes.forEach(m => { m.visible = false; });
  });
}
