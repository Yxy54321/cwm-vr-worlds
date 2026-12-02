import * as THREE from '../vendor/three/three.module.min.js';
import { SpatialAudioEngine } from './spatial_audio.js?v=2';
import { MuJoCoWasmBridge } from './mujoco_wasm_bridge.js?v=1';

/**
 * CWM-Harness Universal Meta Quest WebXR & 6-DoF Movable Object Physics Rig
 *
 * Drop-in VR upgrade for ANY Three.js CWM-Harness scene:
 *  - Meta Quest Browser `immersive-vr` (local-floor + optional hand-tracking)
 *  - Sleek procedural dual Quest Touch controllers with laser pointers & hover reticles
 *  - 6-DoF Grab, Rotate, Reel (thumbstick), and Ballistic Throw for EVERY movable entity!
 *    * Quest Grip (squeeze) = Grab & Move / Throw any prop in 6-DoF
 *    * Quest Trigger (select) = Activate causal interaction OR click 3D floating VR menu
 *    * Desktop Shift + Drag = Grab & Toss any prop with identical ballistic gravity/bounce!
 *  - Multi-surface collision solver (props land accurately on desks, counters, shelves, floors, basins)
 *  - Smooth Left-Stick VR locomotion + Right-Stick 30° comfort snap-turn
 *  - Interactive 3D Floating Spatial VR Menu Panel (Combos, Actions, Reset, Back to Gallery)
 */
export class UniversalVRRig {
  constructor({
    harness,
    scene,
    camera,
    renderer,
    controls,
    vrStartPos = [0, 0, 1.2],
    vrStartYaw = 0,
    surfaces = [],         // [{ id, y, minX, maxX, minZ, maxZ, restitution, friction }]
    movableIds = null,     // null => auto-enable ALL 'prop' entities!
    excludeIds = [],       // e.g. fixed doors/drawers that stay hinged
    onInteractEntity = null, // (entityId, hitObject) => void
    onGrabStart = null,    // (entityId, obj3D) => void
    onGrabRelease = null,  // (entityId, worldPos, obj3D) => boolean (return true if snapped into target!)
    vrActions = []         // [{ label, actionId, color }] shown on 3D floating VR panel
  }) {
    this.harness = harness;
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.controls = controls;
    this.vrStartPos = vrStartPos;
    this.vrStartYaw = vrStartYaw;
    this.surfaces = surfaces;
    this.excludeIds = new Set(excludeIds);
    this.onInteractEntity = onInteractEntity;
    this.onGrabStart = onGrabStart;
    this.onGrabRelease = onGrabRelease;
    this.vrActions = vrActions;

    // Universal 3D HRTF Spatial Audio Engine (auto-synced to Quest 6-DoF head pose!)
    this.audio = new SpatialAudioEngine({ renderer: this.renderer, camera: this.camera });

    // Enable WebXR on renderer (with foveation for silky 72-90 FPS on Meta Quest!)
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType('local-floor');
    if (typeof this.renderer.xr.setFoveation === 'function') {
      this.renderer.xr.setFoveation(1.0);
    }

    // Camera Rig (holds camera + dual VR controllers/hands)
    this.rig = new THREE.Group();
    this.rig.name = 'CWM_VR_CameraRig';
    this.scene.add(this.rig);
    this.rig.add(this.camera);

    // Movable rigid-body registry & Proximity/Tilt direct-manipulation rules
    this.movables = new Map();
    this.proximityRules = [];
    this.entityInteractHandlers = new Map();
    this._vrMenuPage = 0;
    this._initMovables(movableIds);

    // Dual Quest controllers state
    this.controllers = [];
    this.raycaster = new THREE.Raycaster();
    this.tempMatrix = new THREE.Matrix4();
    this.snapTurnCooldown = 0;

    // 3D Floating Spatial Hover Label & VR Menu Panel
    this.hoverLabel = this._createFloatingTooltip();
    this.scene.add(this.hoverLabel);
    this.vrPanel = this._createSpatialVRMenu();
    this.vrPanel.visible = false; // Shown automatically when entering VR (or toggleable)
    this.scene.add(this.vrPanel);

    this._setupControllers();
    this._setupXRSessionEvents();
    this._mountVRButton();
    this._setupDesktopShiftDrag();
    this._exposeVRAPI();

    // Real-Time MuJoCo 4.1.0 WASM Rigid-Body Physics Engine!
    // Defers compilation until next microtask/WASM load so ALL 15-round props & surfaces are compiled automatically!
    this.mujoco = new MuJoCoWasmBridge({ vrRig: this, harness: this.harness, scene: this.scene, audio: this.audio });
    this.mujoco.init();
  }

  _initMovables(movableIds) {
    this.scene.updateMatrixWorld(true);
    for (const [id, ent] of this.harness.entities.entries()) {
      if (!ent.object3D) continue;
      if (this.excludeIds.has(id)) continue;
      const isAllowed = movableIds ? movableIds.includes(id) : (ent.category === 'prop');
      if (!isAllowed) continue;

      const box = this.harness._computePhysicalBox(ent.object3D);
      const originPos = ent.object3D.position.clone();
      const baseOffsetY = box.isEmpty() ? 0 : (originPos.y - box.min.y);

      this.movables.set(id, {
        id,
        ent,
        object3D: ent.object3D,
        homePos: originPos.clone(),
        homeQuat: ent.object3D.quaternion.clone(),
        homeSupportedBy: ent.supportedBy,
        baseOffsetY, // distance from object origin to its physical bottom!
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        grabbedBy: null,
        grabDistance: 0.5,
        grabLocalOffset: new THREE.Vector3(),
        grabQuatOffset: new THREE.Quaternion(),
        grabTargetPos: originPos.clone(),
        grabTargetQuat: ent.object3D.quaternion.clone(),
        falling: false,
        freeMoved: false, // true once user physically picked it up & moved it!
        mass: ent.physics?.mass_kg ?? 1.0,
        restitution: ent.physics?.restitution ?? 0.22,
        friction: ent.physics?.friction ?? 0.65
      });
    }
  }

