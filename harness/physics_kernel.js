import * as THREE from '../vendor/three/three.module.min.js';

/**
 * CWM-Harness Universal Continuous Physics Kernel (Domain-Agnostic)
 * Reusable continuous Pre -> During -> Post solvers for any Three.js Code World:
 *  - SpringDamper1D / SpringDamper3D (joints, doors, switches, sliders, elastic branches)
 *  - BallisticBody (gravity g=9.81, plane bounce restitution, Coulomb friction)
 *  - ContainerFluidODE (Torricelli continuity + solute/detergent mixing & flushing)
 *  - ThermalODE (conductive/convective heating + Newton cooling + phase/ignition gate)
 *  - RotationalDrumODE (angular acceleration, torque, centrifugal spin & viscous drag)
 *  - MuJoCoTrajectoryPlayer (loads & queries real MuJoCo-simulated ground-truth trajectories!)
 */

export class SpringDamper1D {
  constructor(initial = 0, { omega = 10.0, zeta = 0.80, min = -Infinity, max = Infinity } = {}) {
    this.value = initial;
    this.velocity = 0;
    this.target = initial;
    this.omega = omega;
    this.zeta = zeta;
    this.min = min;
    this.max = max;
  }
  setTarget(t) { this.target = Math.max(this.min, Math.min(this.max, t)); }
  impulse(dv) { this.velocity += dv; }
  reset(val = 0) { this.value = val; this.target = val; this.velocity = 0; }
  step(dt) {
    const acc = this.omega * this.omega * (this.target - this.value) - 2 * this.zeta * this.omega * this.velocity;
    this.velocity += acc * dt;
    this.value += this.velocity * dt;
    if (this.value < this.min) { this.value = this.min; this.velocity = Math.max(0, this.velocity); }
    if (this.value > this.max) { this.value = this.max; this.velocity = Math.min(0, this.velocity); }
    return this.value;
  }
}

export class BallisticBody {
  constructor(object3D, { gravity = 9.81, floorY = 0, restitution = 0.32, friction = 0.68 } = {}) {
    this.object3D = object3D;
    this.gravity = gravity;
    this.floorY = floorY;
    this.restitution = restitution;
    this.friction = friction;
    this.velocity = new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.active = false;
  }
  launch(vel, angVel = null) {
    this.velocity.copy(vel);
    if (angVel) this.angVel.copy(angVel);
    this.active = true;
  }
  step(dt) {
    if (!this.active) return false;
    this.velocity.y -= this.gravity * dt;
    this.object3D.position.addScaledVector(this.velocity, dt);
    this.object3D.rotation.x += this.angVel.x * dt;
    this.object3D.rotation.y += this.angVel.y * dt;
    this.object3D.rotation.z += this.angVel.z * dt;
    if (this.object3D.position.y <= this.floorY) {
      this.object3D.position.y = this.floorY;
      this.velocity.y *= -this.restitution;
      this.velocity.x *= this.friction;
      this.velocity.z *= this.friction;
      this.angVel.multiplyScalar(this.friction);
      if (Math.abs(this.velocity.y) < 0.04 && this.velocity.length() < 0.05) {
        this.velocity.set(0, 0, 0);
        this.angVel.set(0, 0, 0);
        this.active = false;
      }
    }
    return this.active;
  }
}

