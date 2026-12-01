import * as THREE from '../vendor/three/three.module.min.js';

/**
 * CWM-Harness v2 SDK
 * Enforces:
 *  - Loop 1: Photorealistic PBR Procedural Textures, Bump/Roughness pairs, Contact AO decals
 *  - Loop 2: 3-Tier Interaction Graph (Node >=3 per entity, Pairwise Edges, Multi-Object Combos)
 *  - Sub-Loop 2P: Continuous Pre -> During -> Post Physics Grounding & Multi-Timestamp Trajectory Audit
 */
export class WorldHarnessSDK {
  constructor({ title, description, scene, camera, renderer, controls, initialState = {} }) {
    this.title = title;
    this.description = description;
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.controls = controls;
    this.initialState = structuredClone(initialState);
    this.state = structuredClone(initialState);

    this.entities = new Map();
    this.actions = new Map();
    this.edges = [];
    this.cameraPresets = new Map();
    this.listeners = [];
    this.history = [];
    this.telemetry = [];
    this.frameTimes = [];
    this._lastFrameTs = performance.now();
    this._hudEl = null;
    this._hudVisible = true;
    this._activeTab = 'actions';
    this._onReset = null;
    this._simTime = 0;
    this._lastTelemetrySample = -1;
    this._probeCanvas = document.createElement('canvas');
    this._probeCanvas.width = 32;
    this._probeCanvas.height = 32;
    this._probeCtx = this._probeCanvas.getContext('2d', { willReadFrequently: true });

    this._exposeGlobalAPI();
  }

  /**
   * Captures a fast 32x32 RGB signature of the live WebGL frame to verify visual-state sync!
   */
  _captureVisualSignature() {
    this.renderer.render(this.scene, this.camera);
    this._probeCtx.drawImage(this.renderer.domElement, 0, 0, 32, 32);
    return new Uint8ClampedArray(this._probeCtx.getImageData(0, 0, 32, 32).data);
  }

  _computeVisualDelta(sigA, sigB) {
    if (!sigA || !sigB || sigA.length !== sigB.length) return 0;
    let sum = 0;
    const pixels = sigA.length / 4;
    for (let i = 0; i < sigA.length; i += 4) {
      sum += (Math.abs(sigA[i] - sigB[i]) + Math.abs(sigA[i + 1] - sigB[i + 1]) + Math.abs(sigA[i + 2] - sigB[i + 2])) / (3 * 255);
    }
    return Number((sum / pixels).toFixed(5));
  }

  /**
   * Sub-Loop 2P Automated Full Pre -> During -> Post Trajectory & Visual-Sync Suite
   * Iterates over negative preconditions AND registered Node/Edge/Combo actions,
   * checking mid-motion geometry invariants, continuous state evolution, and visual pixel delta!
   */
  async runAutomatedTrajectorySuite({ settleMs = 420 } = {}) {
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const wasHudVisible = this._hudVisible;
    this.setHudVisible(false);
    this.setCameraPreset('pov');
    await sleep(160);

    const blockedReports = [];
    const actionReports = [];
    let midMotionFailures = 0;
    let visualSyncWarnings = 0;

    // 1. Negative Precondition Verification: try all currently blocked actions first!
    for (const act of this.actions.values()) {
      const check = act.precondition(this.state, {});
      if (!check.ok) {
        const beforeState = JSON.stringify(this.state);
        const sigBefore = this._captureVisualSignature();
        const res = this.performAction(act.id);
        await sleep(100);
        const afterState = JSON.stringify(this.state);
        const vDelta = this._computeVisualDelta(sigBefore, this._captureVisualSignature());
        blockedReports.push({
          actionId: act.id,
          rejectedCleanly: res.ok === false && beforeState === afterState,
          reason: res.reason,
          visualDelta: vDelta
        });
      }
    }

    // 2. Full Action Sweep (Combos + Edges + Node actions) with Pre -> During -> Post sampling!
    const ordered = [
      ...[...this.actions.values()].filter(a => a.tier === 'node'),
      ...[...this.actions.values()].filter(a => a.tier === 'edge'),
      ...[...this.actions.values()].filter(a => a.tier === 'combo')
    ];

    for (const act of ordered) {
      const check = act.precondition(this.state, {});
      if (!check.ok) continue;

      const preState = structuredClone(this.state);
      const preSig = this._captureVisualSignature();
      const preAudit = this.auditPhysicsAndGeometry().physicsGrounding;

      const execRes = this.performAction(act.id);
      if (!execRes.ok) continue;

      // Sample DURING active continuous dynamics
      await sleep(Math.round(settleMs * 0.45));
      const midState = structuredClone(this.state);
      const midAudit = this.auditPhysicsAndGeometry().physicsGrounding;

      // Sample POST relaxation / evolution
      await sleep(Math.round(settleMs * 0.55));
      const postState = structuredClone(this.state);
      const postSig = this._captureVisualSignature();
      const postAudit = this.auditPhysicsAndGeometry().physicsGrounding;

      const vDelta = this._computeVisualDelta(preSig, postSig);
      const continuousMidToPostDiff = Object.keys(this._computeDiff(midState, postState)).length > 0;
      const invariantsOk = preAudit.passed && midAudit.passed && postAudit.passed;
      if (!invariantsOk) midMotionFailures++;
      if (vDelta < 0.0005 && Object.keys(execRes.diff || {}).length > 0) visualSyncWarnings++;

      actionReports.push({
        actionId: act.id,
        tier: act.tier,
        invariantsPreDuringPostOk: invariantsOk,
        continuousEvolutionObserved: continuousMidToPostDiff,
        visualDelta: vDelta,
        stateKeysChanged: Object.keys(this._computeDiff(preState, postState))
      });
    }

    this.setHudVisible(wasHudVisible);
    const allBlockedClean = blockedReports.every(b => b.rejectedCleanly);
    const maxVisualDelta = actionReports.reduce((m, r) => Math.max(m, r.visualDelta), 0);
    const continuousCount = actionReports.filter(r => r.continuousEvolutionObserved).length;

    const suiteReport = {
      suitePassed: allBlockedClean && midMotionFailures === 0 && actionReports.length > 0 && maxVisualDelta > 0.005,
      actionsExecuted: actionReports.length,
      negativePreconditionsVerified: blockedReports.length,
      allNegativePreconditionsClean: allBlockedClean,
      midMotionInvariantFailures: midMotionFailures,
      continuousDynamicsActionsObserved: continuousCount,
      maxVisualDelta,
      visualSyncWarnings,
      negativePreconditionDetails: blockedReports,
      actionTrajectorySummary: actionReports
    };

    if (this._hudEl) {
      const box = this._hudEl.querySelector('#cwm-audit');
      if (box) box.textContent = JSON.stringify(suiteReport, null, 2);
    }
    return suiteReport;
  }

