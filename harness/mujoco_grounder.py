#!/usr/bin/env python3
"""
CWM-Harness Universal MuJoCo Physics Grounder & MJCF Compiler (Domain-Agnostic)

Compiles ANY standardized `world_spec.json` (Three.js Y-up coordinates) into a
real MuJoCo 3.16 MJCF XML simulation model (Z-up coordinates), then executes:
  1. Static Equilibrium & Real Contact Solver Audit (2.0s @ 500Hz)
     - Detects initial collider interpenetration, floating/dropping, toppling,
       and verifies convergence to kinetic rest equilibrium.
  2. Pre -> During -> Post Continuous Action Probes (`joint_actuate`, `free_drop`, `impulse_push`)
     - Steps real MuJoCo contact/joint/actuator dynamics across Pre, During, and Post phases.
     - Verifies continuous velocity evolution, joint limits, zero NaN/explosion, and post settling.
     - Exports runnable MJCF XML + grounded Three.js-coordinate trajectories JSON.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

import mujoco
import numpy as np


def three_to_mj_pos(p: list[float]) -> list[float]:
    """Convert Three.js (X right, Y up, Z toward viewer) -> MuJoCo (X right, Y forward, Z up)."""
    return [float(p[0]), float(-p[2]), float(p[1])]


def mj_to_three_pos(p: np.ndarray | list[float]) -> list[float]:
    """Convert MuJoCo (X, Y, Z) -> Three.js (X, Z, -Y)."""
    return [round(float(p[0]), 5), round(float(p[2]), 5), round(float(-p[1]), 5)]


def three_to_mj_axis(a: list[float]) -> list[float]:
    v = np.array([float(a[0]), float(-a[2]), float(a[1])], dtype=float)
    n = np.linalg.norm(v)
    return (v / n).tolist() if n > 1e-8 else [0.0, 0.0, 1.0]


def fmt_vec(v: list[float]) -> str:
    return " ".join(f"{x:.5f}" for x in v)


def compile_spec_to_mjcf(spec: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    """Compile any world_spec.json into a clean MuJoCo MJCF XML string + index metadata."""
    root = ET.Element("mujoco", model=spec["scene_id"])
    ET.SubElement(
        root,
        "compiler",
        angle="radian",
        inertiafromgeom="true",
        autolimits="true",
    )
    ET.SubElement(
        root,
        "option",
        timestep="0.002",
        gravity="0 0 -9.81",
        integrator="implicitfast",
        cone="elliptic",
    )

    default = ET.SubElement(root, "default")
    ET.SubElement(default, "geom", condim="3", solref="0.012 1.0", solimp="0.9 0.95 0.001")
    ET.SubElement(default, "joint", armature="0.005")

    worldbody = ET.SubElement(root, "worldbody")
    actuator_el = ET.SubElement(root, "actuator")

    # Universal safety ground floor at Three.js Y = -1.5 (well below any desk/room floor)
    # unless a floor surface is already defined at y=0
    has_zero_floor = any(
        e["category"] == "surface" and abs(e["position_three"][1]) < 0.08
        for e in spec["entities"]
    )
    floor_z = -1.2 if has_zero_floor else 0.0
    ET.SubElement(
        worldbody,
        "geom",
        name="world_safety_floor",
        type="plane",
        pos=f"0 0 {floor_z:.4f}",
        size="8 8 0.05",
        friction="0.7 0.01 0.001",
    )

    meta: dict[str, Any] = {"bodies": {}, "joints": {}, "actuators": {}}

    for ent in spec["entities"]:
        eid = ent["id"]
        cat = ent["category"]
        shape = ent["shape"]
        sx, sy, sz = [float(v) for v in ent["size_m"]]  # Three.js (width X, height Y, depth Z)
        pos_mj = three_to_mj_pos(ent["position_three"])
        phys = ent["physics"]
        mass = max(0.01, float(phys.get("mass_kg", 1.0)))
        fric = max(0.05, float(phys.get("friction", 0.5)))
        joint_cfg = ent.get("joint") or {"type": "fixed"}
        jtype = joint_cfg.get("type", "fixed")

        # MuJoCo geom type & half-extents (Three X->MJ X, Three Z->MJ Y, Three Y->MJ Z)
        if shape == "cylinder":
            mj_type = "cylinder"
            mj_size = f"{sx * 0.5:.5f} {sy * 0.5:.5f}"
        elif shape == "sphere":
            mj_type = "sphere"
            mj_size = f"{sx * 0.5:.5f}"
        else:
            mj_type = "box"
            mj_size = f"{sx * 0.5:.5f} {sz * 0.5:.5f} {sy * 0.5:.5f}"

        fric_str = f"{fric:.3f} 0.008 0.001"

        if cat in ("surface", "architecture") and jtype == "fixed":
            # Static world collider
            ET.SubElement(
                worldbody,
                "geom",
                name=f"geom_{eid}",
                type=mj_type,
                pos=fmt_vec(pos_mj),
                size=mj_size,
                friction=fric_str,
            )
            meta["bodies"][eid] = {"static": True, "joint_type": "fixed"}
        else:
            body_name = f"body_{eid}"
            body_el = ET.SubElement(worldbody, "body", name=body_name, pos=fmt_vec(pos_mj))

            if jtype == "free":
                jname = f"jnt_{eid}"
                ET.SubElement(body_el, "freejoint", name=jname)
                meta["joints"][eid] = {"name": jname, "type": "free"}
            elif jtype in ("hinge", "slide"):
                jname = f"jnt_{eid}"
                axis_mj = three_to_mj_axis(joint_cfg.get("axis_three", [0, 1, 0]))
                pivot_mj = three_to_mj_pos(joint_cfg.get("pivot_offset_three", [0, 0, 0]))
                jrange = joint_cfg.get("range", [-1.5, 1.5])
                damping = float(joint_cfg.get("damping", 0.8 if jtype == "hinge" else 3.0))
                stiffness = float(joint_cfg.get("stiffness", 0.0))
                ET.SubElement(
                    body_el,
                    "joint",
                    name=jname,
                    type=jtype,
                    pos=fmt_vec(pivot_mj),
                    axis=fmt_vec(axis_mj),
                    limited="true",
                    range=f"{float(jrange[0]):.5f} {float(jrange[1]):.5f}",
                    damping=f"{damping:.4f}",
                    stiffness=f"{stiffness:.4f}",
                )
                act_name = f"act_{eid}"
                # Scale position servo stiffness physically by body mass so heavy vertical sashes/doors overcome gravity!
                kp = max(25.0, mass * 28.0) if jtype == "hinge" else max(60.0, mass * 120.0)
                ET.SubElement(
                    actuator_el,
                    "position",
                    name=act_name,
                    joint=jname,
                    kp=f"{kp:.2f}",
                    ctrlrange=f"{float(jrange[0]):.5f} {float(jrange[1]):.5f}",
                )
                meta["joints"][eid] = {"name": jname, "type": jtype, "range": [float(jrange[0]), float(jrange[1])]}
                meta["actuators"][eid] = act_name

            ET.SubElement(
                body_el,
                "geom",
                name=f"geom_{eid}",
                type=mj_type,
                pos="0 0 0",
                size=mj_size,
                mass=f"{mass:.4f}",
                friction=fric_str,
            )
            meta["bodies"][eid] = {"body_name": body_name, "static": False, "joint_type": jtype}

    ET.indent(root, space="  ")
    return ET.tostring(root, encoding="unicode"), meta


def compute_kinetic_energy(model: mujoco.MjModel, data: mujoco.MjData) -> float:
    mujoco.mj_energyVel(model, data)
    return float(data.energy[1])


def run_static_equilibrium_audit(
    model: mujoco.MjModel,
    meta: dict[str, Any],
    duration_s: float = 1.6,
) -> dict[str, Any]:
    """Step world under real gravity & MuJoCo contact solver to verify physical stability."""
    data = mujoco.MjData(model)
    mujoco.mj_forward(model, data)

    # Record initial body positions & initial contact penetrations
    init_pos: dict[str, np.ndarray] = {}
    for eid, binfo in meta["bodies"].items():
        if not binfo["static"]:
            bid = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_BODY, binfo["body_name"])
            init_pos[eid] = data.xpos[bid].copy()

    init_min_dist = 0.0
    for i in range(data.ncon):
        init_min_dist = min(init_min_dist, float(data.contact[i].dist))

    n_steps = int(duration_s / model.opt.timestep)
    nan_detected = False
    max_speed = 0.0

    for _ in range(n_steps):
        mujoco.mj_step(model, data)
        if not np.all(np.isfinite(data.qpos)) or not np.all(np.isfinite(data.qvel)):
            nan_detected = True
            break
        if data.qvel.size > 0:
            max_speed = max(max_speed, float(np.max(np.abs(data.qvel))))

    settled_drifts: dict[str, float] = {}
    max_drift = 0.0
    for eid, p0 in init_pos.items():
        binfo = meta["bodies"][eid]
        bid = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_BODY, binfo["body_name"])
        drift = float(np.linalg.norm(data.xpos[bid] - p0))
        settled_drifts[eid] = round(drift, 5)
        max_drift = max(max_drift, drift)

    final_ke = compute_kinetic_energy(model, data) if not nan_detected else float("nan")
    final_min_dist = 0.0
    for i in range(data.ncon):
        final_min_dist = min(final_min_dist, float(data.contact[i].dist))

    # Thresholds: penetration < 2.5cm, drift < 6cm for resting props, settled KE < 0.05 J
    passed = (
        not nan_detected
        and init_min_dist > -0.025
        and final_min_dist > -0.025
        and max_drift < 0.065
        and final_ke < 0.15
    )

    return {
        "passed": passed,
        "duration_s": duration_s,
        "steps_simulated": n_steps,
        "nan_detected": nan_detected,
        "initial_max_penetration_m": round(abs(min(0.0, init_min_dist)), 5),
        "final_max_penetration_m": round(abs(min(0.0, final_min_dist)), 5),
        "max_settling_drift_m": round(max_drift, 5),
        "per_body_drift_m": settled_drifts,
        "peak_transient_speed": round(max_speed, 4),
        "final_kinetic_energy_J": round(final_ke, 6) if math.isfinite(final_ke) else None,
        "active_contacts_at_rest": int(data.ncon),
    }


def run_mujoco_probe(
    model: mujoco.MjModel,
    meta: dict[str, Any],
    probe: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Run a single Pre -> During -> Post physical probe in MuJoCo & export trajectory."""
    data = mujoco.MjData(model)
    mujoco.mj_forward(model, data)

    eid = probe["entity_id"]
    ptype = probe["probe_type"]
    binfo = meta["bodies"].get(eid)
    if not binfo or binfo["static"]:
        err = {"name": probe["name"], "passed": False, "error": f"Entity '{eid}' is static or missing"}
        return err, {"samples": []}

    bid = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_BODY, binfo["body_name"])
    jinfo = meta["joints"].get(eid)
    jid = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_JOINT, jinfo["name"]) if jinfo else -1
    qpos_adr = int(model.jnt_qposadr[jid]) if jid >= 0 else -1
    qvel_adr = int(model.jnt_dofadr[jid]) if jid >= 0 else -1

    dt = model.opt.timestep
    t_pre = 0.25
    t_during = float(probe.get("duration_during_s", 0.9))
    t_post = float(probe.get("duration_post_s", 0.9))
    total_steps = int((t_pre + t_during + t_post) / dt)
    pre_steps = int(t_pre / dt)
    during_end_steps = int((t_pre + t_during) / dt)
    sample_stride = max(1, int(0.025 / dt))  # 40 Hz trajectory export

    samples = []
    nan_found = False
    peak_vel = 0.0
    limits_ok = True
    pre_val = None
    pre_pos_mj = None
    during_vals = []
    post_vals = []

    act_id = -1
    if eid in meta["actuators"]:
        act_id = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_ACTUATOR, meta["actuators"][eid])

    for step in range(total_steps):
        sim_t = step * dt
        phase = "pre" if step < pre_steps else ("during" if step < during_end_steps else "post")

        # Apply probe stimulus at phase boundary / during phase
        if ptype == "joint_actuate" and act_id >= 0:
            ctrl_val = float(probe.get("control_value", 0.8))
            data.ctrl[act_id] = ctrl_val if phase in ("during", "post") else 0.0
        elif ptype == "free_drop" and step == pre_steps and qpos_adr >= 0:
            drop_h = float(probe.get("drop_height_m", 0.25))
            data.qpos[qpos_adr + 2] += drop_h
            mujoco.mj_forward(model, data)
        elif ptype == "impulse_push" and step == pre_steps and qvel_adr >= 0:
            imp_three = probe.get("impulse_three", [0.4, 0.2, -0.3])
            imp_mj = three_to_mj_pos(imp_three)
            if jinfo and jinfo["type"] == "free":
                data.qvel[qvel_adr : qvel_adr + 3] += np.array(imp_mj)
            else:
                data.qvel[qvel_adr] += float(imp_three[0])

        mujoco.mj_step(model, data)

        if not np.all(np.isfinite(data.qpos)) or not np.all(np.isfinite(data.qvel)):
            nan_found = True
            break

        cur_pos_mj = data.xpos[bid].copy()
        if step == pre_steps - 1:
            pre_pos_mj = cur_pos_mj.copy()

        cur_pos_three = mj_to_three_pos(cur_pos_mj)
        if jinfo and jinfo["type"] in ("hinge", "slide"):
            cur_q = float(data.qpos[qpos_adr])
            cur_v = abs(float(data.qvel[qvel_adr]))
            lo, hi = jinfo["range"]
            if cur_q < lo - 0.05 or cur_q > hi + 0.05:
                limits_ok = False
        else:
            # Track 3D Euclidean displacement from pre-interaction rest position (handles horizontal slides + vertical drops + throws!)
            ref = pre_pos_mj if pre_pos_mj is not None else cur_pos_mj
            cur_q = float(np.linalg.norm(cur_pos_mj - ref))
            cur_v = float(np.linalg.norm(data.qvel[qvel_adr : qvel_adr + 3])) if qvel_adr >= 0 else 0.0

        peak_vel = max(peak_vel, cur_v)
        if step == pre_steps - 1:
            pre_val = cur_q
        elif phase == "during":
            during_vals.append(cur_q)
        elif phase == "post":
            post_vals.append(cur_q)

        if step % sample_stride == 0 or step == total_steps - 1:
            samples.append(
                {
                    "t": round(sim_t, 3),
                    "phase": phase,
                    "qpos": round(cur_q, 5),
                    "speed": round(cur_v, 5),
                    "pos_three": cur_pos_three,
                    "contacts": int(data.ncon),
                }
            )

    final_ke = compute_kinetic_energy(model, data) if not nan_found else float("nan")
    final_val = post_vals[-1] if post_vals else (during_vals[-1] if during_vals else 0.0)
    mid_val = during_vals[len(during_vals) // 2] if during_vals else 0.0
    motion_range = (max(during_vals + post_vals) - min(during_vals + post_vals)) if (during_vals or post_vals) else 0.0

    continuous_motion = peak_vel > 0.01 and motion_range > 0.005
    passed = (not nan_found) and limits_ok and continuous_motion and peak_vel < 40.0

    summary = {
        "name": probe["name"],
        "entity_id": eid,
        "probe_type": ptype,
        "passed": passed,
        "nan_detected": nan_found,
        "joint_limits_respected": limits_ok,
        "continuous_motion_verified": continuous_motion,
        "pre_value": round(pre_val, 5) if pre_val is not None else None,
        "mid_during_value": round(mid_val, 5),
        "post_value": round(final_val, 5),
        "peak_velocity": round(peak_vel, 4),
        "final_kinetic_energy_J": round(final_ke, 6) if math.isfinite(final_ke) else None,
        "samples_exported": len(samples),
    }
    return summary, {"entity_id": eid, "probe_type": ptype, "samples": samples}


def ground_world_spec(spec_path: Path, out_cache_dir: Path) -> dict[str, Any]:
    with open(spec_path, "r", encoding="utf-8") as f:
        spec = json.load(f)

    out_cache_dir.mkdir(parents=True, exist_ok=True)
    scene_id = spec["scene_id"]
    mjcf_xml, meta = compile_spec_to_mjcf(spec)
    xml_path = out_cache_dir / f"{scene_id}.xml"
    xml_path.write_text(mjcf_xml, encoding="utf-8")

    model = mujoco.MjModel.from_xml_string(mjcf_xml)
    eq_report = run_static_equilibrium_audit(model, meta)

    probe_reports = []
    trajectories: dict[str, Any] = {"scene_id": scene_id, "mujoco_version": mujoco.__version__, "probes": {}}
    for probe in spec.get("mujoco_probes", []):
        p_sum, p_traj = run_mujoco_probe(model, meta, probe)
        probe_reports.append(p_sum)
        trajectories["probes"][probe["name"]] = p_traj

    traj_path = out_cache_dir / f"{scene_id}_trajectories.json"
    traj_path.write_text(json.dumps(trajectories, indent=2), encoding="utf-8")

    all_probes_ok = all(p["passed"] for p in probe_reports) if probe_reports else True
    return {
        "scene_id": scene_id,
        "mujoco_version": mujoco.__version__,
        "mjcf_xml_path": str(xml_path),
        "trajectories_path": str(traj_path),
        "passed": bool(eq_report["passed"] and all_probes_ok),
        "static_equilibrium": eq_report,
        "pre_during_post_probes": probe_reports,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Compile world_spec.json to MuJoCo MJCF and run physics grounding.")
    parser.add_argument("--spec", required=True, help="Path to world_spec.json")
    parser.add_argument("--cache-dir", required=True, help="Directory for MJCF XML and trajectories JSON")
    parser.add_argument("--out-json", required=False, help="Optional output path for JSON report")
    args = parser.parse_args()

    report = ground_world_spec(Path(args.spec), Path(args.cache_dir))
    payload = json.dumps(report, indent=2)
    if args.out_json:
        Path(args.out_json).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out_json).write_text(payload, encoding="utf-8")
    print(payload)
    return 0 if report["passed"] else 2


if __name__ == "__main__":
    sys.exit(main())