  /**
   * Dynamically register a newly created prop entity as 6-DoF VR grabbable & throwable!
   */
  registerMovable(id) {
    const ent = this.harness.entities.get(id);
    if (!ent || !ent.object3D || this.movables.has(id) || this.excludeIds.has(id)) return false;
    this.scene.updateMatrixWorld(true);
    const box = this.harness._computePhysicalBox(ent.object3D);
    const originPos = ent.object3D.position.clone();
    const baseOffsetY = box.isEmpty() ? 0 : (originPos.y - box.min.y);
    this.movables.set(id, {
      id, ent, object3D: ent.object3D,
      homePos: originPos.clone(), homeQuat: ent.object3D.quaternion.clone(),
      homeSupportedBy: ent.supportedBy, baseOffsetY,
      vel: new THREE.Vector3(), angVel: new THREE.Vector3(),
      grabbedBy: null, grabDistance: 0.5,
      grabLocalOffset: new THREE.Vector3(), grabQuatOffset: new THREE.Quaternion(),
      grabTargetPos: originPos.clone(), grabTargetQuat: ent.object3D.quaternion.clone(),
      falling: false, freeMoved: false,
      mass: ent.physics?.mass_kg ?? 1.0,
      restitution: ent.physics?.restitution ?? 0.22,
      friction: ent.physics?.friction ?? 0.65
    });
    if (this.mujoco?.ready) this.mujoco.rebuildFromScene();
    return true;
  }

  /**
   * Register a continuous 6-DoF physical proximity / tilt coupling rule
   * (e.g. hold cup under faucet -> auto-fills; tilt bottle -> pours; rub sponge on plate -> scrubs!)
   */
  registerProximityRule({ id, sourceId, targetId = null, targetPoint = null, radius = 0.22, minTiltDeg = 0, cooldown = 0.45, requireGrabbed = false, onEnter = null, onTick = null, onExit = null }) {
    this.proximityRules.push({
      id, sourceId, targetId, targetPoint, radius, minTiltDeg, cooldown, requireGrabbed,
      onEnter, onTick, onExit, _active: false, _cd: 0
    });
  }

  hapticPulse(ctrlState, intensity = 0.35, durationMs = 35) {
    try {
      const act = ctrlState?.inputSource?.gamepad?.hapticActuators?.[0];
      if (act && typeof act.pulse === 'function') act.pulse(intensity, durationMs);
    } catch (_) {}
  }

  _stepProximityRules(dt) {
    if (!this.proximityRules.length) return;
    const srcPos = new THREE.Vector3();
    const tgtPos = new THREE.Vector3();
    const upVec = new THREE.Vector3();
    for (const r of this.proximityRules) {
      r._cd = Math.max(0, r._cd - dt);
      const srcEnt = this.harness.entities.get(r.sourceId);
      if (!srcEnt?.object3D || !srcEnt.object3D.visible) continue;
      const m = this.movables.get(r.sourceId);
      if (r.requireGrabbed && !m?.grabbedBy) {
        if (r._active) { r._active = false; if (r.onExit) r.onExit(); }
        continue;
      }
      srcEnt.object3D.getWorldPosition(srcPos);
      if (r.targetPoint) {
        tgtPos.set(...r.targetPoint);
      } else if (r.targetId) {
        const tgtEnt = this.harness.entities.get(r.targetId);
        if (!tgtEnt?.object3D) continue;
        tgtEnt.object3D.getWorldPosition(tgtPos);
      } else {
        tgtPos.copy(srcPos);
      }

      const dist = srcPos.distanceTo(tgtPos);
      let tiltOk = true;
      if (r.minTiltDeg > 0) {
        upVec.set(0, 1, 0).applyQuaternion(srcEnt.object3D.getWorldQuaternion(new THREE.Quaternion()));
        const tiltDeg = THREE.MathUtils.radToDeg(Math.acos(Math.max(-1, Math.min(1, upVec.y))));
        tiltOk = tiltDeg >= r.minTiltDeg;
      }
      const inRange = (dist <= r.radius) && tiltOk;
      if (inRange) {
        if (!r._active) {
          r._active = true;
          if (r.onEnter && r._cd <= 0) {
            r.onEnter({ dist, srcPos, tgtPos });
            r._cd = r.cooldown;
            if (m?.grabbedBy && typeof m.grabbedBy === 'object') this.hapticPulse(m.grabbedBy, 0.35, 35);
          }
        }
        if (r.onTick) r.onTick(dt, { dist, srcPos, tgtPos, m });
      } else if (r._active) {
        r._active = false;
        if (r.onExit) r.onExit();
      }
    }
  }

  registerEntityClickHandler(entityId, fn) {
    this.entityInteractHandlers.set(entityId, fn);
  }

  registerSurface(surface) {
    this.surfaces.push(surface);
  }

  isEntityManuallyMoved(id) {
    const m = this.movables.get(id);
    return Boolean(m && (m.grabbedBy || m.falling || m.freeMoved));
  }

  resetAllMovables() {
    for (const m of this.movables.values()) {
      m.grabbedBy = null;
      m.falling = false;
      m.freeMoved = false;
      m.vel.set(0, 0, 0);
      m.angVel.set(0, 0, 0);
      m.object3D.position.copy(m.homePos);
      m.object3D.quaternion.copy(m.homeQuat);
      this.harness.setEntitySupport(m.id, m.homeSupportedBy);
    }
    this.mujoco?.reset();
  }