  registerEntity(id, {
    object3D,
    category = 'prop',
    physics = {},
    supportedBy = null,
    supportTolerance = 0.028,
    allowOverlapWith = [],
    interactable = false,
    label = id
  }) {
    this.entities.set(id, {
      id,
      label,
      object3D,
      category,
      physics: {
        mass_kg: physics.mass_kg ?? 1.0,
        friction: physics.friction ?? 0.5,
        restitution: physics.restitution ?? 0.2,
        roughness: physics.roughness ?? 0.5,
        metalness: physics.metalness ?? 0.0,
        material: physics.material ?? 'generic',
        ...physics
      },
      supportedBy,
      supportTolerance,
      allowOverlapWith,
      interactable
    });
    if (object3D) {
      object3D.userData.entityId = id;
    }
  }

  setEntitySupport(id, supportedBy) {
    const ent = this.entities.get(id);
    if (ent) ent.supportedBy = supportedBy;
  }

  /**
   * Register a pairwise edge in the Object Interaction Graph (Step 2.2)
   */
  registerEdge(entityA, entityB, { label, mechanism, physicsLaw }) {
    this.edges.push({ entityA, entityB, label, mechanism, physicsLaw });
  }

  /**
   * Register a procedural interaction tagged with its tier:
   *  - tier: 'node' (Step 2.1) | 'edge' (Step 2.2) | 'combo' (Step 2.3)
   *  - entities: list of participating entity IDs
   *  - physicsLaw: explicit continuous governing law (Pre -> During -> Post)
   */
  registerAction(id, {
    label,
    tier = 'node',
    entities = [],
    physicsLaw = '',
    precondition = () => ({ ok: true }),
    execute
  }) {
    this.actions.set(id, { id, label, tier, entities, physicsLaw, precondition, execute });
  }

  registerCameraPreset(name, { position, target, fov }) {
    this.cameraPresets.set(name, { position, target, fov });
  }

  addInitialState(patch) {
    Object.assign(this.initialState, structuredClone(patch));
    Object.assign(this.state, structuredClone(patch));
    this._renderHudState();
  }

  refreshHUD() {
    if (!this._hudEl) return;
    const camWrap = this._hudEl.querySelector('#cwm-cams');
    if (camWrap) {
      camWrap.innerHTML = '';
      for (const name of this.cameraPresets.keys()) {
        const b = document.createElement('button');
        b.className = 'act-btn';
        b.textContent = name;
        b.onclick = () => this.setCameraPreset(name);
        camWrap.appendChild(b);
      }
    }
    this._renderHudState();
  }

  setResetHandler(fn) {
    this._onReset = fn;
  }

  onStateChange(fn) {
    this.listeners.push(fn);
  }

  setState(patch) {
    const before = structuredClone(this.state);
    Object.assign(this.state, patch);
    const diff = this._computeDiff(before, this.state);
    if (Object.keys(diff).length > 0) {
      for (const fn of this.listeners) fn(this.state, diff);
      this._renderHudState();
    }
    return diff;
  }

