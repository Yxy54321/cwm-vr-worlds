# General-Purpose Code World Model Harness (CWM-Harness v3)

## 1. Architecture Overview (100% Domain-Agnostic & Reproducible)

CWM-Harness v3 is an executable, reproducible, MuJoCo-backed dual-loop engineering framework for pushing the **photorealism, combinatorial interactivity, and continuous physical realism** of code-generated Three.js 3D worlds across arbitrary domains.

```
Input: [world_spec.json + Three.js HTML + Optional Reference Image]
   │
   ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│ AUTOMATED CLI PIPELINE (`python3 harness/run_harness.py --spec ... | --all`) │
│                                                                              │
│  Gate 1 · Spec & 3-Tier Interaction Graph Validation                         │
│    - Validates decoupled physics manifest (mass, friction, restitution)      │
│    - Step 2.1: Enforces >= 3 interactions per interactable entity            │
│    - Step 2.2: Enforces >= 4 pairwise interaction graph edges                │
│    - Step 2.3: Enforces >= 2 multi-object (>= 3 entity) workflows            │
│                                                                              │
│  Gate 2 · Real MuJoCo 3.16 Physics Grounding (`harness/mujoco_grounder.py`)  │
│    - Auto-compiles `world_spec.json` (Three Y-up) -> MJCF XML (MuJoCo Z-up)  │
│    - Pass A (Static Equilibrium): 500Hz contact solver checks initial &      │
│      settled penetration, drift, stability, and kinetic energy convergence   │
│    - Pass B (Pre -> During -> Post Probes): Applies real joint actuation,    │
│      gravity drops, and impulses; exports grounded trajectories JSON         │
│                                                                              │
│  Gate 3 · HTML & Loop 1 Photorealism Contract                                │
│    - Verifies WorldHarnessSDK, IBL, shadow maps, ACES tone mapping,          │
│      closeup camera presets, and continuous `tickFrame()` telemetry          │
│                                                                              │
│  Gate 4 · Reproducible Scorecard (`reports/<scene>_report.{json,md}`)        │
└────────────────────────────────────┬─────────────────────────────────────────┘
                                     ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│ LIVE BROWSER VERIFICATION (WebGL Loop 1 + Loop 2 + Sub-Loop 2P)              │
│  - Loop 1 Visual Audit: POV + Hero Closeups (`harness/asset_craft.js`        │
│    sculpted beveled/lathe/welded meshes, 10+ coupled PBR materials, Contact  │
│    AO decals, high-contrast procedural IBL)                                  │
│  - Sub-Loop 2P Automated Full Trajectory Suite (`runAutomatedTrajectorySuite`│
│    inside `harness/world_sdk.js`):                                           │
│    1. Tests ALL negative preconditions (must block + zero state/pixel diff)  │
│    2. Sweeps registered Node/Edge/Combo actions sampling Pre -> During ->    │
│       Post states, mid-motion geometry invariants, AND WebGL pixel-diff      │
│       (`visualDelta`) to prove rendered visual-state synchronization!        │
└──────────────────────────────────────────────────────────────────────────────┘
```

## 2. Reusable Harness Modules (`harness/`)

| Module | Role |
| :--- | :--- |
| `harness/run_harness.py` | Reproducible CLI orchestrator (`--spec` / `--all`), auto-discovers local MuJoCo runtime, outputs SHA-256 stamped JSON & Markdown scorecards. |
| `harness/mujoco_grounder.py` | Domain-agnostic `world_spec.json -> MJCF XML` compiler + MuJoCo 3.16 contact equilibrium & Pre→During→Post probe simulator + trajectory JSON exporter. |
| `harness/asset_craft.js` | Universal Loop 1 photorealism kit: `beveledBox`, `sculptedLathe`, `weldedDisplaced`, `foldedFabric`, 10+ coupled PBR materials, `createStudioIBL`, `autoMountContactShadows`. |
| `harness/physics_kernel.js` | Universal browser continuous ODE solvers: `SpringDamper1D`, `BallisticBody`, `ContainerFluidODE`, `RotationalDrumODE`, and `MuJoCoTrajectoryPlayer`. |
| `harness/world_sdk.js` | Runtime SDK: 3-tier interaction graph auditor, geometric invariant auditor (`nonPhysical` filtered), and `runAutomatedTrajectorySuite()` with WebGL pixel-diff sync checks. |
| `harness/schemas/world_spec.schema.json` | Standard JSON Schema for domain-agnostic world specifications. |
