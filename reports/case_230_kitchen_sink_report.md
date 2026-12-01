# CWM-Harness v3 Report · `case_230_kitchen_sink`

- **Title**: WBench Case 230 · Modern Kitchen Sink
- **Overall Pipeline Gate**: **PASS**
- **Spec SHA-256**: `b7f48321aee4c14a...`
- **Generated (UTC)**: `2026-12-01T16:57:05.596730+00:00`
- **MuJoCo Engine**: `v3.16.0` (`/Users/xiaoyi/.gemini/antigravity/scratch/code-world-harness/mujoco_cache/case_230_kitchen_sink.xml`)

## Gate Summary
| Gate | Status | Key Metrics |
| :--- | :---: | :--- |
| **Gate 1 · Spec & 3-Tier Graph** | PASS | 6 interactables (all >=3), 6 edges, 3 combos, 23 actions |
| **Gate 2 · MuJoCo 3.16 Grounding** | PASS | max penetration `4e-05 m`, max drift `0.00532 m`, final KE `0.0 J`, probes `4/4` |
| **Gate 3 · HTML & Loop 1 Contract** | PASS | Presets: `pov, hero_34, closeup_faucet, closeup_bottles, closeup_plant, top_down` |

## MuJoCo Pre → During → Post Probes
| Probe | Entity | Type | Pre | Mid-During | Post | Peak Vel | Status |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :---: |
| `faucet_swivel_to_strainer` | `faucet` | `joint_actuate` | `0.0` | `-0.66` | `-0.66` | `31.8403` | PASS |
| `strainer_rail_slide` | `strainer_basket` | `joint_actuate` | `0.0` | `0.16518` | `0.15695` | `1.1734` | PASS |
| `dish_soap_nudge_slide` | `dish_soap` | `impulse_push` | `0.0` | `0.01789` | `0.01789` | `0.3722` | PASS |
| `hand_soap_gentle_drop` | `hand_soap` | `free_drop` | `0.0` | `0.0` | `0.0` | `1.2557` | PASS |