  performAction(actionId, params = {}) {
    const action = this.actions.get(actionId);
    if (!action) return { ok: false, reason: `Unknown action: ${actionId}` };

    const check = action.precondition(this.state, params);
    if (!check || !check.ok) {
      const res = {
        ok: false,
        actionId,
        tier: action.tier,
        reason: check?.reason || 'Precondition not satisfied',
        state: structuredClone(this.state)
      };
      this.history.push({ simTime: Number(this._simTime.toFixed(2)), ...res });
      this._renderHudState(`[BLOCKED] ${res.reason}`, true);
      return res;
    }

    const before = structuredClone(this.state);
    const execResult = action.execute(this.state, params, this) || {};
    const after = structuredClone(this.state);
    const diff = this._computeDiff(before, after);
    for (const fn of this.listeners) fn(this.state, diff);
    const res = {
      ok: true,
      actionId,
      tier: action.tier,
      entities: action.entities,
      physicsLaw: action.physicsLaw,
      diff,
      note: execResult.note || `Executed: ${action.label}`,
      state: after
    };
    this.history.push({ simTime: Number(this._simTime.toFixed(2)), ...res });
    this._renderHudState(res.note, false);
    return res;
  }

  setCameraPreset(name) {
    const preset = this.cameraPresets.get(name);
    if (!preset) return { ok: false, reason: `Unknown camera preset: ${name}` };
    this.camera.position.set(...preset.position);
    if (preset.fov) {
      this.camera.fov = preset.fov;
      this.camera.updateProjectionMatrix();
    }
    if (this.controls) {
      this.controls.target.set(...preset.target);
      this.controls.update();
    } else {
      this.camera.lookAt(...preset.target);
    }
    return { ok: true, preset: name };
  }

  /**
   * Call once per animation frame with dt. Records FPS and continuous physics telemetry.
   */
  tickFrame(dt = 0.016, telemetrySnapshot = null) {
    const now = performance.now();
    const realDt = now - this._lastFrameTs;
    this._lastFrameTs = now;
    if (realDt > 0 && realDt < 1000) {
      this.frameTimes.push(realDt);
      if (this.frameTimes.length > 60) this.frameTimes.shift();
    }
    this._simTime += dt;

    // Sample continuous physics telemetry every 0.15s for Pre->During->Post auditing
    if (this._simTime - this._lastTelemetrySample >= 0.15) {
      this._lastTelemetrySample = this._simTime;
      const entry = {
        t: Number(this._simTime.toFixed(2)),
        ...(telemetrySnapshot || this.state)
      };
      this.telemetry.push(entry);
      if (this.telemetry.length > 120) this.telemetry.shift();
      this._updateLiveStateTextOnly();
    }
  }

  _computePhysicalBox(root) {
    const box = new THREE.Box3();
    const tmp = new THREE.Box3();
    root.traverse(child => {
      if (!child.visible || child.userData?.nonPhysical) return;
      if (child.isMesh && child.geometry) {
        if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
        tmp.copy(child.geometry.boundingBox).applyMatrix4(child.matrixWorld);
        box.union(tmp);
      }
    });
    return box;
  }

  /**
   * Step 2.1 + 2.2 + 2.3 Automated 3-Tier Interaction Graph Coverage Auditor
   */
  auditInteractionGraph() {
    const interactableIds = [...this.entities.values()].filter(e => e.interactable).map(e => e.id);
    const nodeCounts = {};
    for (const id of interactableIds) nodeCounts[id] = 0;

    let nodeActions = 0, edgeActions = 0, comboActions = 0;
    for (const act of this.actions.values()) {
      if (act.tier === 'node') nodeActions++;
      else if (act.tier === 'edge') edgeActions++;
      else if (act.tier === 'combo') comboActions++;

      for (const eid of act.entities) {
        if (eid in nodeCounts) nodeCounts[eid]++;
      }
    }

    const underCoveredNodes = Object.entries(nodeCounts)
      .filter(([, count]) => count < 3)
      .map(([id, count]) => ({ entity: id, count, required: 3 }));

    return {
      passed: underCoveredNodes.length === 0 && this.edges.length >= 4 && comboActions >= 2,
      interactableEntityCount: interactableIds.length,
      perEntityInteractionCounts: nodeCounts,
      underCoveredNodes,
      tierSummary: {
        step_2_1_node_actions: nodeActions,
        step_2_2_pairwise_edges: this.edges.length,
        step_2_2_edge_actions: edgeActions,
        step_2_3_multi_object_combos: comboActions,
        total_actions: this.actions.size
      },
      edges: this.edges.map(e => `${e.entityA} <-> ${e.entityB}: ${e.label}`)
    };
  }

  /**
   * Sub-Loop 2P: Continuous Physics & Geometric Invariant Auditor
   */
  auditPhysicsAndGeometry() {
    this.scene.updateMatrixWorld(true);
    const boxes = new Map();
    const nanErrors = [];
    const supportViolations = [];
    const interpenetrations = [];

    for (const [id, ent] of this.entities.entries()) {
      if (!ent.object3D || !ent.object3D.visible) continue;
      const pos = new THREE.Vector3();
      ent.object3D.getWorldPosition(pos);
      if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) {
        nanErrors.push({ entity: id, position: [pos.x, pos.y, pos.z] });
        continue;
      }
      const box = this._computePhysicalBox(ent.object3D);
      if (!box.isEmpty()) boxes.set(id, box);
    }

