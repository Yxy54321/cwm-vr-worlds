# CWM-Harness v3 Report · `case_270_study`

- **Title**: WBench Case 270 · Cozy Study Room
- **Overall Pipeline Gate**: **PASS**
- **Spec SHA-256**: `0bc7e7cff855a515...`
- **Generated (UTC)**: `2026-12-02T01:32:04.175931+00:00`
- **MuJoCo Engine**: `v3.16.0` (`/Users/xiaoyi/.gemini/antigravity/scratch/code-world-harness/mujoco_cache/case_270_study.xml`)

## Gate Summary
| Gate | Status | Key Metrics |
| :--- | :---: | :--- |
| **Gate 1 · Spec & 3-Tier Graph** | PASS | 6 interactables (all >=3), 5 edges, 3 combos, 22 actions |
| **Gate 2 · MuJoCo 3.16 Grounding** | PASS | max penetration `4e-05 m`, max drift `0.00104 m`, final KE `0.0 J`, probes `3/3` |
| **Gate 3 · HTML & Loop 1 Contract** | PASS | Presets: `pov, hero_34, closeup_lamp_books, closeup_candle_match, top_down` |

## MuJoCo Pre → During → Post Probes
| Probe | Entity | Type | Pre | Mid-During | Post | Peak Vel | Status |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :---: |
| `window_sash_slide_open` | `window` | `joint_actuate` | `-0.00037` | `0.14457` | `0.25828` | `2.711` | PASS |
| `matchbox_tray_open` | `matchbox` | `joint_actuate` | `0.0` | `0.0363` | `0.036` | `0.7426` | PASS |
| `candle_slide_on_desk` | `candle` | `impulse_push` | `0.0` | `0.01153` | `0.01153` | `0.3212` | PASS |
