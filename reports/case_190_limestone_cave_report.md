# CWM-Harness v3 Report · `case_190_limestone_cave`

- **Title**: WBench Case 190 · Limestone Cave Exploration
- **Overall Pipeline Gate**: **PASS**
- **Spec SHA-256**: `171aa9e7303ceec7...`
- **Generated (UTC)**: `2026-12-01T15:56:57.715743+00:00`
- **MuJoCo Engine**: `v3.16.0` (`/Users/xiaoyi/.gemini/antigravity/scratch/code-world-harness/mujoco_cache/case_190_limestone_cave.xml`)

## Gate Summary
| Gate | Status | Key Metrics |
| :--- | :---: | :--- |
| **Gate 1 · Spec & 3-Tier Graph** | PASS | 6 interactables (all >=3), 6 edges, 3 combos, 21 actions |
| **Gate 2 · MuJoCo 3.16 Grounding** | PASS | max penetration `4e-05 m`, max drift `0.00204 m`, final KE `0.0 J`, probes `3/3` |
| **Gate 3 · HTML & Loop 1 Contract** | PASS | Presets: `pov, closeup_flashlight, deep_passage, crystal_cavern, closeup_crystals` |

## MuJoCo Pre → During → Post Probes
| Probe | Entity | Type | Pre | Mid-During | Post | Peak Vel | Status |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :---: |
| `flashlight_drop_on_ledge` | `flashlight` | `free_drop` | `0.0` | `1e-05` | `0.0` | `1.6481` | PASS |
| `weak_wall_boulder_collapse` | `weak_wall` | `impulse_push` | `0.0` | `0.39038` | `0.39095` | `1.9479` | PASS |
| `loose_crystal_ballistic_toss` | `loose_crystal` | `impulse_push` | `0.0` | `0.86434` | `1.00599` | `2.859` | PASS |