    for (const [id, ent] of this.entities.entries()) {
      if (!ent.supportedBy) continue;
      const childBox = boxes.get(id);
      const supBox = boxes.get(ent.supportedBy);
      if (!childBox || !supBox) continue;
      const gap = childBox.min.y - supBox.max.y;
      if (Math.abs(gap) > ent.supportTolerance) {
        supportViolations.push({
          entity: id,
          supportedBy: ent.supportedBy,
          gap_m: Number(gap.toFixed(4)),
          issue: gap > 0 ? 'FLOATING' : 'SINKING'
        });
      }
    }

    const propIds = [...this.entities.values()]
      .filter(e => e.category === 'prop' && boxes.has(e.id))
      .map(e => e.id);

    for (let i = 0; i < propIds.length; i++) {
      for (let j = i + 1; j < propIds.length; j++) {
        const aId = propIds[i], bId = propIds[j];
        const aEnt = this.entities.get(aId), bEnt = this.entities.get(bId);
        if (aEnt.allowOverlapWith.includes(bId) || bEnt.allowOverlapWith.includes(aId)) continue;
        if (aEnt.supportedBy === bId || bEnt.supportedBy === aId) continue;

        const aBox = boxes.get(aId), bBox = boxes.get(bId);
        if (aBox.intersectsBox(bBox)) {
          const inter = aBox.clone().intersect(bBox);
          const sz = new THREE.Vector3();
          inter.getSize(sz);
          const vol = sz.x * sz.y * sz.z;
          if (vol > 2e-5 && Math.min(sz.x, sz.y, sz.z) > 0.008) {
            interpenetrations.push({
              a: aId, b: bId,
              overlap_m: [Number(sz.x.toFixed(4)), Number(sz.y.toFixed(4)), Number(sz.z.toFixed(4))],
              volume_m3: Number(vol.toFixed(6))
            });
          }
        }
      }
    }

    // Continuous telemetry check (verifies smooth Pre -> During -> Post evolution)
    const continuousTraceSummary = {
      samplesRecorded: this.telemetry.length,
      simTime_s: Number(this._simTime.toFixed(2)),
      recentWindow: this.telemetry.slice(-4)
    };

    let activeLights = 0, shadowCasters = 0;
    this.scene.traverse(obj => {
      if (obj.isLight && obj.intensity > 0.001 && obj.visible) {
        activeLights++;
        if (obj.castShadow) shadowCasters++;
      }
    });

    const avgDt = this.frameTimes.length
      ? this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length
      : 16.67;

    const physicsPassed = nanErrors.length === 0 && supportViolations.length === 0 && interpenetrations.length === 0;
    const graphAudit = this.auditInteractionGraph();