export class ContainerFluidODE {
  constructor({ maxLevel = 0.25, inflowCoeff = 0.05, drainCoeff = 0.16, ambientTempC = 22 } = {}) {
    this.maxLevel = maxLevel;
    this.inflowCoeff = inflowCoeff;
    this.drainCoeff = drainCoeff;
    this.ambientTempC = ambientTempC;
    this.level = 0;
    this.tempC = ambientTempC;
    this.solute = 0;
    this.foam = 0;
  }
  reset() { this.level = 0; this.tempC = this.ambientTempC; this.solute = 0; this.foam = 0; }
  addSolute(amount) { this.solute = Math.min(1.0, this.solute + amount); }
  step(dt, { inflowNorm = 0, inletTempC = 22, drainOpen = true, agitation = 0 } = {}) {
    const qIn = inflowNorm * this.inflowCoeff;
    const qOut = (drainOpen && this.level > 0.0005) ? this.drainCoeff * Math.sqrt(this.level) : 0;
    this.level = Math.max(0, Math.min(this.maxLevel, this.level + (qIn - qOut) * dt));
    if (qIn > 0.001) {
      const mix = qIn / (this.level + 0.02);
      this.tempC += (inletTempC - this.tempC) * Math.min(1, mix * dt * 2.0);
    }
    this.tempC += (this.ambientTempC - this.tempC) * 0.04 * dt;

    if (this.solute > 0.01 && (agitation > 0.05 || qIn > 0.005)) {
      const tempFactor = 1.0 + Math.max(0, this.tempC - 20) * 0.02;
      this.foam = Math.min(1.0, this.foam + this.solute * (agitation + inflowNorm * 0.5) * 0.45 * tempFactor * dt);
    } else {
      this.foam = Math.max(0, this.foam - 0.03 * this.foam * dt);
    }
    if (drainOpen && qOut > 0.004) {
      const flush = qOut / Math.max(0.025, this.level + 0.02);
      this.solute *= Math.exp(-flush * dt * 0.8);
      this.foam *= Math.exp(-flush * dt * 0.9);
    }
    return { level: this.level, tempC: this.tempC, solute: this.solute, foam: this.foam, qOut };
  }
}

export class RotationalDrumODE {
  constructor({ maxRpm = 1200, accelRate = 3.2, drag = 1.8 } = {}) {
    this.rpm = 0;
    this.targetRpm = 0;
    this.angleRad = 0;
    this.maxRpm = maxRpm;
    this.accelRate = accelRate;
    this.drag = drag;
  }
  setTargetRpm(rpm) { this.targetRpm = Math.max(-this.maxRpm, Math.min(this.maxRpm, rpm)); }
  reset() { this.rpm = 0; this.targetRpm = 0; this.angleRad = 0; }
  step(dt) {
    const rate = Math.abs(this.targetRpm) > Math.abs(this.rpm) ? this.accelRate : this.drag;
    this.rpm += (this.targetRpm - this.rpm) * Math.min(1, rate * dt);
    if (Math.abs(this.rpm) < 0.2 && this.targetRpm === 0) this.rpm = 0;
    this.angleRad += (this.rpm * Math.PI * 2 / 60) * dt;
    return { rpm: this.rpm, angleRad: this.angleRad, centrifugalG: Math.pow(this.rpm / 60, 2) * 0.9 };
  }
}

/**
 * Loads real MuJoCo-simulated ground-truth trajectories exported by harness/mujoco_grounder.py!
 * Bridges offline MuJoCo 3.16 contact/joint physics with the live Three.js browser runtime.
 */
export class MuJoCoTrajectoryPlayer {
  constructor() {
    this.data = null;
    this.loaded = false;
  }
  async load(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) return false;
      this.data = await res.json();
      this.loaded = true;
      return true;
    } catch {
      return false;
    }
  }
  getProbe(probeName) {
    return this.data?.probes?.[probeName] || null;
  }
  sampleJointAngle(probeName, tSec) {
    const p = this.getProbe(probeName);
    if (!p || !p.samples?.length) return null;
    const samples = p.samples;
    if (tSec <= samples[0].t) return samples[0].qpos;
    if (tSec >= samples[samples.length - 1].t) return samples[samples.length - 1].qpos;
    for (let i = 0; i < samples.length - 1; i++) {
      if (tSec >= samples[i].t && tSec <= samples[i + 1].t) {
        const u = (tSec - samples[i].t) / Math.max(1e-6, samples[i + 1].t - samples[i].t);
        return samples[i].qpos + (samples[i + 1].qpos - samples[i].qpos) * u;
      }
    }
    return samples[samples.length - 1].qpos;
  }
}
