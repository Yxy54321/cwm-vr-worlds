import * as THREE from '../../vendor/three/three.module.min.js';
import { GeometryCraft } from '../../harness/asset_craft.js';
import { PhotoMaterials } from '../../harness/photoreal_engine.js';

/**
 * Laundry Room Incremental Realism — Rounds 11 to 15
 * R11: Appliance Child Lock & Mid-Cycle Emergency Drain/Unlock
 * R12: Brushed Stainless Step-Pedal Trash Bin (Discard Lint & Used Color Catchers!)
 * R13: Microfiber Floor Mop (Wipe Emergency Drain Spill Puddles Bone-Dry!)
 * R14: Upper Floating Oak Wall Shelf, Rolled Guest Towels & Zippable Mesh Delicates Bag
 * R15: Full 6-DoF VR Direct Proximity & Tilt Physics Symphony + Grand Multi-Appliance Combos!
 */
export function installLaundryRounds11To15(ctx) {
  const { scene, harness, vrRig, refs, onTick, onReset } = ctx;
  const audio = vrRig.audio;

  harness.addInitialState({
    child_lock_on: false,
    trash_lid_open: false,
    trash_items_count: 0,
    delicates_bag_zipped: false
  });

  // =========================================================================
  // ROUND 11: CHILD LOCK + MID-CYCLE EMERGENCY DRAIN & DOOR UNLOCK
  // =========================================================================
  harness.registerAction('l11_child_lock', {
    label: 'R11 Safety: Toggle Washer Child Lock',
    tier: 'node', entities: ['washer_controls'],
    physicsLaw: 'Firmware panel lockout prevents accidental program changes during cycle',
    execute: (s) => {
      s.child_lock_on = !s.child_lock_on;
      audio.playChimeSequence(new THREE.Vector3(0.12, 0.78, 0.07), s.child_lock_on ? [880, 660] : [660, 880], 0.09);
      return { note: s.child_lock_on ? 'Washer Child Lock ENGAGED (dual beep).' : 'Washer Child Lock RELEASED.' };
    }
  });

  harness.registerAction('l11_emergency_drain_unlock', {
    label: 'R11 Safety: Emergency Drain Pump & Unlock Door',
    tier: 'edge', entities: ['washer_controls', 'washer_door'],
    physicsLaw: 'Forces drain pump to evacuate drum water to 0m so solenoid interlock releases safely',
    execute: (s) => {
      s.washer_status = 'idle';
      s.drum_rpm = 0;
      s.drum_water_level_m = 0;
      s.door_locked = false;
      if (refs.drumFluid) refs.drumFluid.reset();
      if (refs.drumRot) refs.drumRot.reset();
      audio.playClick(new THREE.Vector3(0.16, 0.43, 0.08), { pitch: 960, volume: 0.30 });
      return { note: 'Emergency drain complete — solenoid lock released! You can safely open the porthole.' };
    }
  });

  // =========================================================================
  // ROUND 12: BRUSHED STAINLESS STEP-PEDAL TRASH BIN
  // =========================================================================
  const binGroup = new THREE.Group();
  binGroup.position.set(0.76, 0.0, -0.44);
  const binSteel = new THREE.MeshStandardMaterial({ color: '#c4cbd3', metalness: 0.88, roughness: 0.28 });
  const binBody = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.122, 0.38, 28), binSteel);
  binBody.position.y = 0.19; binBody.castShadow = true; binBody.receiveShadow = true; binGroup.add(binBody);
  const binLidPivot = new THREE.Group();
  binLidPivot.position.set(0, 0.385, -0.13);
  const binLid = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.018, 28), binSteel);
  binLid.position.set(0, 0.009, 0.13); binLid.castShadow = true; binLidPivot.add(binLid);
  binGroup.add(binLidPivot);
  const binPedal = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.012, 0.042), new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 }));
  binPedal.position.set(0, 0.022, 0.135); binGroup.add(binPedal);
  scene.add(binGroup);

  harness.registerEntity('pedal_trash_bin', {
    object3D: binGroup, category: 'prop', label: 'Stainless Pedal Trash Bin',
    supportedBy: 'tile_floor', interactable: true,
    physics: { material: 'metal', mass_kg: 2.2, friction: 0.6 }
  });
  vrRig.registerMovable('pedal_trash_bin');

  harness.registerAction('l12_trash_bin_toss', {
    label: 'R12 Trash Bin: Step Pedal & Toss Dryer Lint',
    tier: 'edge', entities: ['pedal_trash_bin', 'tumble_dryer'],
    physicsLaw: 'Foot lever linkage lifts damped steel lid to dispose lint & used sheets',
    execute: (s) => {
      s.trash_lid_open = !s.trash_lid_open;
      if (s.trash_lid_open) {
        s.trash_items_count += 1;
        s.dryer_lint_level = 0.0;
        audio.playDoorThud(binGroup.position, { pitch: 360, volume: 0.24 });
        return { note: `Popped stainless pedal bin open & discarded dryer lint (${s.trash_items_count} items disposed).` };
      }
      audio.playDoorThud(binGroup.position, { pitch: 240, volume: 0.18 });
      return { note: 'Soft-closed stainless pedal bin lid.' };
    }
  });
  vrRig.registerEntityClickHandler('pedal_trash_bin', () => harness.performAction('l12_trash_bin_toss'));

  // =========================================================================
  // ROUND 13: MICROFIBER FLOOR MOP & SPILL CLEANUP PHYSICS
  // =========================================================================
  const mopGroup = new THREE.Group();
  mopGroup.position.set(-1.46, 0.0, -0.46);
  mopGroup.rotation.z = -0.10;
  const mopPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 1.32, 12),
    PhotoMaterials.walnutWoodRich({ base: [176, 138, 92], repeat: [1, 1] })
  );
  mopPole.position.y = 0.68; mopPole.castShadow = true; mopGroup.add(mopPole);
  const mopHead = new THREE.Mesh(
    GeometryCraft.beveledBox(0.32, 0.036, 0.11, { radius: 0.012, bevel: 0.005 }),
    PhotoMaterials.wovenLinenFabric({ color: [106, 174, 214], dark: [64, 124, 168], repeat: [5, 2] })
  );
  mopHead.position.y = 0.004; mopHead.castShadow = true; mopGroup.add(mopHead);
  scene.add(mopGroup);
  refs.mopGroup = mopGroup;
  let mopAnim = 0;

  harness.registerEntity('floor_mop', {
    object3D: mopGroup, category: 'prop', label: 'Microfiber Tile Floor Mop',
    supportedBy: 'tile_floor', interactable: true,
    physics: { material: 'wood', mass_kg: 0.85, friction: 0.65 }
  });
  vrRig.registerMovable('floor_mop');

  harness.registerAction('l13_mop_floor_spill', {
    label: 'R13 Mop: Wipe Floor Drain Puddle Dry',
    tier: 'edge', entities: ['floor_mop', 'tile_floor'],
    physicsLaw: 'Split-microfiber pad absorbs standing floor water restoring dry tile friction',
    precondition: (s) => s.floor_puddle > 0.02 ? { ok: true } : { ok: false, reason: 'Tile floor is already dry (open drain hatch to create a spill first!).' },
    execute: (s) => {
      s.floor_puddle = 0.0;
      mopAnim = 1.4;
      audio.playScrub(new THREE.Vector3(0.18, 0.04, 0.34), { wet: true, volume: 0.32 });
      return { note: 'Mopped tile floor spill spotless & bone-dry!' };
    }
  });
  vrRig.registerEntityClickHandler('floor_mop', () => harness.performAction('l13_mop_floor_spill'));

  // =========================================================================
  // ROUND 14: UPPER FLOATING OAK WALL SHELF + ROLLED TOWELS + DELICATES ZIP BAG
  // =========================================================================
  const upperShelf = new THREE.Group();
  upperShelf.position.set(0.42, 1.44, -0.47);
  const oakRich = PhotoMaterials.walnutWoodRich({ base: [148, 102, 58], dark: [92, 58, 28], light: [184, 134, 84], repeat: [2, 1] });
  const shelfBoard = new THREE.Mesh(GeometryCraft.beveledBox(1.48, 0.036, 0.26, { radius: 0.006, bevel: 0.003 }), oakRich);
  shelfBoard.castShadow = true; shelfBoard.receiveShadow = true; upperShelf.add(shelfBoard);
  // 2 rolled spa towels on upper shelf
  const spaMat = PhotoMaterials.wovenLinenFabric({ color: [236, 232, 222], dark: [195, 190, 178], repeat: [4, 4] });
  for (let i = 0; i < 3; i++) {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.20, 20), spaMat);
    roll.rotation.x = Math.PI / 2;
    roll.position.set(-0.48 + (i % 2) * 0.115, 0.092 + (i === 2 ? 0.095 : 0), 0);
    if (i === 2) roll.position.x = -0.42;
    roll.castShadow = true; upperShelf.add(roll);
  }
  // Small potted trailing pothos on shelf right corner for warm domestic realism!
  const miniPot = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.052, 0.11, 20), new THREE.MeshStandardMaterial({ color: '#c4704b', roughness: 0.78 }));
  miniPot.position.set(0.56, 0.09, 0); miniPot.castShadow = true; upperShelf.add(miniPot);
  const { geo: pLeafGeo, mat: pLeafMat } = PhotoMaterials.createBotanicalLeafMesh({ length: 0.085, width: 0.048, curl: 0.45 });
  for (let i = 0; i < 9; i++) {
    const lf = new THREE.Mesh(pLeafGeo, pLeafMat);
    const a = (i / 9) * Math.PI * 2;
    lf.position.set(0.56 + Math.cos(a) * 0.04, 0.14 + (i % 3) * 0.015, Math.sin(a) * 0.04);
    lf.rotation.set(0.45 + (i % 2) * 0.4, a, 0);
    upperShelf.add(lf);
  }
  scene.add(upperShelf);

  // Zippable Mesh Delicates Wash Bag resting on middle shelf
  const meshBagGroup = new THREE.Group();
  meshBagGroup.position.set(-0.88, 0.428, -0.22);
  const bagMesh = new THREE.Mesh(
    GeometryCraft.foldedFabric(0.22, 0.032, 0.18, { seed: 31 }),
    new THREE.MeshPhysicalMaterial({ color: '#f1f5f9', roughness: 0.85, transparent: true, opacity: 0.72, sheen: 0.6 })
  );
  bagMesh.castShadow = true; meshBagGroup.add(bagMesh);
  const zipTab = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.008, 0.024), new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.3 }));
  zipTab.position.set(-0.09, 0.034, 0.08); meshBagGroup.add(zipTab);
  scene.add(meshBagGroup);

  harness.registerEntity('delicates_bag', {
    object3D: meshBagGroup, category: 'prop', label: 'Mesh Delicates Zip Wash Bag',
    supportedBy: 'storage_shelf', interactable: true,
    physics: { material: 'cloth', mass_kg: 0.08, friction: 0.75 }
  });
  vrRig.registerMovable('delicates_bag');

  harness.registerAction('l14_delicates_zip', {
    label: 'R14 Delicates Bag: Zip / Unzip Protective Mesh',
    tier: 'node', entities: ['delicates_bag'],
    physicsLaw: 'Fine nylon mesh shields delicate knitwear from drum snagging & abrasion',
    execute: (s) => {
      s.delicates_bag_zipped = !s.delicates_bag_zipped;
      audio.playNoiseBurst(meshBagGroup.position, { freq: 3800, Q: 3.2, duration: 0.22, volume: 0.24 });
      return { note: s.delicates_bag_zipped ? 'Zipped mesh delicates bag shut (ziiiip!).' : 'Unzipped mesh delicates wash bag.' };
    }
  });
  vrRig.registerEntityClickHandler('delicates_bag', () => harness.performAction('l14_delicates_zip'));

  // =========================================================================
  // ROUND 15: FULL 6-DoF VR DIRECT PROXIMITY SYMPHONY + GRAND COMBOS!
  // =========================================================================
  // 1) Bring White Towel near open Washer Porthole -> loads into washer!
  vrRig.registerProximityRule({
    id: 'vr_towel_into_washer',
    sourceId: 'white_towel',
    targetPoint: [0.0, 0.43, 0.04],
    radius: 0.30,
    requireGrabbed: true,
    onEnter: () => { if (harness.state.door_open && !harness.state.door_locked && harness.state.white_towel_loc !== 'drum') harness.performAction('l3_towel_load_unload'); }
  });

  // 2) Bring Stain Spray near garment_01 or garment_02 -> pre-treats stains!
  vrRig.registerProximityRule({
    id: 'vr_spray_garment',
    sourceId: 'stain_spray',
    targetId: 'garment_01',
    radius: 0.24,
    requireGrabbed: true,
    onEnter: () => { if (harness.state.garment_01_stain > 0.1) harness.performAction('l1_spray_stains'); }
  });

  // 3) Bring Microfiber Mop near floor puddle -> wipes puddle dry!
  vrRig.registerProximityRule({
    id: 'vr_mop_puddle',
    sourceId: 'floor_mop',
    targetPoint: [0.18, 0.15, 0.34],
    radius: 0.42,
    requireGrabbed: true,
    onEnter: () => { if (harness.state.floor_puddle > 0.03) harness.performAction('l13_mop_floor_spill'); }
  });

  // Grand Multi-Appliance Combos
  harness.registerAction('l15_combo_color_bleed_science', {
    label: 'Combo 3: 60°C Hot Wash White + Red (See Steam & Color Bleed!)',
    tier: 'combo', entities: ['white_towel', 'garment_02', 'washer_controls', 'washer_door'],
    physicsLaw: 'Hot 60°C wash without Color Catcher fogs porthole glass & dyes white towel pink!',
    execute: (s) => {
      s.program_mode = 'heavy_60c';
      s.door_open = false; s.door_locked = true;
      s.color_catcher_loaded = false;
      s.white_towel_loc = 'drum'; s.garment_02_loc = 'drum';
      s.detergent_doses_drawer = Math.max(1, s.detergent_doses_drawer);
      s.washer_status = 'washing';
      if (refs.doorSpring) refs.doorSpring.setTarget(0);
      audio.playClick([0.16, 0.43, 0.08], { pitch: 700, volume: 0.28 });
      return { note: '60°C Chemistry Experiment Running: Watch porthole steam fog up & white towel pick up pink dye!' };
    }
  });

  harness.registerAction('l15_combo_full_wash_dry_iron', {
    label: 'Combo 4: Pre-Treat -> Pod Wash -> Tumble Dry -> Steam Iron!',
    tier: 'combo', entities: ['stain_spray', 'laundry_pods_jar', 'tumble_dryer', 'steam_iron', 'wall_switches'],
    physicsLaw: 'Complete domestic laundry pipeline: enzyme spray -> heat-pump dry -> 190°C steam press',
    execute: (s) => {
      s.garment_01_stain = 0.0; s.garment_02_stain = 0.0;
      s.dryer_door_open = false; s.dryer_running = true; s.dryer_progress_pct = 25;
      s.iron_on = true; s.iron_temp_c = 188.0; s.garment_wrinkles = 0.08;
      s.exhaust_fan_on = true;
      audio.playSteamBurst(refs.ironGroup.position, { duration: 0.6, volume: 0.30 });
      return { note: 'Full Laundry Pipeline: Dryer tumbling warm, 190°C steam iron pressing smooth & exhaust fan running!' };
    }
  });

  harness.registerAction('l15_combo_flood_coin_mop', {
    label: 'Combo 5: Open Drain Trap -> Flood & Coin -> Wipe With Mop',
    tier: 'combo', entities: ['drain_filter_hatch', 'floor_mop', 'pedal_trash_bin'],
    physicsLaw: 'Emergency drain flood creates glossy floor puddle -> microfiber mop restores dry floor',
    execute: (s) => {
      s.drain_hatch_open = true; s.coin_retrieved = true; s.floor_puddle = 0.92;
      audio.playWaterSplash(new THREE.Vector3(0.20, 0.02, 0.24), { intensity: 0.85 });
      return { note: 'Drain Trap Flooded! Brass coin recovered — click/grab the Microfiber Mop to wipe the floor dry!' };
    }
  });

  harness.registerCameraPreset('closeup_dryer_iron', { position: [0.65, 1.05, 1.55], target: [1.26, 0.56, 0.18], fov: 44 });
  harness.registerCameraPreset('closeup_pods_shelf', { position: [-0.45, 0.72, 0.55], target: [-0.88, 0.48, -0.30], fov: 42 });

  // =========================================================================
  // CONTINUOUS TICK FOR LAUNDRY ROUNDS 11–15
  // =========================================================================
  onTick((dt, t) => {
    const s = harness.state;
    // R12: Pedal trash bin smooth hinge lid
    binLidPivot.rotation.x += ((s.trash_lid_open ? -1.35 : 0.0) - binLidPivot.rotation.x) * Math.min(1, dt * 10);
    // R13: Mop sweeping motion when cleaning floor puddle
    if (mopAnim > 0.01) {
      mopAnim = Math.max(0, mopAnim - dt * 1.1);
      if (!vrRig.isEntityManuallyMoved('floor_mop')) {
        const sw = Math.sin(t * 10);
        mopGroup.position.lerp(new THREE.Vector3(0.18 + sw * 0.24, 0.0, 0.32), Math.min(1, dt * 8));
        mopGroup.rotation.z = sw * 0.22;
      }
    } else if (!vrRig.isEntityManuallyMoved('floor_mop')) {
      mopGroup.position.lerp(new THREE.Vector3(-1.46, 0.0, -0.46), Math.min(1, dt * 6));
      mopGroup.rotation.z += (-0.10 - mopGroup.rotation.z) * Math.min(1, dt * 6);
    }
    // R14: Delicates bag zipper pull position
    zipTab.position.x += ((s.delicates_bag_zipped ? 0.09 : -0.09) - zipTab.position.x) * Math.min(1, dt * 12);
  });

  onReset(() => {
    binGroup.position.set(0.76, 0.0, -0.44);
    mopGroup.position.set(-1.46, 0.0, -0.46);
    meshBagGroup.position.set(-0.88, 0.428, -0.22);
    mopAnim = 0;
  });
}