    return {
      overallPassed: physicsPassed && graphAudit.passed,
      physicsGrounding: {
        passed: physicsPassed,
        entityCount: this.entities.size,
        nanErrors,
        supportViolations,
        interpenetrations,
        continuousTraceSummary
      },
      interactionGraph: graphAudit,
      lighting: {
        activeLights,
        shadowCasters,
        shadowMapEnabled: this.renderer.shadowMap.enabled,
        hasEnvironmentIBL: Boolean(this.scene.environment)
      },
      performance: {
        fps: Math.round(1000 / Math.max(avgDt, 1)),
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles
      }
    };
  }

  mountHUD({ hints = '' } = {}) {
    const style = document.createElement('style');
    style.textContent = `
      .cwm-hud { position: fixed; top: 12px; right: 12px; width: 326px; max-height: calc(100vh - 24px);
        overflow-y: auto; background: rgba(12, 15, 21, 0.84); backdrop-filter: blur(14px);
        color: #e8ecf2; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 11.5px; border: 1px solid rgba(255,255,255,0.13); border-radius: 13px; padding: 12px 14px;
        z-index: 9999; box-shadow: 0 14px 36px rgba(0,0,0,0.48); transition: opacity 0.18s; }
      .cwm-hud.hidden { opacity: 0; pointer-events: none; }
      .cwm-hud h3 { margin: 0 0 3px; font-size: 13px; font-weight: 650; color: #fff; }
      .cwm-hud .desc { margin: 0 0 8px; color: #96a2b6; font-size: 10.5px; line-height: 1.4; }
      .cwm-hud .tabs { display: flex; gap: 5px; margin-bottom: 8px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 6px; }
      .cwm-hud .tab-btn { flex: 1; background: rgba(255,255,255,0.06); border: 1px solid transparent; color: #a7b3c7;
        border-radius: 6px; padding: 4px 6px; font-size: 10.5px; cursor: pointer; font-weight: 600; }
      .cwm-hud .tab-btn.active { background: rgba(96, 165, 250, 0.22); border-color: rgba(96, 165, 250, 0.5); color: #fff; }
      .cwm-hud .sec-title { font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.75px; color: #7e8ca6;
        margin: 8px 0 5px; font-weight: 700; display: flex; justify-content: space-between; }
      .cwm-hud .btn-grid { display: flex; flex-wrap: wrap; gap: 5px; }
      .cwm-hud button.act-btn { background: rgba(255,255,255,0.08); color: #eef2f7; border: 1px solid rgba(255,255,255,0.13);
        border-radius: 6px; padding: 4px 8px; font-size: 10.5px; cursor: pointer; transition: all 0.13s; text-align: left; }
      .cwm-hud button.act-btn:hover { background: rgba(96, 165, 250, 0.26); border-color: rgba(96, 165, 250, 0.55); }
      .cwm-hud button.act-btn.combo { background: rgba(167, 139, 250, 0.16); border-color: rgba(167, 139, 250, 0.36); color: #e9ddff; }
      .cwm-hud button.act-btn.edge { background: rgba(45, 212, 191, 0.14); border-color: rgba(45, 212, 191, 0.34); color: #ccfbf1; }
      .cwm-hud button.act-btn.blocked { opacity: 0.44; }
      .cwm-hud .state-box { background: rgba(0,0,0,0.4); border-radius: 7px; padding: 7px 9px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; line-height: 1.42;
        color: #c5d2e6; white-space: pre-wrap; max-height: 220px; overflow-y: auto; }
      .cwm-hud .status-msg { margin-top: 7px; padding: 6px 8px; border-radius: 6px; font-size: 10.5px;
        background: rgba(56, 189, 248, 0.14); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.28); }
      .cwm-hud .status-msg.err { background: rgba(248, 113, 113, 0.16); color: #fca5a5; border-color: rgba(248, 113, 113, 0.34); }
      .cwm-hud .hints { margin-top: 7px; color: #8c98ad; font-size: 10px; line-height: 1.38; }
    `;
    document.head.appendChild(style);

    const hud = document.createElement('div');
    hud.className = 'cwm-hud';
    hud.innerHTML = `
      <h3>${this.title}</h3>
      <div class="desc">${this.description}</div>
      <div class="tabs">
        <button class="tab-btn active" data-tab="actions">Interactions</button>
        <button class="tab-btn" data-tab="views">Cameras</button>
        <button class="tab-btn" data-tab="audit">Physics & Graph</button>
      </div>
      <div id="cwm-pane-actions">
        <input id="cwm-act-search" type="text" placeholder="Search interactions (e.g. kettle, sponge, radio, dryer)..." style="width:100%;box-sizing:border-box;margin-bottom:7px;padding:5px 8px;border-radius:7px;border:1px solid rgba(255,255,255,0.16);background:rgba(0,0,0,0.38);color:#eef2f7;font-size:10.5px;outline:none;" />
        <div class="sec-title"><span>Step 2.3 · Multi-Object Combos</span><span id="cwm-cnt-combo"></span></div>
        <div class="btn-grid" id="cwm-acts-combo"></div>
        <div class="sec-title"><span>Step 2.2 · Pairwise Edge Couplings</span><span id="cwm-cnt-edge"></span></div>
        <div class="btn-grid" id="cwm-acts-edge"></div>
        <div class="sec-title"><span>Step 2.1 · Node Affordances (>=3/obj)</span><span id="cwm-cnt-node"></span></div>
        <div class="btn-grid" id="cwm-acts-node"></div>
        <div class="sec-title"><span>Continuous Physical State</span><button class="act-btn" id="cwm-reset-btn" style="padding:1px 6px;font-size:9.5px">Reset</button></div>
        <div class="state-box" id="cwm-state"></div>
      </div>
      <div id="cwm-pane-views" style="display:none">
        <div class="sec-title">Loop 1 · Multi-View & Hero Closeups</div>
        <div class="btn-grid" id="cwm-cams"></div>
      </div>
      <div id="cwm-pane-audit" style="display:none">
        <div class="btn-grid">
          <button class="act-btn" id="cwm-audit-btn">Run Snapshot Audit (2P + Graph)</button>
          <button class="act-btn combo" id="cwm-suite-btn">Run Full Pre→During→Post Suite</button>
        </div>
        <div class="sec-title">Audit Report JSON</div>
        <div class="state-box" id="cwm-audit">Click button above to run full audit...</div>
      </div>
      <div class="status-msg" id="cwm-msg" style="display:none"></div>
      ${hints ? `<div class="hints">${hints}</div>` : ''}
    `;
    document.body.appendChild(hud);
    this._hudEl = hud;

    // Tab switching
    hud.querySelectorAll('.tab-btn').forEach(btn => {
      btn.onclick = () => {
        this._activeTab = btn.dataset.tab;
        hud.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
        hud.querySelector('#cwm-pane-actions').style.display = this._activeTab === 'actions' ? 'block' : 'none';
        hud.querySelector('#cwm-pane-views').style.display = this._activeTab === 'views' ? 'block' : 'none';
        hud.querySelector('#cwm-pane-audit').style.display = this._activeTab === 'audit' ? 'block' : 'none';
      };
    });

    // Camera preset buttons
    const camWrap = hud.querySelector('#cwm-cams');
    for (const name of this.cameraPresets.keys()) {
      const b = document.createElement('button');
      b.className = 'act-btn';
      b.textContent = name;
      b.onclick = () => this.setCameraPreset(name);
      camWrap.appendChild(b);
    }

    const searchEl = hud.querySelector('#cwm-act-search');
    if (searchEl) {
      searchEl.oninput = () => {
        this._actFilter = searchEl.value.trim().toLowerCase();
        this._renderHudState();
      };
    }

    hud.querySelector('#cwm-reset-btn').onclick = () => window.__WORLD_API__.reset();

    hud.querySelector('#cwm-audit-btn').onclick = () => {
      const report = this.auditPhysicsAndGeometry();
      hud.querySelector('#cwm-audit').textContent = JSON.stringify(report, null, 2);
    };
    hud.querySelector('#cwm-suite-btn').onclick = async () => {
      const box = hud.querySelector('#cwm-audit');
      box.textContent = 'Running automated Pre -> During -> Post trajectory & pixel-diff suite across all actions...';
      await this.runAutomatedTrajectorySuite();
    };

    this._renderHudState();

    window.addEventListener('keydown', e => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.key === 'h' || e.key === 'H') this.setHudVisible(!this._hudVisible);
    });
  }

  setHudVisible(visible) {
    this._hudVisible = !!visible;
    if (this._hudEl) this._hudEl.classList.toggle('hidden', !this._hudVisible);
    const tip = document.getElementById('crosshair-tip');
    if (tip) tip.style.opacity = this._hudVisible ? '1' : '0';
    return { ok: true, hudVisible: this._hudVisible };
  }

  _updateLiveStateTextOnly() {
    if (!this._hudEl || !this._hudVisible) return;
    const stateBox = this._hudEl.querySelector('#cwm-state');
    if (!stateBox) return;
    stateBox.textContent = Object.entries(this.state)
      .map(([k, v]) => `${k}: ${typeof v === 'number' ? Number(v.toFixed(3)) : JSON.stringify(v)}`)
      .join('\n');
  }

  _renderHudState(msg = null, isErr = false) {
    if (!this._hudEl) return;
    const wraps = {
      combo: this._hudEl.querySelector('#cwm-acts-combo'),
      edge: this._hudEl.querySelector('#cwm-acts-edge'),
      node: this._hudEl.querySelector('#cwm-acts-node')
    };
    const counts = { combo: 0, edge: 0, node: 0 };
    const filter = this._actFilter || '';
    Object.values(wraps).forEach(w => { if (w) w.innerHTML = ''; });

    for (const act of this.actions.values()) {
      const hay = `${act.label} ${act.id} ${(act.entities || []).join(' ')}`.toLowerCase();
      if (filter && !hay.includes(filter)) continue;
      const check = act.precondition(this.state, {});
      const b = document.createElement('button');
      b.className = `act-btn ${act.tier}`;
      b.textContent = act.label;
      b.title = act.physicsLaw ? `${act.physicsLaw}${!check.ok ? ' | Blocked: ' + check.reason : ''}` : (check.reason || '');
      if (!check.ok) b.classList.add('blocked');
      b.onclick = () => this.performAction(act.id);
      const t = wraps[act.tier] ? act.tier : 'node';
      wraps[t].appendChild(b);
      counts[t]++;
    }
    const cCombo = this._hudEl.querySelector('#cwm-cnt-combo');
    const cEdge = this._hudEl.querySelector('#cwm-cnt-edge');
    const cNode = this._hudEl.querySelector('#cwm-cnt-node');
    if (cCombo) cCombo.textContent = `${counts.combo}`;
    if (cEdge) cEdge.textContent = `${counts.edge}`;
    if (cNode) cNode.textContent = `${counts.node}`;

    this._updateLiveStateTextOnly();

    if (msg) {
      const msgEl = this._hudEl.querySelector('#cwm-msg');
      msgEl.style.display = 'block';
      msgEl.className = 'status-msg' + (isErr ? ' err' : '');
      msgEl.textContent = msg;
    }
  }

  _computeDiff(a, b) {
    const diff = {};
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) diff[k] = { from: a[k], to: b[k] };
    }
    return diff;
  }

  _exposeGlobalAPI() {
    window.__WORLD_API__ = {
      getManifest: () => ({
        title: this.title,
        entities: [...this.entities.values()].map(e => ({
          id: e.id, label: e.label, category: e.category,
          supportedBy: e.supportedBy, interactable: e.interactable, physics: e.physics
        })),
        edges: this.edges,
        actions: [...this.actions.values()].map(a => ({
          id: a.id, label: a.label, tier: a.tier, entities: a.entities, physicsLaw: a.physicsLaw
        })),
        cameraPresets: [...this.cameraPresets.keys()]
      }),
      getState: () => structuredClone(this.state),
      getTelemetry: () => structuredClone(this.telemetry),
      performAction: (id, params) => this.performAction(id, params),
      setCameraPreset: (name) => this.setCameraPreset(name),
      setHudVisible: (v) => this.setHudVisible(v),
      auditInteractionGraph: () => this.auditInteractionGraph(),
      auditPhysicsAndGeometry: () => this.auditPhysicsAndGeometry(),
      runAutomatedTrajectorySuite: (opts) => this.runAutomatedTrajectorySuite(opts),
      getHistory: () => structuredClone(this.history),
      reset: () => {
        this.state = structuredClone(this.initialState);
        this.telemetry = [];
        this._simTime = 0;
        if (this._onReset) this._onReset();
        for (const fn of this.listeners) fn(this.state, {});
        this._renderHudState('World reset to initial equilibrium.', false);
        return { ok: true, state: structuredClone(this.state) };
      }
    };
  }
}

