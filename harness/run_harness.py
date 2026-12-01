#!/usr/bin/env python3
"""
CWM-Harness v3 — Automated, Reproducible End-to-End Pipeline Orchestrator

Usage:
  python3 harness/run_harness.py --spec specs/blind_test_laundry_room.spec.json
  python3 harness/run_harness.py --all

Gates Executed Deterministically:
  Gate 1 [SPEC & 3-TIER GRAPH]: Validates schema, physics manifest, >=3 actions/entity, >=4 edges, >=2 combos.
  Gate 2 [MUJOCO 3.16 PHYSICS]: Compiles world_spec -> MJCF XML, runs real contact equilibrium & Pre->During->Post probes,
                                exports grounded trajectories JSON for Three.js consumption.
  Gate 3 [HTML & LOOP 1 CONTRACT]: Verifies Three.js HTML binds WorldHarnessSDK, IBL, shadows, closeups & continuous loop.
  Gate 4 [SCORECARD EXPORT]: Writes reproducible JSON + Markdown reports with spec SHA-256 hash.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
HARNESS_DIR = ROOT_DIR / "harness"
MUJOCO_CACHE_DIR = ROOT_DIR / "mujoco_cache"
REPORTS_DIR = ROOT_DIR / "reports"


def discover_mujoco_python(explicit: str | None = None) -> str:
    candidates = []
    if explicit:
        candidates.append(explicit)
    if os.environ.get("MUJOCO_PYTHON"):
        candidates.append(os.environ["MUJOCO_PYTHON"])
    candidates.append(sys.executable)
    candidates.extend([
        "/Users/xiaoyi/Desktop/3dcode/object-eval-harness/simulation-adapter/.venv/bin/python",
        "/opt/homebrew/bin/python3",
    ])
    for py in candidates:
        if not py or not Path(py).exists():
            continue
        try:
            proc = subprocess.run(
                [py, "-c", "import mujoco; print(mujoco.__version__)"],
                capture_output=True, text=True, timeout=6
            )
            if proc.returncode == 0 and proc.stdout.strip():
                return py
        except Exception:
            continue
    raise RuntimeError(
        "No Python executable with `mujoco` installed was found. "
        "Pass `--mujoco-python /path/to/python` or set MUJOCO_PYTHON."
    )


def gate1_validate_spec_and_graph(spec: dict[str, Any]) -> dict[str, Any]:
    errors: list[str] = []
    required_top = ["scene_id", "title", "html_path", "entities", "edges", "actions", "mujoco_probes"]
    for k in required_top:
        if k not in spec:
            errors.append(f"Missing top-level field: {k}")

    entities = spec.get("entities", [])
    entity_ids = {e["id"] for e in entities}
    interactable_ids = [e["id"] for e in entities if e.get("interactable")]

    # Validate entity physics parameters & support references
    for e in entities:
        sup = e.get("supported_by")
        if sup and sup not in entity_ids:
            errors.append(f"Entity '{e['id']}' declares unknown supported_by '{sup}'")
        phys = e.get("physics", {})
        if phys.get("mass_kg", 0) <= 0:
            errors.append(f"Entity '{e['id']}' must have positive mass_kg")

    # Step 2.1: >=3 interactions per interactable entity
    counts = {eid: 0 for eid in interactable_ids}
    node_n = edge_n = combo_n = 0
    for act in spec.get("actions", []):
        tier = act.get("tier")
        if tier == "node":
            node_n += 1
        elif tier == "edge":
            edge_n += 1
        elif tier == "combo":
            combo_n += 1
        if not act.get("physics_law"):
            errors.append(f"Action '{act.get('id')}' missing explicit continuous physics_law")
        for eid in act.get("entities", []):
            if eid in counts:
                counts[eid] += 1

    under_covered = [{"entity": k, "count": v, "required": 3} for k, v in counts.items() if v < 3]
    if under_covered:
        errors.append(f"Entities with <3 interactions: {under_covered}")

    # Step 2.2: >=4 pairwise edges
    edges = spec.get("edges", [])
    if len(edges) < 4:
        errors.append(f"Expected >= 4 pairwise edges, found {len(edges)}")
    for ed in edges:
        if ed["entity_a"] not in entity_ids or ed["entity_b"] not in entity_ids:
            errors.append(f"Edge references unknown entity: {ed['entity_a']} <-> {ed['entity_b']}")

    # Step 2.3: >=2 multi-object combos
    if combo_n < 2:
        errors.append(f"Expected >= 2 multi-object combos, found {combo_n}")

    return {
        "passed": len(errors) == 0,
        "errors": errors,
        "interactable_entities": len(interactable_ids),
        "per_entity_interaction_counts": counts,
        "under_covered_entities": under_covered,
        "tier_counts": {
            "step_2_1_node_actions": node_n,
            "step_2_2_edges": len(edges),
            "step_2_2_edge_actions": edge_n,
            "step_2_3_combos": combo_n,
            "total_actions": len(spec.get("actions", [])),
        },
    }


def gate2_run_mujoco_grounding(spec_path: Path, mujoco_py: str) -> dict[str, Any]:
    cmd = [
        mujoco_py,
        str(HARNESS_DIR / "mujoco_grounder.py"),
        "--spec", str(spec_path),
        "--cache-dir", str(MUJOCO_CACHE_DIR),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    if not proc.stdout.strip():
        return {"passed": False, "error": f"MuJoCo grounder failed: {proc.stderr}"}
    try:
        return json.loads(proc.stdout)
    except json.JSONDecodeError:
        return {"passed": False, "error": f"Non-JSON MuJoCo output: {proc.stdout[:400]} | stderr: {proc.stderr[:400]}"}


def gate3_verify_html_and_visual_contract(spec: dict[str, Any]) -> dict[str, Any]:
    html_path = ROOT_DIR / spec["html_path"]
    if not html_path.exists():
        return {"passed": False, "error": f"HTML file not found: {html_path}"}

    code = html_path.read_text(encoding="utf-8")
    checks = {
        "imports_world_sdk": "world_sdk.js" in code,
        "uses_shadow_map": "shadowMap.enabled = true" in code,
        "uses_aces_tonemapping": "ACESFilmicToneMapping" in code,
        "uses_environment_ibl": ("PMREMGenerator" in code) or ("createStudioIBL" in code),
        "registers_pairwise_edges": "registerEdge(" in code,
        "samples_continuous_telemetry": "tickFrame(" in code,
        "webxr_vr_enabled": ("UniversalVRRig" in code) and ("setAnimationLoop(" in code),
    }
    presets = re.findall(r"registerCameraPreset\(\s*['\"]([^'\"]+)['\"]", code)
    has_pov = "pov" in presets
    has_closeup = any("closeup" in p for p in presets)
    checks["has_pov_preset"] = has_pov
    checks["has_closeup_presets"] = has_closeup

    passed = all(checks.values())
    return {
        "passed": passed,
        "html_path": str(html_path),
        "checks": checks,
        "camera_presets_found": presets,
        "loop1_visual_checklist": [
            f"Capture clean POV ({'pov'}) with HUD hidden (H) and inspect composition/lighting/IBL.",
            f"Capture hero closeups ({[p for p in presets if 'closeup' in p]}) to verify beveled/lathe silhouettes and zero primitive CG artifacts.",
            "Click 'Physics & Graph' -> 'Run Full Pre->During->Post Suite' to verify all actions, negative preconditions, mid-motion invariants, and WebGL pixel-diff sync.",
        ],
    }


def write_markdown_scorecard(report: dict[str, Any], out_md: Path) -> None:
    g1 = report["gate1_spec_and_graph"]
    g2 = report["gate2_mujoco_physics"]
    g3 = report["gate3_html_visual_contract"]
    eq = g2.get("static_equilibrium", {})
    probes = g2.get("pre_during_post_probes", [])

    lines = [
        f"# CWM-Harness v3 Report · `{report['scene_id']}`",
        "",
        f"- **Title**: {report['title']}",
        f"- **Overall Pipeline Gate**: **{'PASS' if report['overall_passed'] else 'FAIL'}**",
        f"- **Spec SHA-256**: `{report['spec_sha256'][:16]}...`",
        f"- **Generated (UTC)**: `{report['timestamp_utc']}`",
        f"- **MuJoCo Engine**: `v{g2.get('mujoco_version', 'N/A')}` (`{g2.get('mjcf_xml_path', '')}`)",
        "",
        "## Gate Summary",
        "| Gate | Status | Key Metrics |",
        "| :--- | :---: | :--- |",
        f"| **Gate 1 · Spec & 3-Tier Graph** | {'PASS' if g1['passed'] else 'FAIL'} | {g1['interactable_entities']} interactables (all >=3), {g1['tier_counts']['step_2_2_edges']} edges, {g1['tier_counts']['step_2_3_combos']} combos, {g1['tier_counts']['total_actions']} actions |",
        f"| **Gate 2 · MuJoCo 3.16 Grounding** | {'PASS' if g2['passed'] else 'FAIL'} | max penetration `{eq.get('final_max_penetration_m')} m`, max drift `{eq.get('max_settling_drift_m')} m`, final KE `{eq.get('final_kinetic_energy_J')} J`, probes `{sum(1 for p in probes if p['passed'])}/{len(probes)}` |",
        f"| **Gate 3 · HTML & Loop 1 Contract** | {'PASS' if g3['passed'] else 'FAIL'} | Presets: `{', '.join(g3.get('camera_presets_found', []))}` |",
        "",
        "## MuJoCo Pre → During → Post Probes",
        "| Probe | Entity | Type | Pre | Mid-During | Post | Peak Vel | Status |",
        "| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :---: |",
    ]
    for p in probes:
        lines.append(
            f"| `{p['name']}` | `{p['entity_id']}` | `{p['probe_type']}` | `{p.get('pre_value')}` | `{p.get('mid_during_value')}` | `{p.get('post_value')}` | `{p.get('peak_velocity')}` | {'PASS' if p['passed'] else 'FAIL'} |"
        )
    lines.append("")
    out_md.write_text("\n".join(lines), encoding="utf-8")


def run_single(spec_path: Path, mujoco_py: str) -> dict[str, Any]:
    raw = spec_path.read_bytes()
    spec = json.loads(raw.decode("utf-8"))
    sha = hashlib.sha256(raw).hexdigest()

    g1 = gate1_validate_spec_and_graph(spec)
    g2 = gate2_run_mujoco_grounding(spec_path, mujoco_py)
    g3 = gate3_verify_html_and_visual_contract(spec)

    report = {
        "scene_id": spec["scene_id"],
        "title": spec["title"],
        "spec_path": str(spec_path),
        "spec_sha256": sha,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "overall_passed": bool(g1["passed"] and g2["passed"] and g3["passed"]),
        "gate1_spec_and_graph": g1,
        "gate2_mujoco_physics": g2,
        "gate3_html_visual_contract": g3,
    }

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    out_json = REPORTS_DIR / f"{spec['scene_id']}_report.json"
    out_md = REPORTS_DIR / f"{spec['scene_id']}_report.md"
    out_json.write_text(json.dumps(report, indent=2), encoding="utf-8")
    write_markdown_scorecard(report, out_md)
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description="Run reproducible CWM-Harness v3 pipeline.")
    parser.add_argument("--spec", help="Path to a single world_spec.json")
    parser.add_argument("--all", action="store_true", help="Run all *.spec.json in specs/")
    parser.add_argument("--mujoco-python", help="Path to Python binary with MuJoCo installed")
    args = parser.parse_args()

    mujoco_py = discover_mujoco_python(args.mujoco_python)
    specs: list[Path] = []
    if args.all:
        specs = sorted((ROOT_DIR / "specs").glob("*.spec.json"))
    elif args.spec:
        specs = [Path(args.spec).resolve()]
    else:
        parser.error("Provide --spec <path> or --all")

    results = []
    for sp in specs:
        rep = run_single(sp, mujoco_py)
        results.append(rep)
        status = "PASS" if rep["overall_passed"] else "FAIL"
        g2_eq = rep["gate2_mujoco_physics"].get("static_equilibrium", {})
        print(
            f"[{status}] {rep['scene_id']} | "
            f"G1(graph)={rep['gate1_spec_and_graph']['passed']} | "
            f"G2(MuJoCo)={rep['gate2_mujoco_physics']['passed']} "
            f"(drift={g2_eq.get('max_settling_drift_m')}m, ke={g2_eq.get('final_kinetic_energy_J')}J) | "
            f"G3(HTML)={rep['gate3_html_visual_contract']['passed']}"
        )

    if len(results) > 1:
        summary_lines = [
            "# CWM-Harness v3 · Batch Verification Summary",
            "",
            "| Scene ID | Overall | Gate 1 (3-Tier Graph) | Gate 2 (MuJoCo 3.16) | Gate 3 (HTML/Visual) |",
            "| :--- | :---: | :---: | :---: | :---: |",
        ]
        for r in results:
            summary_lines.append(
                f"| `{r['scene_id']}` | **{'PASS' if r['overall_passed'] else 'FAIL'}** | "
                f"{'PASS' if r['gate1_spec_and_graph']['passed'] else 'FAIL'} | "
                f"{'PASS' if r['gate2_mujoco_physics']['passed'] else 'FAIL'} | "
                f"{'PASS' if r['gate3_html_visual_contract']['passed'] else 'FAIL'} |"
            )
        (REPORTS_DIR / "SUMMARY.md").write_text("\n".join(summary_lines) + "\n", encoding="utf-8")

    return 0 if all(r["overall_passed"] for r in results) else 1


if __name__ == "__main__":
    sys.exit(main())
