import * as THREE from '../../vendor/three/three.module.min.js';
import { GeometryCraft } from '../../harness/asset_craft.js';
import { PhotoMaterials } from '../../harness/photoreal_engine.js';

/**
 * Midnight Study Incremental Realism — Rounds 1 to 5
 *  R1: Fountain Pen, Unscrewable Glass Inkwell & Live Writable Leather Journal
 *  R2: Brass Candle Snuffer + Dripping Wax Tears + Crimson Wax Seal Stamp & Envelope
 *  R3: Porcelain Teapot, Teacup & Saucer, Dissolving Sugar Cube & Clinking Teaspoon
 *  R4: Antique Brass Mantel Clock (Live Sweeping Hands, 1Hz Escapement Tick & Hourly Chime)
 *  R5: Pull-Out Walnut Desk Drawers (Left & Right) With Brass Bail Pulls & Stashed Artifacts
 */
export function installStudyRounds1To5(ctx) {
  const { scene, harness, vrRig, refs, onTick, onReset } = ctx;
  const audio = vrRig.audio;

  harness.addInitialState({
    inkwell_open: false,
    pen_ink_pct: 35,
    journal_lines: 1,
    envelope_sealed: false,
    teapot_fill: 0.90,
    tea_cup_fill: 0.0,
    tea_temp_c: 86.0,
    tea_sugar_cubes: 0,
    clock_mainspring_pct: 72.0,
    clock_ticking: true,
    drawer_left_open: false,
    drawer_right_open: false
  });

  const brassMat = new THREE.MeshStandardMaterial({ color: '#c8a24c', metalness: 0.92, roughness: 0.24 });

  // =========================================================================
  // ROUND 1: FOUNTAIN PEN, GLASS INKWELL & LIVE WRITABLE LEATHER JOURNAL
  // =========================================================================
  const journalGroup = new THREE.Group();
  journalGroup.position.set(-0.26, 0.0, 0.27);
  journalGroup.rotation.y = 0.09;

  const jLeatherMat = new THREE.MeshStandardMaterial({ color: '#462216', roughness: 0.66 });
  const jCover = new THREE.Mesh(GeometryCraft.beveledBox(0.24, 0.008, 0.165, { radius: 0.006, bevel: 0.002 }), jLeatherMat);
  jCover.castShadow = true; jCover.receiveShadow = true;
  journalGroup.add(jCover);

  // Dynamic live-writable parchment journal CanvasTexture!
  const jCanvas = document.createElement('canvas'); jCanvas.width = 512; jCanvas.height = 384;
  const jCtx = jCanvas.getContext('2d');
  const jTex = new THREE.CanvasTexture(jCanvas); jTex.colorSpace = THREE.SRGBColorSpace;
  const journalQuotes = [
    'Dec 1 — Midnight notes on interactive physics...',
    'Candle wax melts smoothly at 58°C under draft.',
    'Moonlight scatters softly across walnut grain.',
    'Every affordance obeys Pre -> During -> Post.',
    'Rain beads run down the cool sash glass.',
    'Earl Grey tea cools slowly by Newton law.'
  ];
  function redrawJournal(linesCount) {
    jCtx.fillStyle = '#f2e8cf'; jCtx.fillRect(0, 0, 512, 384);
    // Center book gutter shadow
    const g = jCtx.createLinearGradient(236, 0, 276, 0);
    g.addColorStop(0, 'rgba(60,40,20,0)'); g.addColorStop(0.5, 'rgba(40,25,10,0.35)'); g.addColorStop(1, 'rgba(60,40,20,0)');
    jCtx.fillStyle = g; jCtx.fillRect(236, 0, 40, 384);
    // Ruled sepia lines
    jCtx.strokeStyle = 'rgba(130, 108, 78, 0.24)'; jCtx.lineWidth = 1;
    for (let y = 44; y < 360; y += 26) {
      jCtx.beginPath(); jCtx.moveTo(22, y); jCtx.lineTo(238, y); jCtx.stroke();
      jCtx.beginPath(); jCtx.moveTo(274, y); jCtx.lineTo(490, y); jCtx.stroke();
    }
    // Left page header
    jCtx.fillStyle = '#2d1c10'; jCtx.font = 'italic 18px Georgia, serif';
    jCtx.fillText('Field Journal · Study', 28, 36);
    // Ink written entries
    jCtx.fillStyle = '#1b2640'; jCtx.font = 'italic 14.5px Georgia, serif';
    for (let i = 0; i < Math.min(linesCount, journalQuotes.length); i++) {
      const colX = i < 3 ? 28 : 280;
      const rowY = 70 + (i % 3) * 52;
      jCtx.fillText(journalQuotes[i].slice(0, 26), colX, rowY);
      jCtx.fillText(journalQuotes[i].slice(26), colX, rowY + 22);
    }
    jTex.needsUpdate = true;
  }
  redrawJournal(1);

  const jPages = new THREE.Mesh(
    new THREE.BoxGeometry(0.226, 0.010, 0.152),
    new THREE.MeshStandardMaterial({ map: jTex, roughness: 0.86 })
  );
  jPages.position.y = 0.010; jPages.receiveShadow = true;
  journalGroup.add(jPages);
  scene.add(journalGroup);
  refs.journalGroup = journalGroup;

  // Faceted Glass Inkwell with Unscrewable Brass Cap
  const inkwellGroup = new THREE.Group();
  inkwellGroup.position.set(0.18, 0.0, 0.28);
  const inkGlassMat = new THREE.MeshPhysicalMaterial({ color: '#1b2944', roughness: 0.08, transmission: 0.52, transparent: true, opacity: 0.85, clearcoat: 1.0 });
  const inkBase = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.036, 8), inkGlassMat);
  inkBase.position.y = 0.018; inkBase.castShadow = true; inkwellGroup.add(inkBase);
  const inkNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.012, 16), inkGlassMat);
  inkNeck.position.y = 0.041; inkwellGroup.add(inkNeck);
  const inkCap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.014, 18), brassMat);
  inkCap.position.y = 0.052; inkCap.castShadow = true;
  inkwellGroup.add(inkCap);
  scene.add(inkwellGroup);
  refs.inkwellGroup = inkwellGroup;

  // Ebonite & Gold-Nib Fountain Pen
  const penGroup = new THREE.Group();
  penGroup.position.set(-0.08, 0.008, 0.29);
  penGroup.rotation.y = -0.35;
  const penMat = new THREE.MeshPhysicalMaterial({ color: '#1a1b20', roughness: 0.16, clearcoat: 0.95 });
  const penBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0056, 0.125, 16), penMat);
  penBarrel.rotation.z = Math.PI / 2; penBarrel.castShadow = true; penGroup.add(penBarrel);
  const penRing = new THREE.Mesh(new THREE.TorusGeometry(0.0055, 0.0012, 8, 16), brassMat);
  penRing.rotation.y = Math.PI / 2; penRing.position.x = 0.012; penGroup.add(penRing);
  const penNib = new THREE.Mesh(new THREE.ConeGeometry(0.0042, 0.022, 10), brassMat);
  penNib.rotation.z = -Math.PI / 2; penNib.position.x = 0.072; penGroup.add(penNib);
  scene.add(penGroup);
  refs.penGroup = penGroup;
  let penWriteAnim = 0;

  harness.registerEntity('fountain_pen', {
    object3D: penGroup, category: 'prop', label: 'Gold-Nib Fountain Pen',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'plastic', mass_kg: 0.04, friction: 0.4, restitution: 0.16 }
  });
  harness.registerEntity('glass_inkwell', {
    object3D: inkwellGroup, category: 'prop', label: 'Faceted Indigo Inkwell',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'glass', mass_kg: 0.22, friction: 0.45, restitution: 0.18 }
  });
  harness.registerEntity('leather_journal', {
    object3D: journalGroup, category: 'prop', label: 'Open Field Journal',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'paper', mass_kg: 0.48, friction: 0.72, restitution: 0.08 }
  });
  vrRig.registerMovable('fountain_pen');
  vrRig.registerMovable('glass_inkwell');
  vrRig.registerMovable('leather_journal');

  harness.registerEdge('fountain_pen', 'glass_inkwell', {
    label: 'Capillary Nib Ink Refill',
    mechanism: 'Dipping fountain pen nib into uncapped glass inkwell replenishes ink reservoir',
    physicsLaw: 'inkwell_open => pen_ink_pct = 100%'
  });
  harness.registerEdge('fountain_pen', 'leather_journal', {
    label: 'Live Ink Writing on Parchment',
    mechanism: 'Nib transfers indigo ink onto ruled rag paper consuming ink reservoir',
    physicsLaw: 'pen_ink_pct >= 15 => lines += 1; pen_ink_pct -= 20'
  });

  harness.registerAction('s1_inkwell_cap', {
    label: 'R1 Inkwell: Unscrew / Close Brass Cap',
    tier: 'node', entities: ['glass_inkwell'],
    physicsLaw: 'Threaded brass cap seals indigo ink against evaporation',
    execute: (s) => {
      s.inkwell_open = !s.inkwell_open;
      audio.playClick(inkwellGroup.position, { pitch: s.inkwell_open ? 1240 : 880, volume: 0.22 });
      return { note: s.inkwell_open ? 'Unscrewed glass inkwell brass cap — ready to dip fountain pen.' : 'Screwed inkwell cap shut.' };
    }
  });

  harness.registerAction('s1_pen_dip', {
    label: 'R1 Pen: Dip Gold Nib Into Inkwell',
    tier: 'edge', entities: ['fountain_pen', 'glass_inkwell'],
    physicsLaw: 'Capillary channel draws liquid indigo ink into nib feed',
    precondition: (s) => s.inkwell_open ? { ok: true } : { ok: false, reason: 'Unscrew the glass inkwell cap first!' },
    execute: (s) => {
      s.pen_ink_pct = 100;
      audio.playGlassClink(inkwellGroup.position, { pitch: 2300, volume: 0.20 });
      return { note: 'Dipped gold nib into indigo inkwell — pen reservoir 100% full!' };
    }
  });

  harness.registerAction('s1_journal_write', {
    label: 'R1 Journal: Write Next Midnight Entry',
    tier: 'edge', entities: ['fountain_pen', 'leather_journal'],
    physicsLaw: 'Nib stroke deposits cursive ink onto parchment & drains 20% ink',
    precondition: (s) => s.pen_ink_pct >= 15 ? { ok: true } : { ok: false, reason: 'Fountain pen is dry! Unscrew inkwell and dip nib first.' },
    execute: (s) => {
      s.pen_ink_pct = Math.max(0, s.pen_ink_pct - 20);
      s.journal_lines = Math.min(journalQuotes.length, s.journal_lines + 1);
      redrawJournal(s.journal_lines);
      penWriteAnim = 1.1;
      audio.playPaperRustle(journalGroup.position, { volume: 0.24 });
      return { note: `Wrote entry #${s.journal_lines} in leather journal (${s.pen_ink_pct}% ink left).` };
    }
  });

  vrRig.registerEntityClickHandler('glass_inkwell', () => harness.performAction('s1_inkwell_cap'));
  vrRig.registerEntityClickHandler('fountain_pen', () => {
    if (harness.state.pen_ink_pct < 20 && harness.state.inkwell_open) harness.performAction('s1_pen_dip');
    else harness.performAction('s1_journal_write');
  });
  vrRig.registerEntityClickHandler('leather_journal', () => harness.performAction('s1_journal_write'));

  // =========================================================================
  // ROUND 2: BRASS CANDLE SNUFFER + CRIMSON WAX SEAL STAMP & ENVELOPE
  // =========================================================================
  const snufferGroup = new THREE.Group();
  snufferGroup.position.set(0.49, 0.010, 0.04);
  const snufRod = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0032, 0.16, 10), brassMat);
  snufRod.rotation.z = Math.PI / 2; snufRod.castShadow = true; snufferGroup.add(snufRod);
  const snufBell = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.026, 18, 1, true), brassMat);
  snufBell.position.set(-0.082, -0.004, 0); snufBell.castShadow = true; snufferGroup.add(snufBell);
  scene.add(snufferGroup);
  refs.snufferGroup = snufferGroup;
  let snufAnim = 0;

  // Folded Cream Letter Envelope + Wax Seal Stamp
  const envGroup = new THREE.Group();
  envGroup.position.set(0.48, 0.0, 0.28);
  envGroup.rotation.y = -0.14;
  const envMesh = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.005, 0.110), new THREE.MeshStandardMaterial({ color: '#f3ebd8', roughness: 0.88 }));
  envMesh.position.y = 0.0025; envMesh.castShadow = true; envMesh.receiveShadow = true;
  envGroup.add(envMesh);
  // Embossed Crimson Wax Seal (appears when stamped with hot molten candle wax!)
  const waxSeal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.017, 0.004, 20),
    new THREE.MeshPhysicalMaterial({ color: '#991b1b', roughness: 0.28, clearcoat: 0.72 })
  );
  waxSeal.position.set(0, 0.006, 0.0);
  waxSeal.visible = false;
  envGroup.add(waxSeal);
  // Turned Walnut & Brass Seal Stamp standing beside envelope
  const stampMesh = new THREE.Mesh(
    GeometryCraft.sculptedLathe([[0, 0], [0.012, 0], [0.011, 0.012], [0.006, 0.022], [0.014, 0.046], [0.012, 0.062], [0, 0.066]], 22),
    brassMat
  );
  stampMesh.position.set(0.095, 0, -0.02); stampMesh.castShadow = true;
  envGroup.add(stampMesh);
  scene.add(envGroup);
  refs.envGroup = envGroup;

  harness.registerEntity('candle_snuffer', {
    object3D: snufferGroup, category: 'prop', label: 'Antique Brass Candle Snuffer',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'metal', mass_kg: 0.12, friction: 0.4, restitution: 0.22 }
  });
  harness.registerEntity('wax_seal_letter', {
    object3D: envGroup, category: 'prop', label: 'Envelope & Brass Wax Seal Stamp',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'paper', mass_kg: 0.14, friction: 0.65, restitution: 0.1 }
  });
  vrRig.registerMovable('candle_snuffer');
  vrRig.registerMovable('wax_seal_letter');

  harness.registerAction('s2_snuff_candle', {
    label: 'R2 Snuffer: Suffocate Candle Flame',
    tier: 'edge', entities: ['candle_snuffer', 'candle'],
    physicsLaw: 'Brass bell deprives wick of O2, extinguishing combustion cleanly without wax splatter',
    precondition: (s) => s.candle_lit ? { ok: true } : { ok: false, reason: 'Candle is not lit — ignite it first!' },
    execute: (s) => {
      s.candle_lit = false;
      snufAnim = 1.2;
      audio.playNoiseBurst(refs.candleGroup.position, { freq: 900, Q: 1.5, duration: 0.26, volume: 0.24 });
      if (refs.spawnSmoke) refs.spawnSmoke(refs.candleGroup.position.clone().add(new THREE.Vector3(0, 0.17, 0)), 14);
      return { note: 'Lowered brass bell snuffer — flame suffocated cleanly with curling smoke!' };
    }
  });

  harness.registerAction('s2_stamp_wax_seal', {
    label: 'R2 Wax Stamp: Drip Wax & Emboss Letter',
    tier: 'edge', entities: ['wax_seal_letter', 'candle'],
    physicsLaw: 'Molten paraffin/crimson wax cools below 58°C capturing brass crest impression',
    precondition: (s) => (!s.envelope_sealed && (s.candle_lit || s.candle_wax_pool_mm > 1.2)) ? { ok: true } : { ok: false, reason: s.envelope_sealed ? 'Envelope already sealed with crimson wax.' : 'Light the candle to melt sealing wax first!' },
    execute: (s) => {
      s.envelope_sealed = true;
      waxSeal.visible = true;
      audio.playDoorThud(envGroup.position, { pitch: 310, volume: 0.22 });
      return { note: 'Pressed brass signet into hot crimson wax — letter sealed!' };
    }
  });

  vrRig.registerEntityClickHandler('candle_snuffer', () => harness.performAction('s2_snuff_candle'));
  vrRig.registerEntityClickHandler('wax_seal_letter', () => harness.performAction('s2_stamp_wax_seal'));

  // =========================================================================
  // ROUND 3: PORCELAIN TEAPOT, TEACUP & SAUCER, SUGAR & STIRRING SPOON
  // =========================================================================
  const teapotGroup = new THREE.Group();
  teapotGroup.position.set(0.68, 0.0, -0.05);
  const celadonMat = new THREE.MeshPhysicalMaterial({ color: '#d8dfd5', roughness: 0.16, clearcoat: 0.92, clearcoatRoughness: 0.08 });
  const potProf = [
    [0, 0], [0.046, 0], [0.068, 0.032], [0.072, 0.072], [0.058, 0.105], [0.036, 0.118], [0.034, 0.125]
  ];
  const potBody = new THREE.Mesh(GeometryCraft.sculptedLathe(potProf, 32), celadonMat);
  potBody.castShadow = true; potBody.receiveShadow = true; teapotGroup.add(potBody);
  const potLid = new THREE.Mesh(new THREE.SphereGeometry(0.035, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), celadonMat);
  potLid.position.y = 0.118; potLid.scale.y = 0.45; teapotGroup.add(potLid);
  const potKnob = new THREE.Mesh(new THREE.SphereGeometry(0.010, 14, 12), brassMat);
  potKnob.position.y = 0.138; teapotGroup.add(potKnob);
  const tpSpout = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.062, 0.045, 0), new THREE.Vector3(-0.098, 0.078, 0), new THREE.Vector3(-0.112, 0.112, 0)]), 16, 0.008, 10, false),
    celadonMat
  );
  const tpHandle = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.056, 0.095, 0), new THREE.Vector3(0.098, 0.088, 0), new THREE.Vector3(0.102, 0.045, 0), new THREE.Vector3(0.064, 0.035, 0)]), 16, 0.007, 10, false),
    celadonMat
  );
  teapotGroup.add(tpSpout, tpHandle);
  scene.add(teapotGroup);
  refs.teapotGroup = teapotGroup;

  // Porcelain Teacup on Saucer
  const teacupGroup = new THREE.Group();
  teacupGroup.position.set(0.60, 0.0, 0.13);
  const saucer = new THREE.Mesh(GeometryCraft.sculptedLathe([[0, 0], [0.032, 0], [0.062, 0.010], [0.066, 0.015], [0.063, 0.016], [0.030, 0.005], [0, 0.005]], 28), celadonMat);
  saucer.castShadow = true; saucer.receiveShadow = true; teacupGroup.add(saucer);
  const cup = new THREE.Mesh(GeometryCraft.sculptedLathe([[0, 0.006], [0.022, 0.006], [0.036, 0.026], [0.042, 0.064], [0.039, 0.066], [0.036, 0.062], [0.022, 0.014], [0, 0.014]], 28), celadonMat);
  cup.castShadow = true; teacupGroup.add(cup);
  const teaSurf = new THREE.Mesh(
    new THREE.CircleGeometry(0.036, 22),
    new THREE.MeshPhysicalMaterial({ color: '#7c360c', roughness: 0.06, clearcoat: 1.0, transparent: true, opacity: 0.90 })
  );
  teaSurf.rotation.x = -Math.PI / 2; teaSurf.position.y = 0.016; teaSurf.visible = false;
  teaSurf.userData.nonPhysical = true;
  teacupGroup.add(teaSurf);
  scene.add(teacupGroup);
  refs.teacupGroup = teacupGroup;
  let teaPourAnim = 0;

  harness.registerEntity('porcelain_teapot', {
    object3D: teapotGroup, category: 'prop', label: 'Celadon Porcelain Teapot',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'ceramic', mass_kg: 0.72, friction: 0.42, restitution: 0.15 }
  });
  harness.registerEntity('teacup_saucer', {
    object3D: teacupGroup, category: 'prop', label: 'Earl Grey Teacup & Saucer',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'ceramic', mass_kg: 0.28, friction: 0.42, restitution: 0.18 }
  });
  vrRig.registerMovable('porcelain_teapot');
  vrRig.registerMovable('teacup_saucer');

  harness.registerEdge('porcelain_teapot', 'teacup_saucer', {
    label: 'Steaming Tea Pour & Thermal Transfer',
    mechanism: 'Tilting teapot pours 86°C Earl Grey tea into teacup raising meniscus & steam',
    physicsLaw: 'dV_cup = +Q_pour; dT_tea/dt = -k_cool*(T_tea - T_room)'
  });

  harness.registerAction('s3_pour_tea', {
    label: 'R3 Teapot: Pour Steaming Earl Grey Tea',
    tier: 'edge', entities: ['porcelain_teapot', 'teacup_saucer'],
    physicsLaw: 'Gravity spout discharge fills porcelain cup & releases rising steam',
    precondition: (s) => s.teapot_fill > 0.12 ? { ok: true } : { ok: false, reason: 'Teapot is empty!' },
    execute: (s) => {
      s.teapot_fill = Math.max(0, s.teapot_fill - 0.30);
      s.tea_cup_fill = Math.min(1.0, s.tea_cup_fill + 0.78);
      s.tea_temp_c = 84.0;
      teaPourAnim = 1.2;
      audio.playPour(teacupGroup.position, { pitch: 690, duration: 0.8, volume: 0.28 });
      return { note: 'Poured hot steaming Earl Grey tea into celadon teacup!' };
    }
  });

  harness.registerAction('s3_tea_sugar_sip', {
    label: 'R3 Teacup: Drop Sugar Cube & Stir / Sip',
    tier: 'node', entities: ['teacup_saucer'],
    physicsLaw: 'Sucrose dissolves faster in hot tea; sipping lowers liquid meniscus',
    precondition: (s) => s.tea_cup_fill > 0.1 ? { ok: true } : { ok: false, reason: 'Pour tea into the cup first!' },
    execute: (s) => {
      if (s.tea_sugar_cubes < 2) {
        s.tea_sugar_cubes += 1;
        audio.playGlassClink(teacupGroup.position, { pitch: 2650, volume: 0.24 });
        return { note: `Dropped sugar cube #${s.tea_sugar_cubes} and stirred with clinking spoon.` };
      }
      s.tea_cup_fill = Math.max(0, s.tea_cup_fill - 0.35);
      audio.playPour(teacupGroup.position, { pitch: 480, duration: 0.28, volume: 0.15 });
      return { note: `Sipped warm sweet Earl Grey (${(s.tea_cup_fill * 100).toFixed(0)}% remaining).` };
    }
  });

  vrRig.registerEntityClickHandler('porcelain_teapot', () => harness.performAction('s3_pour_tea'));
  vrRig.registerEntityClickHandler('teacup_saucer', () => harness.performAction('s3_tea_sugar_sip'));

  // =========================================================================
  // ROUND 4: ANTIQUE BRASS MANTEL CLOCK (LIVE HANDS + 1Hz TICK + CHIME!)
  // =========================================================================
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-0.25, 0.0, -0.24);
  clockGroup.rotation.y = 0.22;
  const clkWood = PhotoMaterials.walnutWoodRich({ repeat: [1, 1] });
  const clkBase = new THREE.Mesh(GeometryCraft.beveledBox(0.165, 0.024, 0.072, { radius: 0.006, bevel: 0.003 }), clkWood);
  clkBase.castShadow = true; clkBase.receiveShadow = true; clockGroup.add(clkBase);
  const clkBody = new THREE.Mesh(GeometryCraft.beveledBox(0.138, 0.125, 0.056, { radius: 0.018, bevel: 0.004 }), clkWood);
  clkBody.position.y = 0.022; clkBody.castShadow = true; clockGroup.add(clkBody);
  const clkBezel = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.005, 10, 32), brassMat);
  clkBezel.position.set(0, 0.092, 0.029); clockGroup.add(clkBezel);

  // Crisp antique Roman numeral dial
  const cClk = document.createElement('canvas'); cClk.width = cClk.height = 256;
  const gClk = cClk.getContext('2d');
  gClk.fillStyle = '#f6eedb'; gClk.beginPath(); gClk.arc(128, 128, 124, 0, Math.PI * 2); gClk.fill();
  gClk.strokeStyle = '#1e1b18'; gClk.lineWidth = 4; gClk.beginPath(); gClk.arc(128, 128, 114, 0, Math.PI * 2); gClk.stroke();
  const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  gClk.fillStyle = '#181410'; gClk.font = 'bold 20px Georgia, serif'; gClk.textAlign = 'center'; gClk.textBaseline = 'middle';
  romans.forEach((rm, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    gClk.fillText(rm, 128 + Math.cos(a) * 90, 128 + Math.sin(a) * 90);
  });
  const clkDial = new THREE.Mesh(new THREE.CircleGeometry(0.045, 28), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(cClk), roughness: 0.42 }));
  clkDial.position.set(0, 0.092, 0.029); clockGroup.add(clkDial);

  // Sweeping clock hands!
  const handMat = new THREE.MeshStandardMaterial({ color: '#141418', metalness: 0.6, roughness: 0.3 });
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.026, 0.002), handMat);
  hourHand.geometry.translate(0, 0.011, 0); hourHand.position.set(0, 0.092, 0.031);
  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.0024, 0.036, 0.002), handMat);
  minHand.geometry.translate(0, 0.016, 0); minHand.position.set(0, 0.092, 0.032);
  const secHand = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.039, 0.002), new THREE.MeshStandardMaterial({ color: '#b91c1c' }));
  secHand.geometry.translate(0, 0.016, 0); secHand.position.set(0, 0.092, 0.033);
  clockGroup.add(hourHand, minHand, secHand);
  scene.add(clockGroup);
  refs.clockGroup = clockGroup;
  let clkTickAccum = 0, clkTock = false;

  harness.registerEntity('mantel_clock', {
    object3D: clockGroup, category: 'prop', label: 'Antique Brass Mantel Clock',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'wood', mass_kg: 1.35, friction: 0.55, restitution: 0.14 }
  });
  vrRig.registerMovable('mantel_clock');

  harness.registerAction('s4_clock_wind', {
    label: 'R4 Clock: Wind Brass Mainspring Key',
    tier: 'node', entities: ['mantel_clock'],
    physicsLaw: 'Ratchet key winds helical mainspring restoring 1Hz escapement oscillation',
    execute: (s) => {
      s.clock_mainspring_pct = 100.0;
      s.clock_ticking = true;
      audio.playClick(clockGroup.position, { pitch: 1620, volume: 0.22 });
      setTimeout(() => audio.playClick(clockGroup.position, { pitch: 1800, volume: 0.18 }), 85);
      return { note: 'Wound brass clock mainspring to 100% — crisp 1Hz tick-tock running.' };
    }
  });

  harness.registerAction('s4_clock_chime', {
    label: 'R4 Clock: Strike Midnight Westminster Chime',
    tier: 'node', entities: ['mantel_clock'],
    physicsLaw: 'Striker hammers strike tuned bronze chime rods in Westminster cadence',
    execute: () => {
      audio.playChimeSequence(clockGroup.position, [659.25, 523.25, 587.33, 392.0], 0.34);
      setTimeout(() => audio.playBellRing(clockGroup.position, { pitch: 392.0, duration: 2.0, volume: 0.30 }), 1450);
      return { note: 'Striking midnight Westminster chime across the quiet study...' };
    }
  });

  vrRig.registerEntityClickHandler('mantel_clock', () => harness.performAction('s4_clock_chime'));

  // =========================================================================
  // ROUND 5: PULL-OUT WALNUT DESK DRAWERS (LEFT & RIGHT) WITH STASHED ARTIFACTS
  // =========================================================================
  const makeDeskDrawer = (xCenter) => {
    const dg = new THREE.Group();
    dg.position.set(xCenter, -0.10, 0.36);
    const face = new THREE.Mesh(GeometryCraft.beveledBox(0.56, 0.105, 0.022, { radius: 0.004, bevel: 0.002 }), clkWood);
    face.position.set(0, -0.052, 0.06); face.castShadow = true; face.receiveShadow = true;
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.082, 0.38), new THREE.MeshStandardMaterial({ color: '#472813', roughness: 0.84 }));
    tray.position.set(0, -0.008, -0.14);
    // Antique brass bail pull handle
    const pull = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0038, 8, 18, Math.PI), brassMat);
    pull.rotation.x = Math.PI; pull.position.set(0, 0.008, 0.078);
    // Stashed brass skeleton key & letter inside drawer!
    const keyShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.075, 8), brassMat);
    keyShaft.rotation.z = Math.PI / 2; keyShaft.position.set(-0.08, 0.036, -0.06);
    const stashPaper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.006, 0.10), new THREE.MeshStandardMaterial({ color: '#efe5ce', roughness: 0.9 }));
    stashPaper.position.set(0.08, 0.036, -0.06);
    dg.add(face, tray, pull, keyShaft, stashPaper);
    scene.add(dg);
    return dg;
  };
  const drawerLeft = makeDeskDrawer(-0.44);
  const drawerRight = makeDeskDrawer(0.44);

  harness.registerEntity('desk_drawers', {
    object3D: drawerLeft, category: 'architecture', label: 'Walnut Desk Drawers (L/R)',
    interactable: true, physics: { material: 'wood', mass_kg: 6.5 }
  });

  harness.registerAction('s5_drawer_left', {
    label: 'R5 Drawer: Pull Open / Shut Left Desk Drawer',
    tier: 'node', entities: ['desk_drawers', 'desk'],
    physicsLaw: 'Damped hardwood runners translate drawer out 26cm revealing brass key & letters',
    execute: (s) => {
      s.drawer_left_open = !s.drawer_left_open;
      audio.playDoorThud(drawerLeft.position, { pitch: s.drawer_left_open ? 220 : 165, volume: 0.26 });
      return { note: s.drawer_left_open ? 'Slid left walnut desk drawer open — brass key & archive notes inside.' : 'Pushed left desk drawer shut.' };
    }
  });

  harness.registerAction('s5_drawer_right', {
    label: 'R5 Drawer: Pull Open / Shut Right Desk Drawer',
    tier: 'node', entities: ['desk_drawers', 'desk'],
    physicsLaw: 'Damped hardwood runners translate right drawer revealing spare supplies',
    execute: (s) => {
      s.drawer_right_open = !s.drawer_right_open;
      audio.playDoorThud(drawerRight.position, { pitch: s.drawer_right_open ? 235 : 170, volume: 0.26 });
      return { note: s.drawer_right_open ? 'Slid right walnut desk drawer open.' : 'Pushed right desk drawer shut.' };
    }
  });

  vrRig.registerEntityClickHandler('desk_drawers', () => harness.performAction('s5_drawer_left'));

  // =========================================================================
  // CONTINUOUS PHYSICS TICK FOR STUDY ROUNDS 1–5
  // =========================================================================
  onTick((dt, t) => {
    const s = harness.state;

    // R1: Inkwell cap lift/set-aside + pen write wiggle
    inkCap.position.y += ((s.inkwell_open ? 0.007 : 0.052) - inkCap.position.y) * Math.min(1, dt * 10);
    inkCap.position.x += ((s.inkwell_open ? 0.042 : 0.0) - inkCap.position.x) * Math.min(1, dt * 10);
    if (penWriteAnim > 0.01) {
      penWriteAnim = Math.max(0, penWriteAnim - dt * 1.4);
      if (!vrRig.isEntityManuallyMoved('fountain_pen')) {
        penGroup.position.set(-0.24 + Math.sin(t * 22) * 0.035, 0.048, 0.27 + Math.cos(t * 14) * 0.018);
        penGroup.rotation.z = -0.75;
      }
    } else if (!vrRig.isEntityManuallyMoved('fountain_pen')) {
      penGroup.position.lerp(new THREE.Vector3(-0.08, 0.008, 0.29), Math.min(1, dt * 7));
      penGroup.rotation.z *= Math.exp(-8 * dt);
    }

    // R2: Snuffer animation over candle wick
    if (snufAnim > 0.01) {
      snufAnim = Math.max(0, snufAnim - dt * 1.3);
      const u = Math.sin(Math.min(1, snufAnim) * Math.PI);
      if (!vrRig.isEntityManuallyMoved('candle_snuffer')) {
        snufferGroup.position.set(0.49 - u * 0.04, 0.010 + u * 0.17, 0.04 - u * 0.02);
      }
    }

    // R3: Teacup liquid meniscus, Newton cooling + teapot pour arc
    teaSurf.visible = s.tea_cup_fill > 0.02;
    teaSurf.position.y = 0.014 + s.tea_cup_fill * 0.044;
    if (s.tea_cup_fill > 0.05) {
      s.tea_temp_c = Math.max(22.0, s.tea_temp_c - dt * 0.14);
      if (s.tea_temp_c > 52 && Math.random() < 0.08 && refs.spawnSmoke) {
        refs.spawnSmoke(teacupGroup.position.clone().add(new THREE.Vector3(0, 0.07, 0)), 1);
      }
    }
    if (teaPourAnim > 0.01) {
      teaPourAnim = Math.max(0, teaPourAnim - dt * 1.25);
      const a = Math.sin(Math.min(1, teaPourAnim) * Math.PI);
      if (!vrRig.isEntityManuallyMoved('porcelain_teapot')) {
        teapotGroup.rotation.z = a * 0.72;
        teapotGroup.position.set(0.68 - a * 0.02, a * 0.12, -0.05 + a * 0.14);
      }
    }

    // R4: Mechanical clock live hands + 1Hz spatial escapement tick
    if (s.clock_ticking && s.clock_mainspring_pct > 0) {
      s.clock_mainspring_pct = Math.max(0, s.clock_mainspring_pct - dt * 0.015);
      const secAngle = -(t % 60) / 60 * Math.PI * 2;
      secHand.rotation.z = secAngle;
      minHand.rotation.z = -((t / 60) % 60) / 60 * Math.PI * 2 - 0.18;
      hourHand.rotation.z = -((t / 3600) % 12) / 12 * Math.PI * 2 - 0.04;
      clkTickAccum += dt;
      if (clkTickAccum >= 1.0) {
        clkTickAccum -= 1.0;
        clkTock = !clkTock;
        audio.playClockTick(clockGroup.position, { loud: false, tock: clkTock });
      }
    }

    // R5: Smooth hardwood desk drawer glide
    drawerLeft.position.z += ((s.drawer_left_open ? 0.62 : 0.36) - drawerLeft.position.z) * Math.min(1, dt * 8);
    drawerRight.position.z += ((s.drawer_right_open ? 0.62 : 0.36) - drawerRight.position.z) * Math.min(1, dt * 8);
  });

  onReset(() => {
    redrawJournal(1);
    waxSeal.visible = false;
    penGroup.position.set(-0.08, 0.008, 0.29);
    inkwellGroup.position.set(0.18, 0.0, 0.28);
    journalGroup.position.set(-0.26, 0.0, 0.27);
    snufferGroup.position.set(0.49, 0.010, 0.04);
    envGroup.position.set(0.48, 0.0, 0.28);
    teapotGroup.position.set(0.68, 0.0, -0.05);
    teacupGroup.position.set(0.60, 0.0, 0.13);
    clockGroup.position.set(-0.25, 0.0, -0.24);
    penWriteAnim = 0; snufAnim = 0; teaPourAnim = 0;
  });
}
