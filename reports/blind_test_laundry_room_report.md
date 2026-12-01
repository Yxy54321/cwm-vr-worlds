# CWM-Harness v3 Report · `blind_test_laundry_room`

- **Title**: Blind Test · Multi-Region Laundry Room & Washing Machine
- **Overall Pipeline Gate**: **PASS**
- **Spec SHA-256**: `4f1c26a90351d435...`
- **Generated (UTC)**: `2026-12-01T14:56:10.000361+00:00`
- **MuJoCo Engine**: `v3.16.0` (`/Users/xiaoyi/.gemini/antigravity/scratch/code-world-harness/mujoco_cache/blind_test_laundry_room.xml`)

## Gate Summary
| Gate | Status | Key Metrics |
| :--- | :---: | :--- |
| **Gate 1 · Spec & 3-Tier Graph** | PASS | 7 interactables (all >=3), 6 edges, 2 combos, 23 actions |
| **Gate 2 · MuJoCo 3.16 Grounding** | PASS | max penetration `4e-05 m`, max drift `0.00204 m`, final KE `0.0 J`, probes `4/4` |
| **Gate 3 · HTML & Loop 1 Contract** | PASS | Presets: `pov, hero_34, closeup_washer, closeup_shelf_garments, closeup_detergent, top_down` |

## MuJoCo Pre → During → Post Probes
| Probe | Entity | Type | Pre | Mid-During | Post | Peak Vel | Status |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :---: |
| `washer_door_swing_open` | `washer_door` | `joint_actuate` | `0.0` | `-1.74211` | `-1.74995` | `29.615` | PASS |
| `detergent_drawer_slide_out` | `washer_dispenser` | `joint_actuate` | `0.0` | `0.15268` | `0.15178` | `1.2535` | PASS |
| `detergent_bottle_slide_on_washer` | `detergent_bottle` | `impulse_push` | `0.0` | `0.00551` | `0.00551` | `0.2929` | PASS |
| `basket_slide_on_tile` | `basket` | `impulse_push` | `0.0` | `0.01453` | `0.01453` | `0.3831` | PASS |
