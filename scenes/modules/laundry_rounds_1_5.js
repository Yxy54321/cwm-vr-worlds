import * as THREE from '../../vendor/three/three.module.min.js';
import { GeometryCraft } from '../../harness/asset_craft.js';
import { PhotoMaterials, PhotoShaders } from '../../harness/photoreal_engine.js';

/**
 * Laundry Room Incremental Realism — Rounds 1 to 5
 *  R1: Lavender Fabric Softener Bottle + Stain-Remover Trigger Spray Bottle
 *  R2: Glass Apothecary Jar of Translucent Laundry Pods (Unscrew Lid & Toss Pod Into Drum!)
 *  R3: White Cotton Towel + Anti-Dye Color-Catcher Sheet + Real 60°C Red->Pink Color-Bleed Chemistry!
 *  R4: Companion Heat-Pump Tumble Dryer (Openable Door, Rotating Drum, Pull-Out Mesh Lint Filter & Drying ODE!)
 *  R5: Hot-Wash Porthole Steam Condensation Shader & Door-Open Vapor Plume!
 */
export function installLaundryRounds1To5(ctx) {
  const { scene, harness, vrRig, refs, onTick, onReset } = ctx;
  const audio = vrRig.audio;

  harness.addInitialState({
    softener_doses_drawer: 0,
    pods_in_jar: 10,
    pods_in_drum: 0,
    pod_jar_open: false,
    white_towel_loc: 'shelf',       // 'shelf' | 'drum' | 'dryer' | 'basket' | 'rack'
    white_towel_pink_bleed: 0.0,
    white_towel_wetness: 0.0,
    color_catcher_loaded: false,
    garments_wetness: 0.0,
    dryer_door_open: false,
    dryer_running: false,
    dryer_progress_pct: 0,
    dryer_temp_c: 24.0,
    dryer_lint_level: 0.35,
    dryer_filter_pulled: false,
    porthole_steam_fog: 0.0
  });

  // =========================================================================
  // ROUND 1: LAVENDER FABRIC SOFTENER BOTTLE + STAIN-REMOVER SPRAY BOTTLE
  // =========================================================================
  const softenerGroup = new THREE.Group();
  softenerGroup.position.set(-0.08, 0.86, -0.34);
  const softMat = new THREE.MeshPhysicalMaterial({ color: '#d8b4fe', roughness: 0.24, clearcoat: 0.65 });
  const softBody = new THREE.Mesh(
    GeometryCraft.sculptedLathe([[0, 0], [0.044, 0], [0.050, 0.025], [0.048, 0.14], [0.022, 0.185], [0.018, 0.20]], 28),
    softMat
  );
  softBody.castShadow = true; softenerGroup.add(softBody);
  const softLabel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0505, 0.0505, 0.09, 24, 1, true, -0.9, 1.8),
    new THREE.MeshStandardMaterial({
      map: PhotoMaterials.makeProductLabelTexture({ brand: 'VELVET', title: 'FABRIC SOFTENER', subtitle: 'LAVENDER SILK · 1.2L', accent: '#7c3aed', accent2: '#a855f7', badge: 'ANTI-STATIC' }),
      roughness: 0.35
    })
  );
  softLabel.position.y = 0.088; softenerGroup.add(softLabel);
  const softCap = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.021, 0.032, 20), new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.2, clearcoat: 0.7 }));
  softCap.position.y = 0.212; softenerGroup.add(softCap);
  scene.add(softenerGroup);
  refs.softenerGroup = softenerGroup;

  // Ergonomic Stain-Remover Trigger Spray Bottle on Middle Oak Shelf
  const sprayGroup = new THREE.Group();
  sprayGroup.position.set(-0.68, 0.428, -0.28);
  const sprayMat = new THREE.MeshPhysicalMaterial({ color: '#fef2f2', roughness: 0.28, clearcoat: 0.55 });
  const sprayBody = new THREE.Mesh(GeometryCraft.sculptedLathe([[0, 0], [0.036, 0], [0.039, 0.095], [0.024, 0.145], [0.014, 0.17]], 24), sprayMat);
  sprayBody.castShadow = true; sprayGroup.add(sprayBody);
  const sprayHead = new THREE.Mesh(GeometryCraft.beveledBox(0.032, 0.030, 0.072, { radius: 0.005, bevel: 0.002 }), new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.35 }));
  sprayHead.position.set(0, 0.168, 0.018); sprayGroup.add(sprayHead);
  const sprayTrigger = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.034, 0.008), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }));
  sprayTrigger.position.set(0, 0.162, 0.038); sprayTrigger.rotation.x = 0.32; sprayGroup.add(sprayTrigger);
  scene.add(sprayGroup);
  refs.sprayGroup = sprayGroup;

  harness.registerEntity('fabric_softener', {
    object3D: softenerGroup, category: 'prop', label: 'Lavender Fabric Softener',
    supportedBy: 'washer_body', interactable: true,
    physics: { material: 'plastic', mass_kg: 1.25, friction: 0.45, restitution: 0.18 }
  });
  harness.registerEntity('stain_spray', {
    object3D: sprayGroup, category: 'prop', label: 'Oxy Stain-Remover Spray',
    supportedBy: 'storage_shelf', interactable: true,
    physics: { material: 'plastic', mass_kg: 0.58, friction: 0.46, restitution: 0.2 }
  });
  vrRig.registerMovable('fabric_softener');
  vrRig.registerMovable('stain_spray');

  harness.registerAction('l1_pour_softener', {
    label: 'R1 Softener: Pour Dose Into Dispenser Drawer',
    tier: 'edge', entities: ['fabric_softener', 'washer_dispenser'],
    physicsLaw: 'Silicone-free cationic surfactant added to rinse siphon compartment',
    precondition: (s) => s.drawer_open ? { ok: true } : { ok: false, reason: 'Slide the detergent dispenser drawer open first!' },
    execute: (s) => {
      s.softener_doses_drawer = Math.min(2, s.softener_doses_drawer + 1);
      audio.playPour(new THREE.Vector3(-0.20, 0.78, 0.12), { pitch: 520, duration: 0.6, volume: 0.26 });
      return { note: `Poured lavender fabric softener into rinse compartment (${s.softener_doses_drawer} dose).` };
    }
  });

  harness.registerAction('l1_spray_stains', {
    label: 'R1 Oxy Spray: Pre-Treat Garment Mud Stains',
    tier: 'edge', entities: ['stain_spray', 'garment_01', 'garment_02'],
    physicsLaw: 'Atomized hydrogen-peroxide enzyme mist oxidizes organic soil pre-wash',
    execute: (s) => {
      s.garment_01_stain = Math.max(0.05, Number((s.garment_01_stain * 0.48).toFixed(3)));
      s.garment_02_stain = Math.max(0.05, Number((s.garment_02_stain * 0.48).toFixed(3)));
      audio.playSpray(sprayGroup.position, { volume: 0.32 });
      setTimeout(() => audio.playSpray(sprayGroup.position, { volume: 0.28 }), 220);
      return { note: `Pre-treated garments with oxy spray! Stains reduced to ${(s.garment_01_stain * 100).toFixed(0)}%.` };
    }
  });

  vrRig.registerEntityClickHandler('fabric_softener', () => harness.performAction('l1_pour_softener'));
  vrRig.registerEntityClickHandler('stain_spray', () => harness.performAction('l1_spray_stains'));

  // =========================================================================
  // ROUND 2: GLASS APOTHECARY JAR OF TRANSLUCENT LAUNDRY PODS
  // =========================================================================
  const podJarGroup = new THREE.Group();
  podJarGroup.position.set(-1.05, 0.428, -0.30);
  const jarGlassMat = new THREE.MeshPhysicalMaterial({ color: '#f0f9ff', roughness: 0.05, transmission: 0.85, transparent: true, opacity: 0.42, clearcoat: 1.0, side: THREE.DoubleSide });
  const jarBody = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.165, 28), jarGlassMat);
  jarBody.position.y = 0.082; jarBody.castShadow = true; podJarGroup.add(jarBody);
  const jarLid = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.022, 28), PhotoMaterials.walnutWoodRich({ repeat: [1, 1] }));
  jarLid.position.y = 0.175; jarLid.castShadow = true; podJarGroup.add(jarLid);

  const podMeshes = [];
  const podCols = ['#0ea5e9', '#10b981', '#8b5cf6', '#f97316'];
  for (let i = 0; i < 10; i++) {
    const pm = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 12, 10),
      new THREE.MeshPhysicalMaterial({ color: podCols[i % podCols.length], roughness: 0.14, clearcoat: 1.0, transparent: true, opacity: 0.88 })
    );
    pm.scale.set(1.0, 0.65, 1.0);
    const layer = Math.floor(i / 4), idx = i % 4;
    const ang = idx * (Math.PI / 2) + layer * 0.7;
    pm.position.set(Math.cos(ang) * 0.034, 0.024 + layer * 0.036, Math.sin(ang) * 0.034);
    podJarGroup.add(pm);
    podMeshes.push(pm);
  }
  scene.add(podJarGroup);
  refs.podJarGroup = podJarGroup;

  harness.registerEntity('laundry_pods_jar', {
    object3D: podJarGroup, category: 'prop', label: 'Glass Laundry Pods Jar',
    supportedBy: 'storage_shelf', interactable: true,
    physics: { material: 'glass', mass_kg: 0.92, friction: 0.45, restitution: 0.18 }
  });
  vrRig.registerMovable('laundry_pods_jar');

  harness.registerAction('l2_pod_jar_lid', {
    label: 'R2 Pods Jar: Open / Seal Bamboo Lid',
    tier: 'node', entities: ['laundry_pods_jar'],
    physicsLaw: 'Silicone gasket lid seals water-soluble PVA detergent pods dry',
    execute: (s) => {
      s.pod_jar_open = !s.pod_jar_open;
      audio.playDoorThud(podJarGroup.position, { pitch: s.pod_jar_open ? 420 : 280, volume: 0.22 });
      return { note: s.pod_jar_open ? 'Opened glass laundry pods jar.' : 'Sealed pods jar tightly.' };
    }
  });

  harness.registerAction('l2_toss_pod_drum', {
    label: 'R2 Pods: Toss Concentrated Pod Into Drum',
    tier: 'edge', entities: ['laundry_pods_jar', 'washer_door'],
    physicsLaw: 'PVA film dissolves in drum water releasing ultra-concentrated surfactant dose',
    precondition: (s) => {
      if (!s.pod_jar_open) return { ok: false, reason: 'Open the glass pods jar lid first!' };
      if (!s.door_open || s.door_locked) return { ok: false, reason: 'Open the unlocked washer porthole door first!' };
      if (s.pods_in_jar <= 0) return { ok: false, reason: 'No pods left in the jar!' };
      return { ok: true };
    },
    execute: (s) => {
      s.pods_in_jar -= 1;
      s.pods_in_drum += 1;
      s.detergent_doses_drawer = Math.max(s.detergent_doses_drawer, 1); // Fuels wash cycle directly!
      audio.playImpact(new THREE.Vector3(0, 0.43, 0.0), 1.0, 'plastic');
      return { note: `Tossed concentrated detergent pod into drum (${s.pods_in_jar} left in jar)!` };
    }
  });

  vrRig.registerEntityClickHandler('laundry_pods_jar', () => {
    if (!harness.state.pod_jar_open) harness.performAction('l2_pod_jar_lid');
    else harness.performAction('l2_toss_pod_drum');
  });

  // =========================================================================
  // ROUND 3: WHITE COTTON TOWEL + COLOR-CATCHER SHEET + 60°C RED->PINK DYE BLEED!
  // =========================================================================
  const whiteTowelMat = PhotoMaterials.wovenLinenFabric({ color: [248, 248, 245], dark: [215, 215, 210], sheenColor: '#ffffff', repeat: [5, 5] });
  const whiteTowelGroup = new THREE.Group();
  whiteTowelGroup.position.set(-0.88, 0.068, -0.32);
  const wtMesh = new THREE.Mesh(GeometryCraft.foldedFabric(0.28, 0.064, 0.22, { seed: 21 }), whiteTowelMat);
  wtMesh.castShadow = true; wtMesh.receiveShadow = true;
  whiteTowelGroup.add(wtMesh);
  scene.add(whiteTowelGroup);
  refs.whiteTowelGroup = whiteTowelGroup;
  refs.whiteTowelMat = whiteTowelMat;

  // Color-Catcher Box resting on washer top left-rear with crisp front label!
  const ccBox = new THREE.Group();
  ccBox.position.set(-0.22, 0.86, -0.39);
  const ccMesh = new THREE.Mesh(
    GeometryCraft.beveledBox(0.11, 0.145, 0.042, { radius: 0.004, bevel: 0.002 }),
    new THREE.MeshStandardMaterial({ color: '#be185d', roughness: 0.52 })
  );
  ccMesh.castShadow = true; ccBox.add(ccMesh);
  const ccFront = new THREE.Mesh(
    new THREE.PlaneGeometry(0.102, 0.136),
    new THREE.MeshStandardMaterial({
      map: PhotoMaterials.makeProductLabelTexture({ brand: 'CHROMAGUARD', title: 'COLOR CATCHER', subtitle: 'TRAPS LOOSE DYES · 30 SHEETS', accent: '#db2777', accent2: '#f43f5e', badge: 'NO BLEED' }),
      roughness: 0.48
    })
  );
  ccFront.position.set(0, 0.0725, 0.022); ccBox.add(ccFront);
  scene.add(ccBox);

  harness.registerEntity('white_towel', {
    object3D: whiteTowelGroup, category: 'prop', label: 'Snow-White Cotton Bath Towel',
    supportedBy: 'storage_shelf', interactable: true,
    allowOverlapWith: ['washer_body', 'washer_door', 'basket', 'tumble_dryer', 'garment_01', 'garment_02'],
    physics: { material: 'cloth', mass_kg: 0.45, friction: 0.82 }
  });
  harness.registerEntity('color_catcher_box', {
    object3D: ccBox, category: 'prop', label: 'Anti-Dye Color Catcher Box',
    supportedBy: 'washer_body', interactable: true,
    physics: { material: 'paper', mass_kg: 0.16, friction: 0.55 }
  });
  vrRig.registerMovable('white_towel');
  vrRig.registerMovable('color_catcher_box');

  harness.registerEdge('white_towel', 'garment_02', {
    label: 'Thermal Red->Pink Dye Transfer Chemistry',
    mechanism: 'Washing white towel + crimson sweater at 60°C without Color Catcher dyes towel pink!',
    physicsLaw: 'T >= 55C && !color_catcher => dPinkBleed/dt = +k_dye * wet_agitation'
  });

  harness.registerAction('l3_towel_load_unload', {
    label: 'R3 White Towel: Load Washer / Unload to Basket',
    tier: 'edge', entities: ['white_towel', 'washer_door', 'basket'],
    physicsLaw: 'Transfers white bath towel through open porthole; tracks dye-bleed chemistry',
    precondition: (s) => (s.door_open && !s.door_locked) ? { ok: true } : { ok: false, reason: 'Open the unlocked washer porthole door first!' },
    execute: (s) => {
      if (s.white_towel_loc === 'drum') {
        s.white_towel_loc = 'basket';
        harness.setEntitySupport('white_towel', 'basket');
        audio.playPaperRustle(refs.basketGroup.position, { volume: 0.24 });
        return { note: `Unloaded white towel into basket (dye bleed: ${(s.white_towel_pink_bleed * 100).toFixed(0)}%).` };
      }
      s.white_towel_loc = 'drum';
      harness.setEntitySupport('white_towel', null);
      audio.playPaperRustle(new THREE.Vector3(0, 0.43, 0.02), { volume: 0.24 });
      return { note: 'Loaded snow-white cotton towel into washing machine drum!' };
    }
  });

  harness.registerAction('l3_add_color_catcher', {
    label: 'R3 Color Catcher: Toss Anti-Dye Sheet Into Drum',
    tier: 'edge', entities: ['color_catcher_box', 'washer_door', 'white_towel'],
    physicsLaw: 'Positively-charged microfiber sheet binds free crimson dye anions at 60°C',
    precondition: (s) => (s.door_open && !s.door_locked) ? { ok: true } : { ok: false, reason: 'Open the washer door first to insert a Color Catcher sheet.' },
    execute: (s) => {
      s.color_catcher_loaded = true;
      audio.playPaperRustle(new THREE.Vector3(0, 0.43, 0.04), { volume: 0.26 });
      return { note: 'Tossed anti-dye Color Catcher sheet into drum — white towel protected even at 60°C!' };
    }
  });

  vrRig.registerEntityClickHandler('white_towel', () => harness.performAction('l3_towel_load_unload'));
  vrRig.registerEntityClickHandler('color_catcher_box', () => harness.performAction('l3_add_color_catcher'));

  // =========================================================================
  // ROUND 4: COMPANION HEAT-PUMP TUMBLE DRYER + PULL-OUT MESH LINT FILTER!
  // =========================================================================
  const dryerGroup = new THREE.Group();
  dryerGroup.position.set(1.30, 0.0, -0.25);

  const dryerEnamel = refs.enamelMat || new THREE.MeshPhysicalMaterial({ color: '#f2f4f7', roughness: 0.18, clearcoat: 0.88 });
  const dryerDark = refs.darkTrimMat || new THREE.MeshPhysicalMaterial({ color: '#1b2029', roughness: 0.28, clearcoat: 0.5 });

  // Matching front-panel with circular porthole cutout!
  const dShape = GeometryCraft.roundedRectShape(0.604, 0.844, 0.018);
  const dHole = new THREE.Path(); dHole.absarc(0, 0.008, 0.210, 0, Math.PI * 2, true); dShape.holes.push(dHole);
  const dFront = new THREE.Mesh(
    new THREE.ExtrudeGeometry(dShape, { depth: 0.022, curveSegments: 32, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 4 }),
    dryerEnamel
  );
  dFront.position.set(0, 0.43, 0.27); dFront.castShadow = true; dFront.receiveShadow = true;
  dryerGroup.add(dFront);

  const dBody = new THREE.Mesh(GeometryCraft.beveledBox(0.62, 0.86, 0.34, { radius: 0.016, bevel: 0.008 }), dryerEnamel);
  dBody.position.set(0, 0, -0.13); dBody.castShadow = true; dBody.receiveShadow = true;
  dryerGroup.add(dBody);
  const dTop = new THREE.Mesh(GeometryCraft.beveledBox(0.62, 0.04, 0.56, { radius: 0.014, bevel: 0.006 }), dryerEnamel);
  dTop.position.set(0, 0.82, -0.02); dTop.castShadow = true; dryerGroup.add(dTop);
  for (const sx of [-0.295, 0.295]) {
    const ds = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.86, 0.30), dryerEnamel);
    ds.position.set(sx, 0.43, 0.13); ds.castShadow = true; dryerGroup.add(ds);
  }

  // Dark control fascia + Warm amber Dryer OLED status readout
  const dFascia = new THREE.Mesh(GeometryCraft.beveledBox(0.58, 0.135, 0.02, { radius: 0.008, bevel: 0.003 }), dryerDark);
  dFascia.position.set(0, 0.71, 0.296); dryerGroup.add(dFascia);

  const dLedC = document.createElement('canvas'); dLedC.width = 256; dLedC.height = 96;
  const dLedCtx = dLedC.getContext('2d');
  const dLedTex = new THREE.CanvasTexture(dLedC); dLedTex.colorSpace = THREE.SRGBColorSpace;
  const dLedMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.068), new THREE.MeshBasicMaterial({ map: dLedTex }));
  dLedMesh.position.set(0.155, 0.775, 0.312); dryerGroup.add(dLedMesh);

  function updateDryerLED(s) {
    dLedCtx.fillStyle = '#090a10'; dLedCtx.fillRect(0, 0, 256, 96);
    dLedCtx.strokeStyle = s.dryer_running ? '#f59e0b' : '#64748b'; dLedCtx.lineWidth = 3; dLedCtx.strokeRect(4, 4, 248, 88);
    dLedCtx.fillStyle = s.dryer_running ? '#fbbf24' : '#cbd5e1'; dLedCtx.font = 'bold 22px monospace';
    dLedCtx.fillText(s.dryer_running ? 'DRYING' : 'DRYER IDLE', 14, 34);
    dLedCtx.fillStyle = '#e2e8f0'; dLedCtx.font = '15px monospace';
    dLedCtx.fillText(`${Math.round(s.dryer_temp_c)}°C  ${Math.round(s.dryer_progress_pct)}%`, 14, 60);
    dLedCtx.fillStyle = s.dryer_lint_level > 0.7 ? '#f87171' : '#94a3b8'; dLedCtx.font = '14px monospace';
    dLedCtx.fillText(s.dryer_lint_level > 0.7 ? 'CLEAN LINT!' : `LINT: ${Math.round(s.dryer_lint_level * 100)}%`, 14, 83);
    dLedTex.needsUpdate = true;
  }

  // Perforated Stainless Tumble Dryer Drum!
  const dryerDrumMat = PhotoMaterials.perforatedStainlessDrum({ repeat: [4, 2] });
  const dryerDrumPiv = new THREE.Group();
  dryerDrumPiv.position.set(0, 0.43, 0.18);
  const dDrumWall = new THREE.Mesh(new THREE.CylinderGeometry(0.202, 0.202, 0.24, 32, 1, true), dryerDrumMat);
  dDrumWall.rotation.x = Math.PI / 2; dryerDrumPiv.add(dDrumWall);
  const dDrumBack = new THREE.Mesh(new THREE.CircleGeometry(0.202, 32), dryerDrumMat);
  dDrumBack.position.z = -0.10; dryerDrumPiv.add(dDrumBack);
  dryerGroup.add(dryerDrumPiv);

  // Pull-Out Mesh Lint Filter Screen right inside lower door sill!
  const lintFilterGroup = new THREE.Group();
  lintFilterGroup.position.set(0, 0.26, 0.24);
  const lfFrame = new THREE.Mesh(GeometryCraft.beveledBox(0.16, 0.085, 0.016, { radius: 0.008, bevel: 0.002 }), new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5 }));
  const lfLintMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.98, transparent: true, opacity: 0.55 });
  const lfLintFuzz = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.062, 0.020), lfLintMat);
  lfLintFuzz.position.y = 0.042;
  lintFilterGroup.add(lfFrame, lfLintFuzz);
  dryerGroup.add(lintFilterGroup);

  // Hinged Smoked-Glass Dryer Door (hinged on RIGHT side so washer & dryer doors open symmetrically outward!)
  const dryerDoorPiv = new THREE.Group();
  dryerDoorPiv.position.set(0.22, 0.43, 0.315);
  const dDoorRing = new THREE.Mesh(new THREE.TorusGeometry(0.204, 0.024, 16, 40), dryerDark);
  dDoorRing.position.set(-0.22, 0, 0.012); dDoorRing.castShadow = true; dryerDoorPiv.add(dDoorRing);
  const dDoorGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.184, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.40),
    new THREE.MeshPhysicalMaterial({ color: '#334155', transparent: true, opacity: 0.42, roughness: 0.06, clearcoat: 1.0, side: THREE.DoubleSide })
  );
  dDoorGlass.rotation.x = Math.PI / 2; dDoorGlass.scale.set(1, 1, 0.40); dDoorGlass.position.set(-0.22, 0, 0.018);
  dryerDoorPiv.add(dDoorGlass);
  dryerGroup.add(dryerDoorPiv);

  scene.add(dryerGroup);
  refs.dryerGroup = dryerGroup;
  vrRig.registerSurface({ id: 'tumble_dryer', y: 0.86, minX: 0.98, maxX: 1.62, minZ: -0.56, maxZ: 0.06, restitution: 0.14, friction: 0.55 });
  audio.registerContinuousLoop('dryer_tumble', { filterType: 'lowpass', freq: 240, Q: 1.4, pos: [1.30, 0.45, -0.15], refDistance: 0.8 });

  harness.registerEntity('tumble_dryer', {
    object3D: dryerGroup, category: 'architecture', label: 'Heat-Pump Tumble Dryer & Lint Trap',
    supportedBy: 'tile_floor', interactable: true,
    physics: { material: 'metal', mass_kg: 54, friction: 0.65 }
  });

  harness.registerAction('l4_dryer_door', {
    label: 'R4 Dryer: Open / Close Tinted Glass Door',
    tier: 'node', entities: ['tumble_dryer'],
    physicsLaw: 'Opening door cuts heat-pump drum motor via magnetic safety switch',
    execute: (s) => {
      s.dryer_door_open = !s.dryer_door_open;
      if (s.dryer_door_open) s.dryer_running = false;
      audio.playDoorThud(new THREE.Vector3(1.30, 0.43, 0.08), { pitch: 250, volume: 0.28 });
      return { note: s.dryer_door_open ? 'Opened companion tumble dryer door.' : 'Latched tumble dryer door shut.' };
    }
  });

  harness.registerAction('l4_dryer_load_start', {
    label: 'R4 Dryer: Transfer Clothes -> Start Heat-Pump Dry',
    tier: 'edge', entities: ['tumble_dryer', 'garment_01', 'garment_02'],
    physicsLaw: 'Warm 58°C convective airflow evaporates garment wetness 1.0 -> 0.0 & collects lint',
    precondition: (s) => !s.door_locked ? { ok: true } : { ok: false, reason: 'Wait for the washer cycle to unlock first!' },
    execute: (s) => {
      s.dryer_door_open = false;
      s.dryer_running = true;
      s.dryer_progress_pct = 0;
      s.garments_wetness = Math.max(0.65, s.garments_wetness);
      s.white_towel_loc = 'dryer';
      audio.playSwitchSnap(new THREE.Vector3(1.30, 0.78, 0.08), { heavy: false });
      return { note: 'Loaded clean wet clothes into Heat-Pump Tumble Dryer — warm tumbling dry cycle started!' };
    }
  });

  harness.registerAction('l4_dryer_lint_clean', {
    label: 'R4 Dryer: Pull Mesh Lint Filter & Peel Lint',
    tier: 'node', entities: ['tumble_dryer'],
    physicsLaw: 'Clearing lint screen restores heat-pump airflow & prevents overheating',
    precondition: (s) => s.dryer_door_open ? { ok: true } : { ok: false, reason: 'Open the tumble dryer door first to reach the lint filter!' },
    execute: (s) => {
      s.dryer_filter_pulled = !s.dryer_filter_pulled;
      if (s.dryer_filter_pulled) {
        s.dryer_lint_level = 0.0;
        audio.playPaperRustle(new THREE.Vector3(1.30, 0.30, 0.05), { volume: 0.26 });
        return { note: 'Pulled out mesh lint trap & peeled clean! Airflow restored to 100%.' };
      }
      audio.playClick(new THREE.Vector3(1.30, 0.28, 0.05), { pitch: 820, volume: 0.22 });
      return { note: 'Slid clean lint filter back into dryer sill.' };
    }
  });

  vrRig.registerEntityClickHandler('tumble_dryer', () => {
    if (!harness.state.dryer_door_open) harness.performAction('l4_dryer_door');
    else harness.performAction('l4_dryer_lint_clean');
  });

  // =========================================================================
  // ROUND 5: HOT-WASH PORTHOLE STEAM CONDENSATION SHADER
  // =========================================================================
  const steamGlassMat = PhotoShaders.condensationGlass({ tint: '#d4ecfa' });
  const portholeSteamDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.180, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.40),
    steamGlassMat
  );
  portholeSteamDome.rotation.x = Math.PI / 2;
  portholeSteamDome.scale.set(1, 1, 0.40);
  portholeSteamDome.position.set(0.22, 0, 0.015);
  portholeSteamDome.userData.nonPhysical = true;
  if (refs.doorHingePivot) refs.doorHingePivot.add(portholeSteamDome);

  // =========================================================================
  // CONTINUOUS PHYSICS TICK FOR LAUNDRY ROUNDS 1–5
  // =========================================================================
  onTick((dt, t) => {
    const s = harness.state;

    // R2: Pod jar lid + remaining visible pods inside glass jar
    jarLid.position.y += ((s.pod_jar_open ? 0.225 : 0.175) - jarLid.position.y) * Math.min(1, dt * 10);
    jarLid.position.x += ((s.pod_jar_open ? 0.11 : 0.0) - jarLid.position.x) * Math.min(1, dt * 10);
    podMeshes.forEach((pm, i) => { pm.visible = i < s.pods_in_jar; });

    // R3: White towel placement + real 60°C red->pink color-bleed chemistry!
    if ((s.washer_status === 'washing' || s.washer_status === 'spinning') && s.white_towel_loc === 'drum') {
      s.white_towel_wetness = 1.0;
      s.garments_wetness = 1.0;
      if (s.program_mode === 'heavy_60c' && s.garment_02_loc === 'drum' && !s.color_catcher_loaded) {
        s.white_towel_pink_bleed = Math.min(1.0, s.white_towel_pink_bleed + dt * 0.35);
      }
    }
    const pb = s.white_towel_pink_bleed;
    whiteTowelMat.color.setRGB(1.0, 1.0 - pb * 0.34, 1.0 - pb * 0.24);
    if (!vrRig.isEntityManuallyMoved('white_towel')) {
      if (s.white_towel_loc === 'shelf') whiteTowelGroup.position.lerp(new THREE.Vector3(-0.88, 0.068, -0.32), Math.min(1, dt * 8));
      else if (s.white_towel_loc === 'drum') whiteTowelGroup.position.lerp(new THREE.Vector3(0.0, 0.38, -0.02), Math.min(1, dt * 8));
      else if (s.white_towel_loc === 'dryer') whiteTowelGroup.position.lerp(new THREE.Vector3(1.30, 0.38, -0.02), Math.min(1, dt * 8));
      else if (s.white_towel_loc === 'basket') whiteTowelGroup.position.lerp(new THREE.Vector3(refs.basketGroup.position.x, 0.32, refs.basketGroup.position.z), Math.min(1, dt * 8));
    }

    // R4: Companion Tumble Dryer door swing, lint filter pull, drum tumbling & drying ODE!
    dryerDoorPiv.rotation.y += ((s.dryer_door_open ? 1.85 : 0.0) - dryerDoorPiv.rotation.y) * Math.min(1, dt * 8);
    lintFilterGroup.position.y += ((s.dryer_filter_pulled ? 0.44 : 0.26) - lintFilterGroup.position.y) * Math.min(1, dt * 9);
    lfLintMat.opacity = s.dryer_lint_level * 0.85;
    if (s.dryer_running && !s.dryer_door_open) {
      dryerDrumPiv.rotation.z -= dt * 3.8;
      s.dryer_temp_c += (58.0 - s.dryer_temp_c) * dt * 0.7;
      s.dryer_progress_pct = Math.min(100, s.dryer_progress_pct + dt * 16.0);
      s.garments_wetness = Math.max(0, s.garments_wetness - dt * 0.18);
      s.white_towel_wetness = Math.max(0, s.white_towel_wetness - dt * 0.18);
      s.dryer_lint_level = Math.min(1.0, s.dryer_lint_level + dt * 0.045);
      if (s.dryer_progress_pct >= 100) {
        s.dryer_running = false;
        audio.playChimeSequence(new THREE.Vector3(1.30, 0.78, 0.06), [440, 554.37, 659.25], 0.16);
      }
      audio.updateLoop('dryer_tumble', { volume: 0.16, freq: 210 + Math.sin(t * 7.5) * 45 });
    } else {
      s.dryer_temp_c += (22.0 - s.dryer_temp_c) * dt * 0.25;
      audio.updateLoop('dryer_tumble', { volume: 0.0 });
    }
    updateDryerLED(s);

    // R5: Hot-wash porthole glass steam fog condensation!
    const hotWash = (s.washer_status === 'washing' || s.washer_status === 'spinning') && s.program_mode === 'heavy_60c';
    const clearRate = (s.door_open ? 0.45 : 0.05) + (s.exhaust_fan_on ? 0.15 : 0.0);
    s.porthole_steam_fog = Math.max(0, Math.min(0.95, s.porthole_steam_fog + ((hotWash ? 0.32 : 0) - clearRate * s.porthole_steam_fog) * dt));
    steamGlassMat.uniforms.uTime.value = t;
    steamGlassMat.uniforms.uFog.value = s.porthole_steam_fog;
    steamGlassMat.uniforms.uRain.value = s.porthole_steam_fog * 0.65;
  });

  onReset(() => {
    softenerGroup.position.set(-0.08, 0.86, -0.34);
    sprayGroup.position.set(-0.68, 0.428, -0.28);
    podJarGroup.position.set(-1.05, 0.428, -0.30);
    whiteTowelGroup.position.set(-0.88, 0.068, -0.32);
    ccBox.position.set(-0.22, 0.86, -0.39);
  });
}