  // ==========================================================================
  // PROCEDURAL QUEST TOUCH CONTROLLERS + LASER RAYS + RETICLES (ZERO CDN DEPS)
  // ==========================================================================
  _buildControllerVisual(isLeft) {
    const g = new THREE.Group();
    const matteDark = new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.45, metalness: 0.25 });
    const ringMat = new THREE.MeshStandardMaterial({ color: '#2b313d', roughness: 0.35, metalness: 0.4 });
    const accentMat = new THREE.MeshBasicMaterial({ color: isLeft ? '#38bdf8' : '#a78bfa' });

    // Ergonomic Quest Touch grip handle + tracking faceplate
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.014, 0.105, 16), matteDark);
    grip.rotation.x = Math.PI * 0.35;
    grip.position.set(0, -0.025, 0.032);
    g.add(grip);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.022, 20), ringMat);
    face.rotation.x = -Math.PI * 0.12;
    face.position.set(0, 0.008, -0.005);
    g.add(face);
    // Glowing status ring
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0022, 8, 24), accentMat);
    glowRing.rotation.x = Math.PI * 0.38;
    glowRing.position.set(0, 0.015, -0.006);
    g.add(glowRing);

    // Laser pointer ray (extends 4m forward along -Z)
    const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -4.0)]);
    const rayMat = new THREE.LineBasicMaterial({ color: isLeft ? '#38bdf8' : '#c084fc', transparent: true, opacity: 0.85 });
    const ray = new THREE.Line(rayGeo, rayMat);
    ray.name = 'vr_ray';
    ray.userData.nonPhysical = true;
    g.add(ray);

    // Reticle hit dot
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    dot.visible = false;
    dot.userData.nonPhysical = true;
    g.add(dot);

    return { group: g, ray, dot };
  }

  _setupControllers() {
    for (let i = 0; i < 2; i++) {
      const ctrl = this.renderer.xr.getController(i);
      const vis = this._buildControllerVisual(i === 0);
      ctrl.add(vis.group);
      this.rig.add(ctrl);

      const state = {
        index: i,
        controller: ctrl,
        ray: vis.ray,
        dot: vis.dot,
        inputSource: null,
        grabbed: null,
        prevPos: new THREE.Vector3(),
        prevQuat: new THREE.Quaternion(),
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        hoveredEntity: null,
        hoveredButton: null
      };

      ctrl.addEventListener('connected', (e) => { state.inputSource = e.data; });
      ctrl.addEventListener('disconnected', () => { state.inputSource = null; });

      // GRIP (Squeeze) -> 6-DoF Grab & Throw ANY movable prop!
      ctrl.addEventListener('squeezestart', () => this._tryGrab(state));
      ctrl.addEventListener('squeezeend', () => this._releaseGrab(state));

      // TRIGGER (Select) -> Click 3D VR Menu OR Interact with Entity (or grab if hand-tracking/fallback)
      ctrl.addEventListener('selectstart', () => this._onTriggerPress(state));
      ctrl.addEventListener('selectend', () => {
        if (state.grabbed && state.grabbedViaTrigger) {
          state.grabbedViaTrigger = false;
          this._releaseGrab(state);
        }
      });

      this.controllers.push(state);
    }
  }

  _raycastFromController(ctrlState) {
    // CRITICAL for Three.js WebXR: always bind active camera before raycasting & only test physical Meshes!
    this.raycaster.camera = this.renderer.xr.isPresenting ? this.renderer.xr.getCamera() : this.camera;
    this.tempMatrix.identity().extractRotation(ctrlState.controller.matrixWorld);
    this.raycaster.ray.origin.setFromMatrixPosition(ctrlState.controller.matrixWorld);
    this.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(this.tempMatrix);

    // 1. Check 3D Floating VR Menu first
    if (this.vrPanel.visible) {
      const panelHits = this.raycaster.intersectObjects(this.vrPanel.userData.hitTargets || [], false);
      if (panelHits.length > 0) {
        return { kind: 'vr_button', hit: panelHits[0], button: panelHits[0].object.userData.vrButton };
      }
    }

    // 2. Collect ONLY visible physical Mesh descendants (skipping THREE.Sprite/Line/nonPhysical!)
    const meshes = [];
    for (const ent of this.harness.entities.values()) {
      if (!ent.object3D || !ent.object3D.visible || ent.category === 'surface') continue;
      ent.object3D.traverse((child) => {
        if (child.isMesh && child.visible && !child.userData?.nonPhysical) {
          meshes.push(child);
        }
      });
    }
    const hits = this.raycaster.intersectObjects(meshes, false);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.entityId) o = o.parent;
      if (o?.userData?.entityId) {
        return { kind: 'entity', hit: h, entityId: o.userData.entityId };
      }
    }
    return null;
  }

  _findNearHandMovable(ctrlWorldPos, radius = 0.22) {
    let best = null, bestDist = radius;
    const tmp = new THREE.Vector3();
    for (const m of this.movables.values()) {
      if (m.grabbedBy) continue;
      const box = this.harness._computePhysicalBox(m.object3D);
      if (box.isEmpty()) continue;
      box.clampPoint(ctrlWorldPos, tmp);
      const d = tmp.distanceTo(ctrlWorldPos);
      if (d < bestDist) { bestDist = d; best = m; }
    }
    return best;
  }

  _tryGrab(ctrlState, viaTrigger = false) {
    if (ctrlState.grabbed) return false;
    const ctrlPos = new THREE.Vector3().setFromMatrixPosition(ctrlState.controller.matrixWorld);
    const ctrlQuat = new THREE.Quaternion().setFromRotationMatrix(ctrlState.controller.matrixWorld);

    // Priority 1: Direct natural near-hand reach grab!
    let targetM = this._findNearHandMovable(ctrlPos, 0.24);
    let dist = 0.20;
    if (targetM) {
      dist = Math.max(0.06, ctrlPos.distanceTo(targetM.object3D.position));
    } else {
      // Priority 2: Distance laser tractor grab!
      const res = this._raycastFromController(ctrlState);
      if (res && res.kind === 'entity' && this.movables.has(res.entityId)) {
        targetM = this.movables.get(res.entityId);
        dist = Math.min(2.6, Math.max(0.18, res.hit.distance));
      }
    }
    if (!targetM || targetM.grabbedBy) return false;

    targetM.grabbedBy = ctrlState;
    targetM.falling = false;
    targetM.freeMoved = true;
    targetM.vel.set(0, 0, 0);
    targetM.angVel.set(0, 0, 0);
    targetM.grabDistance = dist;

    // Preserve exact relative grab offset & orientation so objects don't snap awkwardly!
    const invCtrlQ = ctrlQuat.clone().invert();
    const relWorld = targetM.object3D.position.clone().sub(ctrlPos);
    targetM.grabLocalOffset.copy(relWorld).applyQuaternion(invCtrlQ);
    targetM.grabQuatOffset.copy(invCtrlQ).multiply(targetM.object3D.quaternion);
    targetM.grabTargetPos.copy(targetM.object3D.position);
    targetM.grabTargetQuat.copy(targetM.object3D.quaternion);

    this.harness.setEntitySupport(targetM.id, null);
    ctrlState.grabbed = targetM;
    ctrlState.grabbedViaTrigger = viaTrigger;
    this.audio.unlock();
    this.audio.playClick(targetM.object3D.position, { pitch: 520, volume: 0.16 });
    if (this.onGrabStart) this.onGrabStart(targetM.id, targetM.object3D);
    return true;
  }

  _releaseGrab(ctrlState) {
    const m = ctrlState.grabbed;
    if (!m) return;
    ctrlState.grabbed = null;
    m.grabbedBy = null;

    // Check optional spatial drop-zone hook (e.g., dropping garment into open washer drum or basket!)
    if (this.onGrabRelease) {
      const snapped = this.onGrabRelease(m.id, m.object3D.position.clone(), m.object3D);
      if (snapped) {
        m.falling = false;
        m.freeMoved = false;
        return;
      }
    }

    // Launch with real Quest controller throw velocity + angular spin!
    m.vel.copy(ctrlState.vel).clampLength(0, 9.0);
    m.angVel.copy(ctrlState.angVel).clampLength(0, 10.0);
    m.falling = true;
    if (this.mujoco?.ready) {
      this.mujoco.launchBody(m.id, m.vel, m.angVel);
    }
  }

  _onTriggerPress(ctrlState) {
    this.audio.unlock();
    const res = this._raycastFromController(ctrlState);
    if (!res) return;

    if (res.kind === 'vr_button') {
      this.audio.playClick(res.hit.point, { pitch: 1120, volume: 0.22 });
      this.hapticPulse(ctrlState, 0.3, 25);
      const btn = res.button;
      if (btn.type === 'action') {
        this.harness.performAction(btn.actionId);
      } else if (btn.type === 'prev_page') {
        this._vrMenuPage = Math.max(0, this._vrMenuPage - 1);
        this.rebuildVRMenu();
        return;
      } else if (btn.type === 'next_page') {
        this._vrMenuPage += 1;
        this.rebuildVRMenu();
        return;
      } else if (btn.type === 'reset') {
        this.resetAllMovables();
        window.__WORLD_API__.reset();
      } else if (btn.type === 'gallery') {
        window.location.href = '../index.html';
      } else if (btn.type === 'exit_vr') {
        this.renderer.xr.getSession()?.end();
      }
      this._refreshVRPanelText();
      return;
    }

    if (res.kind === 'entity') {
      // For Quest Hand Tracking (no grip button!), pinch grabs movable props if close, else triggers interaction
      const isHand = ctrlState.inputSource?.hand != null;
      if (isHand && this.movables.has(res.entityId) && res.hit.distance < 0.35) {
        this._tryGrab(ctrlState, true);
        return;
      }
      const customHandler = this.entityInteractHandlers.get(res.entityId);
      if (customHandler) {
        customHandler(res.hit.object);
      } else if (this.onInteractEntity) {
        this.onInteractEntity(res.entityId, res.hit.object);
      }
      this._refreshVRPanelText();
    }
  }

  // ==========================================================================
  // MULTI-SURFACE BALLISTIC GRAVITY, BOUNCE & FRICTION SOLVER
  // ==========================================================================
  _findSupportSurfaceAt(x, z, currentBottomY) {
    let bestY = -0.001; // fallback floor
    let bestSurf = { id: null, y: 0.0, restitution: 0.22, friction: 0.72 };
    let found = false;

    for (const s of this.surfaces) {
      if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
        // Choose highest surface that is at or below the object (with small tolerance)
        if (s.y <= currentBottomY + 0.08 && (!found || s.y > bestY)) {
          bestY = s.y;
          bestSurf = s;
          found = true;
        }
      }
    }
    return bestSurf;
  }

  _stepMovablePhysics(dt) {
    for (const m of this.movables.values()) {
      if (m.grabbedBy) continue;
      if (!m.falling) continue;

      m.vel.y -= 9.81 * dt;
      m.object3D.position.addScaledVector(m.vel, dt);

      // Rotational tumble while airborne
      const angSpeed = m.angVel.length();
      if (angSpeed > 0.01) {
        const axis = m.angVel.clone().divideScalar(angSpeed);
        const dq = new THREE.Quaternion().setFromAxisAngle(axis, angSpeed * dt);
        m.object3D.quaternion.premultiply(dq);
      }

      const bottomY = m.object3D.position.y - m.baseOffsetY;
      const surf = this._findSupportSurfaceAt(m.object3D.position.x, m.object3D.position.z, bottomY + Math.max(0, -m.vel.y * dt + 0.04));
      if (bottomY <= surf.y) {
        const impactSpd = Math.abs(m.vel.y);
        m.object3D.position.y = surf.y + m.baseOffsetY;
        const e = Math.min(m.restitution, surf.restitution ?? 0.24);
        const mu = Math.max(0.45, Math.min(0.92, (m.friction + (surf.friction ?? 0.6)) * 0.5));

        if (impactSpd > 0.28) {
          this.audio.playImpact(m.object3D.position, impactSpd, m.ent?.physics?.material || 'generic');
          m.vel.y *= -e;
        } else {
          if (impactSpd > 0.08) this.audio.playImpact(m.object3D.position, impactSpd * 0.6, m.ent?.physics?.material || 'generic');
          m.vel.y = 0;
        }
        // Horizontal Coulomb friction damping
        const drag = Math.exp(-mu * 9.0 * dt);
        m.vel.x *= drag;
        m.vel.z *= drag;
        m.angVel.multiplyScalar(Math.exp(-8.5 * dt));

        // Gently upright tilted bottles/props on rest so they don't settle awkwardly on corners
        const euler = new THREE.Euler().setFromQuaternion(m.object3D.quaternion, 'YXZ');
        if (Math.abs(euler.x) < 0.45 && Math.abs(euler.z) < 0.45) {
          euler.x *= Math.exp(-9 * dt);
          euler.z *= Math.exp(-9 * dt);
          m.object3D.quaternion.setFromEuler(euler);
        }

        if (Math.abs(m.vel.y) < 0.04 && Math.hypot(m.vel.x, m.vel.z) < 0.035 && m.angVel.length() < 0.12) {
          m.vel.set(0, 0, 0);
          m.angVel.set(0, 0, 0);
          m.falling = false;
          if (surf.id) this.harness.setEntitySupport(m.id, surf.id);
        }
      }
    }
  }

  // ==========================================================================
  // 3D SPATIAL FLOATING VR MENU & HOVER TOOLTIP (VISIBLE INSIDE META QUEST!)
  // ==========================================================================
  _createFloatingTooltip() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(0.44, 0.082, 1);
    sp.visible = false;
    sp.userData = { canvas: c, ctx, tex, nonPhysical: true, lastText: '' };
    return sp;
  }

  _updateTooltip(text, worldPos) {
    const u = this.hoverLabel.userData;
    if (u.lastText !== text) {
      u.lastText = text;
      const ctx = u.ctx;
      ctx.clearRect(0, 0, 512, 96);
      ctx.fillStyle = 'rgba(10, 14, 22, 0.88)';
      ctx.beginPath(); ctx.roundRect(8, 8, 496, 80, 18); ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(text, 256, 44);
      ctx.fillStyle = '#94a3b8'; ctx.font = '18px sans-serif';
      ctx.fillText('Grip: Grab & Throw 6-DoF  ·  Trigger: Interact', 256, 74);
      u.tex.needsUpdate = true;
    }
    this.hoverLabel.position.copy(worldPos).add(new THREE.Vector3(0, 0.14, 0));
    this.hoverLabel.visible = true;
  }

  rebuildVRMenu() {
    if (!this.vrPanel) return;
    const wasVis = this.vrPanel.visible;
    const pos = this.vrPanel.position.clone();
    const quat = this.vrPanel.quaternion.clone();
    this.scene.remove(this.vrPanel);
    this.vrPanel = this._createSpatialVRMenu();
    this.vrPanel.position.copy(pos);
    this.vrPanel.quaternion.copy(quat);
    this.vrPanel.visible = wasVis;
    this.scene.add(this.vrPanel);
  }

  _createSpatialVRMenu() {
    const g = new THREE.Group();
    g.userData.nonPhysical = true;
    g.userData.hitTargets = [];

    // Header status canvas
    const hCanvas = document.createElement('canvas'); hCanvas.width = 512; hCanvas.height = 128;
    const hCtx = hCanvas.getContext('2d');
    const hTex = new THREE.CanvasTexture(hCanvas); hTex.colorSpace = THREE.SRGBColorSpace;
    g.userData.header = { canvas: hCanvas, ctx: hCtx, tex: hTex };

    const panelW = 0.66, panelH = 0.76;
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(panelW, panelH),
      new THREE.MeshBasicMaterial({ color: '#0c1018', transparent: true, opacity: 0.90, side: THREE.DoubleSide })
    );
    bg.userData.nonPhysical = true;
    g.add(bg);

    const headerMesh = new THREE.Mesh(new THREE.PlaneGeometry(panelW - 0.04, 0.14), new THREE.MeshBasicMaterial({ map: hTex, transparent: true }));
    headerMesh.position.set(0, panelH / 2 - 0.085, 0.004);
    headerMesh.userData.nonPhysical = true;
    g.add(headerMesh);

    // Collect ALL actions (combos first, then edges, then nodes) with clean pagination!
    const allActions = [];
    const seen = new Set();
    for (const a of this.vrActions) {
      if (a.actionId && !seen.has(a.actionId)) { seen.add(a.actionId); allActions.push(a); }
    }
    for (const tier of ['combo', 'edge', 'node']) {
      for (const a of this.harness.actions.values()) {
        if (a.tier === tier && !seen.has(a.id)) {
          seen.add(a.id);
          allActions.push({
            label: a.label.slice(0, 32),
            actionId: a.id,
            color: tier === 'combo' ? '#4c1d95' : (tier === 'edge' ? '#115e59' : '#1e3a5f')
          });
        }
      }
    }

    const perPage = 6;
    const totalPages = Math.max(1, Math.ceil(allActions.length / perPage));
    this._vrMenuPage = Math.max(0, Math.min(this._vrMenuPage, totalPages - 1));
    const slice = allActions.slice(this._vrMenuPage * perPage, (this._vrMenuPage + 1) * perPage);

    const makeBtnMesh = (btn, w, h, x, y) => {
      const bc = document.createElement('canvas'); bc.width = Math.round(w * 760); bc.height = 64;
      const bctx = bc.getContext('2d');
      bctx.fillStyle = btn.color; bctx.beginPath(); bctx.roundRect(4, 4, bc.width - 8, 56, 12); bctx.fill();
      bctx.strokeStyle = 'rgba(255,255,255,0.28)'; bctx.lineWidth = 2; bctx.stroke();
      bctx.fillStyle = '#f8fafc'; bctx.font = 'bold 20px sans-serif'; bctx.textAlign = 'center';
      bctx.fillText(btn.label, bc.width / 2, 39);
      const btex = new THREE.CanvasTexture(bc); btex.colorSpace = THREE.SRGBColorSpace;
      const bMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: btex }));
      bMesh.position.set(x, y, 0.008);
      bMesh.userData.vrButton = btn;
      bMesh.userData.nonPhysical = true;
      g.add(bMesh);
      g.userData.hitTargets.push(bMesh);
    };

    const startY = panelH / 2 - 0.19;
    const rowH = 0.058;
    slice.forEach((a, idx) => {
      makeBtnMesh({ type: 'action', label: a.label, actionId: a.actionId, color: a.color || '#1e3a5f' }, panelW - 0.06, rowH - 0.008, 0, startY - idx * rowH);
    });

    // Pagination bar (Page X / Y)
    const navY = startY - perPage * rowH - 0.015;
    makeBtnMesh({ type: 'prev_page', label: `< Prev (${this._vrMenuPage + 1}/${totalPages})`, color: '#334155' }, (panelW - 0.08) * 0.48, 0.048, -(panelW - 0.06) * 0.26, navY);
    makeBtnMesh({ type: 'next_page', label: `Next > (${allActions.length} acts)`, color: '#334155' }, (panelW - 0.08) * 0.48, 0.048, (panelW - 0.06) * 0.26, navY);

    // Utility footer (Reset + All VR Worlds)
    const footY = navY - 0.058;
    makeBtnMesh({ type: 'reset', label: 'Reset World', color: '#475569' }, (panelW - 0.08) * 0.48, 0.048, -(panelW - 0.06) * 0.26, footY);
    makeBtnMesh({ type: 'gallery', label: 'All VR Worlds', color: '#1d4ed8' }, (panelW - 0.08) * 0.48, 0.048, (panelW - 0.06) * 0.26, footY);

    this._refreshVRPanelText(g);
    return g;
  }

  _refreshVRPanelText(panel = this.vrPanel) {
    const h = panel?.userData?.header;
    if (!h) return;
    const ctx = h.ctx;
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 26px sans-serif'; ctx.fillText(this.harness.title.slice(0, 32), 14, 34);
    ctx.fillStyle = '#7dd3fc'; ctx.font = '18px sans-serif';
    ctx.fillText('Grip: Grab & Throw Any Object · L-Stick: Move · R-Stick: Turn', 14, 66);
    const lastHist = this.harness.history[this.harness.history.length - 1];
    ctx.fillStyle = lastHist && !lastHist.ok ? '#fca5a5' : '#86efac';
    ctx.font = '17px monospace';
    ctx.fillText((lastHist ? (lastHist.ok ? lastHist.note : lastHist.reason) : 'VR Ready · Point & Pull Trigger').slice(0, 46), 14, 102);
    h.tex.needsUpdate = true;
  }

  // ==========================================================================
  // XR SESSION LIFECYCLE + PROMINENT "ENTER VR" BUTTON
  // ==========================================================================
  _setupXRSessionEvents() {
    let savedCamPos = null, savedCamQuat = null, savedTarget = null;
    this.renderer.xr.addEventListener('sessionstart', () => {
      savedCamPos = this.camera.position.clone();
      savedCamQuat = this.camera.quaternion.clone();
      savedTarget = this.controls?.target?.clone() || null;
      if (this.controls) this.controls.enabled = false;
      this.harness.setHudVisible(false);

      this.rig.position.set(...this.vrStartPos);
      this.rig.rotation.set(0, this.vrStartYaw, 0);
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);

      // Position floating 3D VR control panel comfortably to the user's right!
      const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.vrStartYaw);
      const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.vrStartYaw);
      this.vrPanel.position.set(...this.vrStartPos)
        .addScaledVector(forward, 1.05)
        .addScaledVector(right, 0.72)
        .add(new THREE.Vector3(0, 1.25, 0));
      this.vrPanel.lookAt(this.vrStartPos[0], this.vrStartPos[1] + 1.25, this.vrStartPos[2]);
      this.vrPanel.visible = true;
      this._refreshVRPanelText();
    });

    this.renderer.xr.addEventListener('sessionend', () => {
      this.vrPanel.visible = false;
      this.hoverLabel.visible = false;
      this.rig.position.set(0, 0, 0);
      this.rig.rotation.set(0, 0, 0);
      if (savedCamPos) this.camera.position.copy(savedCamPos);
      if (savedCamQuat) this.camera.quaternion.copy(savedCamQuat);
      if (this.controls) {
        if (savedTarget) this.controls.target.copy(savedTarget);
        this.controls.enabled = true;
        this.controls.update();
      }
      this.harness.setHudVisible(true);
    });
  }

  _mountVRButton() {
    const btn = document.createElement('button');
    btn.id = 'cwm-vr-btn';
    Object.assign(btn.style, {
      position: 'fixed', bottom: '46px', left: '50%', transform: 'translateX(-50%)',
      padding: '10px 22px', borderRadius: '999px', border: '1px solid rgba(125,211,252,0.55)',
      background: 'linear-gradient(135deg, rgba(14,116,144,0.92), rgba(79,70,229,0.92))',
      color: '#ffffff', font: '600 13px -apple-system, BlinkMacSystemFont, sans-serif',
      letterSpacing: '0.4px', cursor: 'pointer', zIndex: '10000',
      boxShadow: '0 8px 24px rgba(0,0,0,0.42)', backdropFilter: 'blur(8px)'
    });
    btn.textContent = 'Checking WebXR (Meta Quest)...';
    document.body.appendChild(btn);

    let currentSession = null;
    const onSessionEnded = () => {
      currentSession = null;
      btn.textContent = 'ENTER VR (Meta Quest)';
    };

    if ('xr' in navigator) {
      navigator.xr.isSessionSupported('immersive-vr').then((supported) => {
        if (supported) {
          btn.textContent = 'ENTER VR (Meta Quest)';
          btn.onclick = async () => {
            this.audio.unlock();
            if (!currentSession) {
              try {
                btn.textContent = 'Starting VR...';
                const session = await navigator.xr.requestSession('immersive-vr', {
                  optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']
                });
                session.addEventListener('end', onSessionEnded);
                try {
                  this.renderer.xr.setReferenceSpaceType('local-floor');
                  await this.renderer.xr.setSession(session);
                } catch (refErr) {
                  // Fallback cleanly if Quest Guardian is disabled (seated/local only)
                  this.renderer.xr.setReferenceSpaceType('local');
                  await this.renderer.xr.setSession(session);
                }
                currentSession = session;
                btn.textContent = 'EXIT VR';
              } catch (err) {
                console.error('[CWM VR Error]', err);
                btn.textContent = 'VR Error: ' + (err?.message || 'denied');
              }
            } else {
              currentSession.end();
            }
          };
        } else {
          btn.textContent = 'VR Ready · Open on Meta Quest (Desktop: Shift+Drag any object)';
          btn.style.background = 'rgba(20, 26, 38, 0.85)';
          btn.onclick = () => {
            alert('WebXR VR is enabled on this page! Open this HTTPS URL in Meta Quest Browser and tap "ENTER VR".\n\nOn Desktop: Hold SHIFT + Drag any object to pick up & toss it in 3D!');
          };
        }
      });
    } else {
      btn.textContent = 'VR Ready · Open over HTTPS on Meta Quest (Shift+Drag here)';
      btn.style.background = 'rgba(20, 26, 38, 0.85)';
      btn.onclick = () => {
        alert('Open this HTTPS link in Meta Quest Browser to enter VR!\nOn Desktop: Hold SHIFT + Drag any prop to grab & toss it.');
      };
    }
  }

  // ==========================================================================
  // DESKTOP SHIFT + DRAG 3D GRAB & TOSS (MIRRORS VR GRAB PHYSICS!)
  // ==========================================================================
  _setupDesktopShiftDrag() {
    const dom = this.renderer.domElement;
    const ptr = new THREE.Vector2();
    const dragPlane = new THREE.Plane();
    const hitPt = new THREE.Vector3();
    const prevPt = new THREE.Vector3();
    const dragVel = new THREE.Vector3();
    let activeM = null;
    let lastTs = 0;

    dom.addEventListener('pointerdown', (e) => {
      if (!e.shiftKey || this.renderer.xr.isPresenting) return;
      ptr.x = (e.clientX / window.innerWidth) * 2 - 1;
      ptr.y = -(e.clientY / window.innerHeight) * 2 + 1;
      this.raycaster.setFromCamera(ptr, this.camera);
      const roots = [...this.movables.values()].map(m => m.object3D);
      const hits = this.raycaster.intersectObjects(roots, true);
      if (!hits.length) return;
      let o = hits[0].object;
      while (o && !o.userData.entityId) o = o.parent;
      const m = this.movables.get(o?.userData?.entityId);
      if (!m) return;

      activeM = m;
      m.grabbedBy = 'desktop';
      m.falling = false;
      m.freeMoved = true;
      m.grabTargetPos.copy(m.object3D.position);
      m.grabTargetQuat.copy(m.object3D.quaternion);
      this.harness.setEntitySupport(m.id, null);
      if (this.controls) this.controls.enabled = false;

      const camDir = new THREE.Vector3();
      this.camera.getWorldDirection(camDir);
      dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), m.object3D.position);
      prevPt.copy(m.object3D.position);
      dragVel.set(0, 0, 0);
      lastTs = performance.now();
      if (this.onGrabStart) this.onGrabStart(m.id, m.object3D);
    });

    window.addEventListener('pointermove', (e) => {
      if (!activeM) return;
      ptr.x = (e.clientX / window.innerWidth) * 2 - 1;
      ptr.y = -(e.clientY / window.innerHeight) * 2 + 1;
      this.raycaster.setFromCamera(ptr, this.camera);
      if (this.raycaster.ray.intersectPlane(dragPlane, hitPt)) {
        const now = performance.now();
        const dt = Math.max(0.008, (now - lastTs) / 1000);
        dragVel.copy(hitPt).sub(prevPt).divideScalar(dt);
        prevPt.copy(hitPt);
        lastTs = now;
        activeM.grabTargetPos.copy(hitPt);
        if (!this.mujoco?.ready) activeM.object3D.position.copy(hitPt);
      }
    });

    window.addEventListener('pointerup', () => {
      if (!activeM) return;
      const m = activeM;
      activeM = null;
      m.grabbedBy = null;
      if (this.controls) this.controls.enabled = true;
      if (this.onGrabRelease && this.onGrabRelease(m.id, m.object3D.position.clone(), m.object3D)) {
        m.falling = false; m.freeMoved = false; return;
      }
      m.vel.copy(dragVel).clampLength(0, 5.5);
      m.angVel.set((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2);
      m.falling = true;
      if (this.mujoco?.ready) {
        this.mujoco.launchBody(m.id, m.vel, m.angVel);
      }
    });
  }

  // ==========================================================================
  // PER-FRAME UPDATE (CALL INSIDE renderer.setAnimationLoop)
  // ==========================================================================
  update(dt) {
    // 1. Update VR controllers, locomotion, grabbed 6-DoF transforms, and hover reticles
    // Wrapped in try/catch so a controller/raycast hiccup NEVER blocks XR stereo frame submission!
    if (this.renderer.xr.isPresenting) {
      try {
        let anyHover = false;
        this.snapTurnCooldown = Math.max(0, this.snapTurnCooldown - dt);
        const activeCam = this.renderer.xr.getCamera();

        for (const st of this.controllers) {
          const curPos = new THREE.Vector3().setFromMatrixPosition(st.controller.matrixWorld);
          const curQuat = new THREE.Quaternion().setFromRotationMatrix(st.controller.matrixWorld);
          if (dt > 0.001) {
            st.vel.lerp(curPos.clone().sub(st.prevPos).divideScalar(dt), 0.45);
            const dq = curQuat.clone().multiply(st.prevQuat.clone().invert());
            const angle = 2 * Math.acos(Math.min(1, Math.max(-1, dq.w)));
            const s = Math.sqrt(Math.max(0, 1 - dq.w * dq.w));
            if (s > 0.001) st.angVel.set(dq.x / s, dq.y / s, dq.z / s).multiplyScalar(angle / dt);
          }
          st.prevPos.copy(curPos);
          st.prevQuat.copy(curQuat);

          // Thumbstick locomotion (Left = smooth walk in Quest head gaze, Right = 30° snap turn & height)
          const gp = st.inputSource?.gamepad;
          if (gp && gp.axes && gp.axes.length >= 4) {
            const ax = gp.axes[2] || 0, ay = gp.axes[3] || 0;
            const hand = st.inputSource.handedness;

            if (st.grabbed && Math.abs(ay) > 0.25) {
              st.grabbed.grabLocalOffset.z = Math.min(-0.10, Math.max(-2.4, st.grabbed.grabLocalOffset.z + ay * dt * 1.4));
            } else if (hand === 'left' && (Math.abs(ax) > 0.16 || Math.abs(ay) > 0.16)) {
              const headDir = new THREE.Vector3();
              activeCam.getWorldDirection(headDir);
              headDir.y = 0;
              if (headDir.lengthSq() > 1e-5) headDir.normalize();
              const headRight = new THREE.Vector3().crossVectors(headDir, new THREE.Vector3(0, 1, 0)).normalize();
              this.rig.position.addScaledVector(headDir, -ay * 1.8 * dt);
              this.rig.position.addScaledVector(headRight, ax * 1.5 * dt);
            } else if (hand === 'right') {
              if (Math.abs(ax) > 0.65 && this.snapTurnCooldown <= 0) {
                this.rig.rotation.y -= Math.sign(ax) * (Math.PI / 6);
                this.snapTurnCooldown = 0.30;
              }
              if (Math.abs(ay) > 0.45) {
                this.rig.position.y -= ay * 0.65 * dt;
              }
            }
          }

          // Update 6-DoF grabbed object target pose (MuJoCo spring-damper tracks this with real collisions!)
          if (st.grabbed) {
            const m = st.grabbed;
            const worldOff = m.grabLocalOffset.clone().applyQuaternion(curQuat);
            m.grabTargetPos.copy(curPos).add(worldOff);
            m.grabTargetQuat.copy(curQuat).multiply(m.grabQuatOffset);
            if (!this.mujoco?.ready) {
              m.object3D.position.copy(m.grabTargetPos);
              m.object3D.quaternion.copy(m.grabTargetQuat);
            }
            st.dot.visible = false;
            continue;
          }

          // Raycast hover reticle & floating 3D tooltip
          const hitRes = this._raycastFromController(st);
          if (hitRes) {
            const d = Math.min(4.0, hitRes.hit.distance);
            st.dot.position.set(0, 0, -d);
            st.dot.visible = true;
            if (hitRes.kind === 'entity') {
              const ent = this.harness.entities.get(hitRes.entityId);
              this._updateTooltip(ent?.label || hitRes.entityId, hitRes.hit.point);
              anyHover = true;
            }
          } else {
            st.dot.visible = false;
          }
        }
        if (!anyHover) this.hoverLabel.visible = false;
      } catch (err) {
        console.error('[UniversalVRRig XR update error]', err);
      }
    }

    // 2. Step REAL-TIME MuJoCo 4.1.0 WASM multi-body physics (fallback to JS solver only during 0.2s WASM load!)
    if (this.mujoco?.ready) {
      this.mujoco.step(dt);
    } else {
      this._stepMovablePhysics(dt);
    }

    // 2.5. Step continuous 6-DoF VR/Desktop physical proximity & tilt couplings!
    this._stepProximityRules(dt);

    // 3. Synchronize HRTF 3D Spatial Audio Listener with live Quest 6-DoF head pose!
    this.audio.updateListener();
  }

  _exposeVRAPI() {
    window.__VR_RIG__ = {
      listMovables: () => [...this.movables.keys()],
      tossEntity: (id, vel = [0.25, 0.85, 0.15]) => {
        const m = this.movables.get(id);
        if (!m) return { ok: false, reason: `Not movable: ${id}` };
        m.freeMoved = true;
        m.falling = true;
        this.harness.setEntitySupport(id, null);
        m.vel.set(...vel);
        m.angVel.set(2.0, 1.5, -1.8);
        if (this.mujoco?.ready) this.mujoco.launchBody(id, m.vel, m.angVel);
        return { ok: true, entity: id, velocity: vel };
      },
      resetMovables: () => { this.resetAllMovables(); return { ok: true }; }
    };
  }
}