/**
 * Loop 1 Photorealistic Procedural Texture & AO Kit
 * Generates coupled Albedo + Bump + Roughness maps & grounded contact shadow decals
 */
export const ProceduralTextures = {
  /**
   * Soft grounded radial Ambient Occlusion contact shadow decal (marked nonPhysical!)
   */
  makeContactShadow({ radiusX = 0.12, radiusZ = 0.12, opacity = 0.42 } = {}) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, `rgba(0,0,0,${opacity})`);
    g.addColorStop(0.55, `rgba(0,0,0,${opacity * 0.42})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.userData.nonPhysical = true;
    return mesh;
  },

  /**
   * Coupled Brushed Stainless Steel (Albedo + Fine Anisotropic Bump + Micro-Scratch Roughness)
   */
  brushedSteelSet({ base = '#adb4bc', dark = '#6d7580', waterSpots = false, size = 512 } = {}) {
    const cAlb = document.createElement('canvas');
    const cRough = document.createElement('canvas');
    cAlb.width = cAlb.height = cRough.width = cRough.height = size;
    const aCtx = cAlb.getContext('2d');
    const rCtx = cRough.getContext('2d');

    aCtx.fillStyle = base;
    aCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#484848'; // ~0.28 base roughness
    rCtx.fillRect(0, 0, size, size);

    // Anisotropic directional brush streaks
    for (let i = 0; i < 3200; i++) {
      const y = Math.random() * size;
      const w = 80 + Math.random() * size;
      const x = Math.random() * size - 40;
      const bright = i % 2 === 0;
      aCtx.fillStyle = bright ? '#d8dee5' : dark;
      aCtx.globalAlpha = 0.04 + Math.random() * 0.09;
      aCtx.fillRect(x, y, w, 0.6 + Math.random() * 1.1);

      rCtx.fillStyle = bright ? '#353535' : '#686868';
      rCtx.globalAlpha = 0.08 + Math.random() * 0.14;
      rCtx.fillRect(x, y, w, 0.8 + Math.random() * 1.2);
    }

    // Subtle real-world sink usage micro-scratches & water condensation spots
    if (waterSpots) {
      aCtx.globalAlpha = 0.06;
      for (let i = 0; i < 65; i++) {
        aCtx.strokeStyle = i % 2 ? '#e6ebf0' : '#555c63';
        aCtx.lineWidth = 0.7;
        aCtx.beginPath();
        const sx = Math.random() * size, sy = Math.random() * size;
        aCtx.moveTo(sx, sy);
        aCtx.quadraticCurveTo(sx + (Math.random() - 0.5) * 60, sy + (Math.random() - 0.5) * 60, sx + (Math.random() - 0.5) * 90, sy + (Math.random() - 0.5) * 90);
        aCtx.stroke();
      }
      // Subtle glossy water beads in roughness map (dark = very smooth glossy!)
      for (let i = 0; i < 120; i++) {
        const wx = Math.random() * size, wy = Math.random() * size, wr = 1.5 + Math.random() * 4.5;
        rCtx.fillStyle = '#101010';
        rCtx.globalAlpha = 0.55;
        rCtx.beginPath(); rCtx.arc(wx, wy, wr, 0, Math.PI * 2); rCtx.fill();
        aCtx.fillStyle = '#eef4fa';
        aCtx.globalAlpha = 0.10;
        aCtx.beginPath(); aCtx.arc(wx - wr * 0.25, wy - wr * 0.25, wr * 0.55, 0, Math.PI * 2); aCtx.fill();
      }
    }

    const map = new THREE.CanvasTexture(cAlb);
    const roughnessMap = new THREE.CanvasTexture(cRough);
    map.wrapS = map.wrapT = roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    return { map, roughnessMap, bumpMap: roughnessMap };
  },

  /**
   * Coupled Varnished Walnut Wood (Rich Grain + Pores + Specular Varnish Roughness)
   */
  woodSet({ base = '#542911', grain = '#240f04', highlight = '#7e441d', size = 512 } = {}) {
    const cAlb = document.createElement('canvas');
    const cRough = document.createElement('canvas');
    cAlb.width = cAlb.height = cRough.width = cRough.height = size;
    const aCtx = cAlb.getContext('2d');
    const rCtx = cRough.getContext('2d');

    aCtx.fillStyle = base; aCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#565656'; rCtx.fillRect(0, 0, size, size);

    // Organic plank cathedral grain waves
    for (let y = 0; y < size; y++) {
      const band = Math.sin(y * 0.045 + Math.sin(y * 0.011) * 4.2);
      aCtx.fillStyle = band > 0 ? highlight : grain;
      aCtx.globalAlpha = 0.09 + 0.11 * Math.abs(band);
      aCtx.fillRect(0, y, size, 1.6);

      rCtx.fillStyle = band > 0 ? '#424242' : '#707070';
      rCtx.globalAlpha = 0.12;
      rCtx.fillRect(0, y, size, 1.5);
    }
    // Fine dark wood pores
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * size, y = Math.random() * size, w = 8 + Math.random() * 44;
      aCtx.fillStyle = grain; aCtx.globalAlpha = 0.18; aCtx.fillRect(x, y, w, 1.0);
      rCtx.fillStyle = '#999999'; rCtx.globalAlpha = 0.25; rCtx.fillRect(x, y, w, 1.0);
    }

    const map = new THREE.CanvasTexture(cAlb);
    const roughnessMap = new THREE.CanvasTexture(cRough);
    map.wrapS = map.wrapT = roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    return { map, roughnessMap, bumpMap: roughnessMap };
  },

  /**
   * Engineered Speckled Quartz Countertop (Albedo + Subtle Mineral Flecks + Gloss Variation)
   */
  speckledStoneSet({ base = '#ecebe5', size = 512 } = {}) {
    const cAlb = document.createElement('canvas');
    const cRough = document.createElement('canvas');
    cAlb.width = cAlb.height = cRough.width = cRough.height = size;
    const aCtx = cAlb.getContext('2d');
    const rCtx = cRough.getContext('2d');

    aCtx.fillStyle = base; aCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#404040'; rCtx.fillRect(0, 0, size, size);

    const specks = ['#d4d1c7', '#b5b1a5', '#faf9f5', '#928e84', '#c5c1b6'];
    for (let i = 0; i < 5200; i++) {
      const x = Math.random() * size, y = Math.random() * size;
      const r = 0.4 + Math.random() * 1.9;
      aCtx.fillStyle = specks[i % specks.length];
      aCtx.globalAlpha = 0.25 + Math.random() * 0.5;
      aCtx.beginPath(); aCtx.arc(x, y, r, 0, Math.PI * 2); aCtx.fill();

      rCtx.fillStyle = i % 3 === 0 ? '#222222' : '#585858';
      rCtx.globalAlpha = 0.25;
      rCtx.beginPath(); rCtx.arc(x, y, r, 0, Math.PI * 2); rCtx.fill();
    }

    const map = new THREE.CanvasTexture(cAlb);
    const roughnessMap = new THREE.CanvasTexture(cRough);
    map.wrapS = map.wrapT = roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    return { map, roughnessMap, bumpMap: roughnessMap };
  },

  /**
   * Wet Stratified Limestone Rock (Cracks + Mineral Strata + Glossy Damp Veins)
   */
  wetRockSet({ base = '#5d5244', dark = '#241d16', light = '#8c7e6a', size = 512 } = {}) {
    const cAlb = document.createElement('canvas');
    const cRough = document.createElement('canvas');
    cAlb.width = cAlb.height = cRough.width = cRough.height = size;
    const aCtx = cAlb.getContext('2d');
    const rCtx = cRough.getContext('2d');

    aCtx.fillStyle = base; aCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#9c9c9c'; rCtx.fillRect(0, 0, size, size);

    // Layered limestone strata & fracture patches
    for (let i = 0; i < 2800; i++) {
      const x = Math.random() * size, y = Math.random() * size;
      const w = 10 + Math.random() * 48, h = 3 + Math.random() * 14;
      aCtx.fillStyle = i % 3 === 0 ? dark : (i % 3 === 1 ? light : '#473e33');
      aCtx.globalAlpha = 0.14 + Math.random() * 0.24;
      aCtx.fillRect(x, y, w, h);

      // Wet seepage bands = lower roughness (glossy rock!)
      rCtx.fillStyle = i % 5 === 0 ? '#2e2e2e' : '#b2b2b2';
      rCtx.globalAlpha = 0.22;
      rCtx.fillRect(x, y, w, h);
    }
    // Sharp dark mineral cracks
    aCtx.strokeStyle = '#18120c';
    for (let i = 0; i < 45; i++) {
      aCtx.globalAlpha = 0.38;
      aCtx.lineWidth = 0.8 + Math.random() * 1.6;
      aCtx.beginPath();
      let cx = Math.random() * size, cy = Math.random() * size;
      aCtx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (Math.random() - 0.5) * 45;
        cy += (Math.random() - 0.3) * 35;
        aCtx.lineTo(cx, cy);
      }
      aCtx.stroke();
    }

    const map = new THREE.CanvasTexture(cAlb);
    const roughnessMap = new THREE.CanvasTexture(cRough);
    map.wrapS = map.wrapT = roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    return { map, roughnessMap, bumpMap: roughnessMap };
  },

  radialGlow(innerCol, midCol, outerCol = 'rgba(0,0,0,0)') {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 3, 128, 128, 126);
    g.addColorStop(0, innerCol);
    g.addColorStop(0.35, midCol);
    g.addColorStop(1, outerCol);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
};
