import * as THREE from '../../vendor/three/three.module.min.js';
import { GeometryCraft } from '../../harness/asset_craft.js';
import { PhotoMaterials, PhotoShaders } from '../../harness/photoreal_engine.js';

/**
 * Midnight Study Incremental Realism — Rounds 6 to 10
 *  R6: Brass Optical Magnifying Glass (Caustic Focus Ring) & Folding Tortoiseshell Reading Glasses
 *  R7: Walnut Vintage Tube Radio (Glowing Tubes, Power Coupled to Grid, 4 Procedural 3D Audio Stations!)
 *  R8: Interactive Live Dark-Mode Laptop Terminal (Mechanical Key Typing + Mode Switching + Telemetry!)
 *  R9: Midnight Rainstorm & Distant Thunder Weather System (Running Window Raindrops + Lightning + Audio!)
 * R10: Tilted 23.4° Antique Terrestrial Globe on Brass Meridian Arc (Real Rotational Inertia & Bearing Drag!)
 */
export function installStudyRounds6To10(ctx) {
  const { scene, harness, vrRig, refs, onTick, onReset } = ctx;
  const audio = vrRig.audio;

  harness.addInitialState({
    glasses_folded: false,
    radio_on: false,
    radio_station: 1,         // 1=Nocturne Lo-Fi, 2=Jazz Rhodes, 3=Static
    radio_volume: 0.65,
    laptop_app: 'terminal',   // 'terminal' | 'weather' | 'telemetry'
    laptop_lines_typed: 2,
    rainstorm_active: false,
    rain_intensity: 0.0,
    globe_spin_rpm: 0.0
  });

  const brassMat = new THREE.MeshStandardMaterial({ color: '#cfa753', metalness: 0.92, roughness: 0.22 });

  // =========================================================================
  // ROUND 6: BRASS OPTICAL MAGNIFYING GLASS & FOLDING READING GLASSES
  // =========================================================================
  const magGroup = new THREE.Group();
  magGroup.position.set(-0.34, 0.008, 0.07);
  magGroup.rotation.y = 0.55;
  const magRim = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0042, 12, 32), brassMat);
  magRim.rotation.x = Math.PI / 2; magRim.castShadow = true; magGroup.add(magRim);
  const magLens = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 24, 14),
    new THREE.MeshPhysicalMaterial({ color: '#e8f5ff', roughness: 0.03, transmission: 0.92, thickness: 0.015, ior: 1.54, transparent: true, opacity: 0.45, clearcoat: 1.0 })
  );
  magLens.scale.y = 0.16; magGroup.add(magLens);
  const magHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 0.095, 14), PhotoMaterials.walnutWoodRich({ repeat: [1, 1] }));
  magHandle.rotation.z = Math.PI / 2; magHandle.position.x = 0.084; magHandle.castShadow = true;
  magGroup.add(magHandle);
  // Subtle optical focused light spot beneath lens
  const causticSpot = new THREE.Mesh(
    new THREE.CircleGeometry(0.022, 20),
    new THREE.MeshBasicMaterial({ color: '#ffe8ad', transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  causticSpot.rotation.x = -Math.PI / 2; causticSpot.position.y = -0.005;
  causticSpot.userData.nonPhysical = true;
  magGroup.add(causticSpot);
  scene.add(magGroup);
  refs.magGroup = magGroup;

  // Folding Tortoiseshell Reading Glasses
  const specsGroup = new THREE.Group();
  specsGroup.position.set(-0.06, 0.015, 0.35);
  specsGroup.rotation.y = 0.26;
  const tortMat = new THREE.MeshPhysicalMaterial({ color: '#4a2610', roughness: 0.22, clearcoat: 0.85 });
  for (const sx of [-0.028, 0.028]) {
    const fr = new THREE.Mesh(new THREE.TorusGeometry(0.020, 0.0026, 8, 22), tortMat);
    fr.position.set(sx, 0.004, 0); specsGroup.add(fr);
    const gl = new THREE.Mesh(new THREE.CircleGeometry(0.019, 18), new THREE.MeshPhysicalMaterial({ color: '#d8edff', transparent: true, opacity: 0.24, roughness: 0.05, clearcoat: 1.0 }));
    gl.position.set(sx, 0.004, 0); specsGroup.add(gl);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.003, 0.003), tortMat);
  bridge.position.y = 0.008; specsGroup.add(bridge);
  const templeLPiv = new THREE.Group(); templeLPiv.position.set(-0.048, 0.008, 0);
  const templeL = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.004, 0.115), tortMat);
  templeL.position.z = -0.057; templeLPiv.add(templeL);
  const templeRPiv = new THREE.Group(); templeRPiv.position.set(0.048, 0.008, 0);
  const templeR = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.004, 0.115), tortMat);
  templeR.position.z = -0.057; templeRPiv.add(templeR);
  specsGroup.add(templeLPiv, templeRPiv);
  scene.add(specsGroup);

  harness.registerEntity('magnifying_glass', {
    object3D: magGroup, category: 'prop', label: 'Brass Optical Magnifier',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'glass', mass_kg: 0.18, friction: 0.42, restitution: 0.18 }
  });
  harness.registerEntity('reading_glasses', {
    object3D: specsGroup, category: 'prop', label: 'Tortoiseshell Reading Glasses',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'plastic', mass_kg: 0.04, friction: 0.5, restitution: 0.22 }
  });
  vrRig.registerMovable('magnifying_glass');
  vrRig.registerMovable('reading_glasses');

  harness.registerAction('s6_glasses_fold', {
    label: 'R6 Glasses: Fold / Unfold Eyeglass Temples',
    tier: 'node', entities: ['reading_glasses'],
    physicsLaw: 'Spring barrel hinges snap eyeglass arms between open (0°) & folded (86°)',
    execute: (s) => {
      s.glasses_folded = !s.glasses_folded;
      audio.playClick(specsGroup.position, { pitch: 1580, volume: 0.18 });
      return { note: s.glasses_folded ? 'Folded reading glasses neatly onto walnut desk.' : 'Unfolded tortoiseshell reading glasses.' };
    }
  });
  vrRig.registerEntityClickHandler('reading_glasses', () => harness.performAction('s6_glasses_fold'));
  vrRig.registerEntityClickHandler('magnifying_glass', () => {
    audio.playGlassClink(magGroup.position, { pitch: 2240, volume: 0.18 });
    harness.setState({ top_book_open: true });
  });

  // =========================================================================
  // ROUND 7: WALNUT VINTAGE TUBE RADIO (GLOWING DIAL + 3D PROCEDURAL MUSIC!)
  // =========================================================================
  const radioGroup = new THREE.Group();
  radioGroup.position.set(0.67, 0.0, -0.25);
  radioGroup.rotation.y = -0.34;
  const radioWood = PhotoMaterials.walnutWoodRich({ repeat: [1.5, 1.5] });
  const radioBox = new THREE.Mesh(GeometryCraft.beveledBox(0.24, 0.148, 0.125, { radius: 0.014, bevel: 0.005 }), radioWood);
  radioBox.castShadow = true; radioBox.receiveShadow = true; radioGroup.add(radioBox);
  // Woven gold speaker grille
  const grilleMat = PhotoMaterials.wovenLinenFabric({ color: [192, 166, 118], dark: [98, 78, 46], repeat: [8, 6] });
  const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.105), grilleMat);
  grille.position.set(-0.046, 0.076, 0.064); radioGroup.add(grille);
  // Glowing amber vacuum-tube frequency dial!
  const dialGlowMat = new THREE.MeshStandardMaterial({ color: '#3b2412', emissive: '#ffaa44', emissiveIntensity: 0.0, roughness: 0.2 });
  const radioDial = new THREE.Mesh(new THREE.PlaneGeometry(0.088, 0.044), dialGlowMat);
  radioDial.position.set(0.062, 0.098, 0.064); radioGroup.add(radioDial);
  const needleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.036, 0.003), new THREE.MeshStandardMaterial({ color: '#ef4444' }));
  needleMesh.position.set(0.052, 0.098, 0.066); radioGroup.add(needleMesh);
  // Dual rotary brass knobs (Power/Vol + Station Tune)
  const volKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.014, 20), brassMat);
  volKnob.rotation.x = Math.PI / 2; volKnob.position.set(0.036, 0.042, 0.068);
  const tuneKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.014, 20), brassMat);
  tuneKnob.rotation.x = Math.PI / 2; tuneKnob.position.set(0.086, 0.042, 0.068);
  radioGroup.add(volKnob, tuneKnob);
  scene.add(radioGroup);
  refs.radioGroup = radioGroup;

  audio.registerContinuousLoop('radio_static', { filterType: 'bandpass', freq: 1850, Q: 1.1, pos: [0.67, 0.08, -0.25], refDistance: 0.75 });
  let musicNoteTimer = 0, musicStep = 0;

  harness.registerEntity('tube_radio', {
    object3D: radioGroup, category: 'prop', label: 'Walnut Vacuum-Tube Radio',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'wood', mass_kg: 2.1, friction: 0.58, restitution: 0.12 }
  });
  vrRig.registerMovable('tube_radio');

  harness.registerAction('s7_radio_power', {
    label: 'R7 Radio: Click Power Knob ON/OFF',
    tier: 'edge', entities: ['tube_radio'],
    physicsLaw: 'AC vacuum tube filament warm-up requires live grid_power',
    precondition: (s) => (s.radio_on || s.grid_power) ? { ok: true } : { ok: false, reason: 'Grid power is out — restore circuit breaker first!' },
    execute: (s) => {
      s.radio_on = !s.radio_on;
      audio.playSwitchSnap(radioGroup.position, { heavy: false });
      return { note: s.radio_on ? 'Tube radio dial glowing warm amber — broadcasting nocturnal jazz/lo-fi!' : 'Switched walnut tube radio OFF.' };
    }
  });

  harness.registerAction('s7_radio_tune', {
    label: 'R7 Radio: Turn Tuning Dial (Lo-Fi / Jazz / Static)',
    tier: 'node', entities: ['tube_radio'],
    physicsLaw: 'Variable capacitor sweeps FM carrier across midnight stations',
    precondition: (s) => (s.radio_on && s.grid_power) ? { ok: true } : { ok: false, reason: 'Switch the tube radio ON first.' },
    execute: (s) => {
      s.radio_station = (s.radio_station % 3) + 1;
      audio.playNoiseBurst(radioGroup.position, { freq: 2400, Q: 1.4, duration: 0.18, volume: 0.22 });
      const names = ['', '88.5 FM Midnight Lo-Fi Chords', '94.3 FM Nocturnal Rhodes Jazz', '101.9 FM Inter-Station Static'];
      return { note: `Tuned vacuum-tube radio to ${names[s.radio_station]}.` };
    }
  });

  vrRig.registerEntityClickHandler('tube_radio', () => {
    if (!harness.state.radio_on) harness.performAction('s7_radio_power');
    else harness.performAction('s7_radio_tune');
  });

  // =========================================================================
  // ROUND 8: LIVE INTERACTIVE DARK-MODE LAPTOP TERMINAL & MECHANICAL TYPING
  // =========================================================================
  const termCanvas = document.createElement('canvas'); termCanvas.width = 512; termCanvas.height = 320;
  const termCtx = termCanvas.getContext('2d');
  const termTex = new THREE.CanvasTexture(termCanvas); termTex.colorSpace = THREE.SRGBColorSpace;
  const codeLines = [
    '$ cwm-harness --world midnight_study --vr',
    '> MuJoCo 3.16 contact solver: PASS (ke=0.00J)',
    '> HRTF 3D spatial listener: LOCKED (6-DoF)',
    '> Thermal candle ODE: T_melt=58C, draft_coupled',
    '> Rainstorm & window acoustics: ACTIVE',
    '> Saving live state snapshot to memory...'
  ];
  function redrawLaptopOS() {
    const s = harness.state;
    termCtx.fillStyle = '#0b101a'; termCtx.fillRect(0, 0, 512, 320);
    // macOS-style sleek dark titlebar
    termCtx.fillStyle = '#151c2c'; termCtx.fillRect(0, 0, 512, 26);
    ['#ef4444', '#f59e0b', '#22c55e'].forEach((c, i) => {
      termCtx.fillStyle = c; termCtx.beginPath(); termCtx.arc(16 + i * 16, 13, 4.5, 0, Math.PI * 2); termCtx.fill();
    });
    termCtx.fillStyle = '#94a3b8'; termCtx.font = '600 11px monospace';
    termCtx.fillText(`CWM-OS · ${s.laptop_app.toUpperCase()}  |  BAT ${Math.round(s.laptop_battery_pct)}% ${s.grid_power ? '⚡AC' : '🔋'}`, 78, 17);

    if (s.laptop_app === 'terminal') {
      termCtx.font = '13px monospace';
      for (let i = 0; i < Math.min(s.laptop_lines_typed, codeLines.length); i++) {
        termCtx.fillStyle = i % 2 === 0 ? '#7dd3fc' : '#86efac';
        termCtx.fillText(codeLines[i], 16, 56 + i * 32);
      }
      termCtx.fillStyle = '#f8fafc';
      termCtx.fillRect(16, 56 + Math.min(s.laptop_lines_typed, codeLines.length) * 32 - 12, 9, 15);
    } else if (s.laptop_app === 'weather') {
      termCtx.fillStyle = '#e2e8f0'; termCtx.font = 'bold 26px sans-serif';
      termCtx.fillText(s.rainstorm_active ? '🌧 Midnight Rainstorm' : '🌙 Clear Midnight Sky', 22, 82);
      termCtx.fillStyle = '#7dd3fc'; termCtx.font = '16px monospace';
      termCtx.fillText(`Window Draft:  ${(s.wind_draft_mps || 0).toFixed(2)} m/s`, 22, 134);
      termCtx.fillText(`Room Temp:     ${(s.room_temp_c || 20).toFixed(1)} °C`, 22, 168);
      termCtx.fillText(`Rain Level:    ${Math.round((s.rain_intensity || 0) * 100)} %`, 22, 202);
    } else {
      termCtx.fillStyle = '#facc15'; termCtx.font = 'bold 20px monospace';
      termCtx.fillText('LIVE PHYSICS TELEMETRY', 22, 68);
      termCtx.fillStyle = '#cbd5e1'; termCtx.font = '14px monospace';
      termCtx.fillText(`Candle Wick:  ${Math.round(s.candle_wick_temp_c)}°C (${s.candle_lit ? 'LIT' : 'OUT'})`, 22, 114);
      termCtx.fillText(`Tea Temp:     ${Math.round(s.tea_temp_c)}°C`, 22, 146);
      termCtx.fillText(`Tube Radio:   ${s.radio_on ? 'CH ' + s.radio_station : 'OFF'}`, 22, 178);
      termCtx.fillText(`Globe Spin:   ${s.globe_spin_rpm.toFixed(1)} RPM`, 22, 210);
    }
    termTex.needsUpdate = true;
  }
  // Immediately upgrade existing flat white laptop screen to crisp anti-glare dark-mode OS!
  if (refs.laptopScreenMat) {
    refs.laptopScreenMat.map = termTex;
    refs.laptopScreenMat.emissiveMap = termTex;
    refs.laptopScreenMat.emissive = new THREE.Color('#ffffff');
    refs.laptopScreenMat.roughness = 0.72;
    refs.laptopScreenMat.metalness = 0.0;
    refs.laptopScreenMat.needsUpdate = true;
    redrawLaptopOS();
  }

  harness.registerAction('s8_laptop_type', {
    label: 'R8 Laptop: Type Mechanical Keys on Terminal',
    tier: 'node', entities: ['laptop'],
    physicsLaw: 'Tactile key switches trigger crisp clicks & update live OLED framebuffer',
    precondition: (s) => (s.laptop_open && s.laptop_awake) ? { ok: true } : { ok: false, reason: 'Open and wake the laptop first.' },
    execute: (s) => {
      s.laptop_app = 'terminal';
      s.laptop_lines_typed = (s.laptop_lines_typed % codeLines.length) + 1;
      redrawLaptopOS();
      for (let k = 0; k < 5; k++) {
        setTimeout(() => audio.playClick(refs.laptopGroup.position, { pitch: 1150 + Math.random() * 420, volume: 0.16 }), k * 65);
      }
      return { note: `Typed terminal command line #${s.laptop_lines_typed} on laptop.` };
    }
  });

  harness.registerAction('s8_laptop_switch_app', {
    label: 'R8 Laptop: Switch App (Terminal / Weather / Physics)',
    tier: 'node', entities: ['laptop'],
    physicsLaw: 'OS compositor switches live workspace displaying real room sensor telemetry',
    precondition: (s) => (s.laptop_open && s.laptop_awake) ? { ok: true } : { ok: false, reason: 'Open and wake the laptop first.' },
    execute: (s) => {
      const apps = ['terminal', 'weather', 'telemetry'];
      s.laptop_app = apps[(apps.indexOf(s.laptop_app) + 1) % apps.length];
      redrawLaptopOS();
      audio.playClick(refs.laptopGroup.position, { pitch: 1450, volume: 0.18 });
      return { note: `Switched laptop screen to live ${s.laptop_app.toUpperCase()} view.` };
    }
  });

  // =========================================================================
  // ROUND 9: MIDNIGHT RAINSTORM & THUNDER OUTSIDE WINDOW (RAINDROPS + LIGHTNING!)
  // =========================================================================
  const rainGlassMat = PhotoShaders.condensationGlass({ tint: '#9bc4ec' });
  const rainOverlay = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 1.12), rainGlassMat);
  rainOverlay.position.set(0, 0.72, -0.558);
  rainOverlay.userData.nonPhysical = true;
  scene.add(rainOverlay);
  refs.rainGlassMat = rainGlassMat;

  const lightningLight = new THREE.DirectionalLight('#b9d6ff', 0.0);
  lightningLight.position.set(0.2, 1.8, -2.0);
  scene.add(lightningLight);
  audio.registerContinuousLoop('rain_window', { filterType: 'bandpass', freq: 1150, Q: 0.7, pos: [0, 0.65, -0.58], refDistance: 1.2 });
  let lightningTimer = 6.0, lightningFlash = 0;

  harness.registerAction('s9_rainstorm_toggle', {
    label: 'R9 Weather: Toggle Midnight Rainstorm & Thunder',
    tier: 'edge', entities: ['window'],
    physicsLaw: 'External precipitation coats glass panes & acoustic transmission rises when sash opens',
    execute: (s) => {
      s.rainstorm_active = !s.rainstorm_active;
      if (s.rainstorm_active) {
        s.clouds_clear = false;
        lightningFlash = 1.0;
        audio.playNoiseBurst([0, 1.1, -1.6], { freq: 110, Q: 0.8, duration: 1.6, volume: 0.42, filterType: 'lowpass' });
      }
      redrawLaptopOS();
      return { note: s.rainstorm_active ? 'Midnight rainstorm rolled in! Rain streaks running down window glass with distant thunder.' : 'Rainstorm cleared into calm starlit night.' };
    }
  });

  // =========================================================================
  // ROUND 10: TILTED 23.4° ANTIQUE TERRESTRIAL GLOBE (REAL ROTATIONAL INERTIA!)
  // =========================================================================
  const globeGroup = new THREE.Group();
  globeGroup.position.set(-0.75, 0.0, -0.22);
  const gBase = new THREE.Mesh(
    GeometryCraft.sculptedLathe([[0, 0], [0.056, 0], [0.052, 0.012], [0.022, 0.024], [0.012, 0.052], [0.016, 0.062]], 28),
    PhotoMaterials.walnutWoodRich({ repeat: [1, 1] })
  );
  gBase.castShadow = true; globeGroup.add(gBase);
  const meridian = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.0042, 10, 36, Math.PI * 1.18), brassMat);
  meridian.position.y = 0.165; meridian.rotation.z = -Math.PI * 0.56;
  globeGroup.add(meridian);

  // Antique parchment world map texture
  const cG = document.createElement('canvas'); cG.width = 512; cG.height = 256;
  const gx = cG.getContext('2d');
  gx.fillStyle = '#c8b896'; gx.fillRect(0, 0, 512, 256);
  // Stylized warm parchment continents
  gx.fillStyle = '#997a50';
  [[95, 85, 58, 42], [135, 165, 34, 48], [260, 78, 65, 36], [278, 142, 42, 52], [380, 96, 72, 48], [410, 182, 34, 24]].forEach(([x, y, rx, ry]) => {
    gx.beginPath(); gx.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2); gx.fill();
  });
  gx.strokeStyle = 'rgba(60,40,20,0.32)'; gx.lineWidth = 1;
  for (let i = 1; i < 12; i++) { gx.beginPath(); gx.moveTo(i * 42.6, 0); gx.lineTo(i * 42.6, 256); gx.stroke(); }
  for (let j = 1; j < 6; j++) { gx.beginPath(); gx.moveTo(0, j * 42.6); gx.lineTo(512, j * 42.6); gx.stroke(); }
  const gTex = new THREE.CanvasTexture(cG); gTex.colorSpace = THREE.SRGBColorSpace;

  const globeAxis = new THREE.Group();
  globeAxis.position.y = 0.165;
  globeAxis.rotation.z = THREE.MathUtils.degToRad(23.4);
  const globeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.092, 32, 24), new THREE.MeshPhysicalMaterial({ map: gTex, roughness: 0.36, clearcoat: 0.45 }));
  globeSphere.castShadow = true;
  globeAxis.add(globeSphere);
  globeGroup.add(globeAxis);
  scene.add(globeGroup);
  refs.globeGroup = globeGroup;

  harness.registerEntity('antique_globe', {
    object3D: globeGroup, category: 'prop', label: 'Antique 23.4° Terrestrial Globe',
    supportedBy: 'desk', interactable: true,
    physics: { material: 'wood', mass_kg: 0.88, friction: 0.5, restitution: 0.16 }
  });
  vrRig.registerMovable('antique_globe');

  harness.registerAction('s10_globe_spin', {
    label: 'R10 Globe: Spin Brass-Meridian Globe',
    tier: 'node', entities: ['antique_globe'],
    physicsLaw: 'Rotational inertia decays smoothly under brass axle Coulomb + viscous drag (dω/dt = -bω)',
    execute: (s) => {
      s.globe_spin_rpm = Math.min(180, s.globe_spin_rpm + 95);
      audio.playNoiseBurst(globeGroup.position, { freq: 520, Q: 2.0, duration: 0.35, volume: 0.22 });
      return { note: `Spun antique globe (${s.globe_spin_rpm.toFixed(0)} RPM) — watch rotational inertia decay smoothly!` };
    }
  });
  vrRig.registerEntityClickHandler('antique_globe', () => harness.performAction('s10_globe_spin'));

  // =========================================================================
  // CONTINUOUS PHYSICS TICK FOR STUDY ROUNDS 6–10
  // =========================================================================
  let osRefreshAccum = 0;
  onTick((dt, t) => {
    const s = harness.state;

    // R6: Eyeglass temple folding + magnifying glass caustic focus glow under lamp/moonlight
    const foldRad = s.glasses_folded ? 1.48 : 0.0;
    templeLPiv.rotation.y += (foldRad - templeLPiv.rotation.y) * Math.min(1, dt * 10);
    templeRPiv.rotation.y += (-foldRad - templeRPiv.rotation.y) * Math.min(1, dt * 10);
    causticSpot.material.opacity = (s.lamp_lit || s.candle_lit) ? 0.32 : 0.08;

    // R7: Tube radio glowing vacuum dial + procedural nocturnal chord/jazz 3D broadcast!
    const radioActive = s.radio_on && s.grid_power;
    dialGlowMat.emissiveIntensity += ((radioActive ? 1.9 : 0.0) - dialGlowMat.emissiveIntensity) * Math.min(1, dt * 5);
    needleMesh.position.x += ((0.032 + (s.radio_station - 1) * 0.028) - needleMesh.position.x) * Math.min(1, dt * 8);
    if (radioActive) {
      audio.updateLoop('radio_static', {
        volume: s.radio_station === 3 ? 0.16 : 0.018,
        freq: s.radio_station === 3 ? 1950 + Math.sin(t * 9) * 320 : 1200,
        pos: radioGroup.position
      });
      if (s.radio_station !== 3) {
        musicNoteTimer -= dt;
        if (musicNoteTimer <= 0) {
          musicNoteTimer = s.radio_station === 1 ? 1.35 : 0.62;
          const lofi = [261.6, 329.6, 392.0, 493.9, 293.7, 349.2, 440.0, 523.3];
          const jazz = [349.2, 440.0, 523.3, 659.3, 587.3, 493.9, 392.0, 329.6];
          const seq = s.radio_station === 1 ? lofi : jazz;
          const freq = seq[musicStep % seq.length];
          musicStep++;
          audio.playTone(radioGroup.position, {
            freq, duration: s.radio_station === 1 ? 1.25 : 0.55,
            volume: 0.075 * s.radio_volume, type: s.radio_station === 1 ? 'sine' : 'triangle'
          });
        }
      }
    } else {
      audio.updateLoop('radio_static', { volume: 0.0 });
    }

    // R8: Periodically refresh live telemetry on laptop OS
    osRefreshAccum += dt;
    if (osRefreshAccum > 0.7 && s.laptop_open && s.laptop_awake) {
      osRefreshAccum = 0;
      redrawLaptopOS();
    }

    // R9: Rainstorm droplets shader, distant lightning flashes & rain-on-glass spatial acoustics
    const targetRain = s.rainstorm_active ? 1.0 : 0.0;
    s.rain_intensity += (targetRain - s.rain_intensity) * Math.min(1, dt * 1.5);
    rainGlassMat.uniforms.uTime.value = t;
    rainGlassMat.uniforms.uRain.value = s.rain_intensity;
    if (refs.nightSkyMat) {
      refs.nightSkyMat.uniforms.uRain.value = s.rain_intensity;
      refs.nightSkyMat.uniforms.uLightning.value = lightningFlash;
    }
    if (s.rainstorm_active) {
      lightningTimer -= dt;
      if (lightningTimer <= 0) {
        lightningTimer = 7.0 + Math.random() * 8.0;
        lightningFlash = 1.0;
        setTimeout(() => audio.playNoiseBurst([0, 1.2, -1.8], { freq: 95, Q: 0.8, duration: 1.8, volume: 0.38, filterType: 'lowpass' }), 750);
      }
    }
    lightningFlash *= Math.exp(-dt * 7.5);
    lightningLight.intensity = lightningFlash * 4.5;
    // Rain sounds muffled behind closed window, bright & loud when window sash slides open!
    audio.updateLoop('rain_window', {
      volume: s.rain_intensity * (0.14 + s.window_sash_open * 0.22),
      freq: 950 + s.window_sash_open * 1650
    });

    // R10: Terrestrial globe rotational inertia decay
    if (s.globe_spin_rpm > 0.1) {
      const radPerSec = (s.globe_spin_rpm * Math.PI * 2) / 60;
      globeSphere.rotation.y += radPerSec * dt;
      s.globe_spin_rpm *= Math.exp(-dt * 0.42);
      if (s.globe_spin_rpm < 0.2) s.globe_spin_rpm = 0;
    }
  });

  onReset(() => {
    magGroup.position.set(-0.34, 0.008, 0.07);
    specsGroup.position.set(-0.14, 0.014, 0.37);
    radioGroup.position.set(0.67, 0.0, -0.25);
    globeGroup.position.set(-0.75, 0.0, -0.22);
    redrawLaptopOS();
  });
}
