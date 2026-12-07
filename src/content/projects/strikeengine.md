---
order: 1
name: StrikeEngine
tagline: aerospace simulation engine & framework
description: A C++ aerospace simulation engine and framework for 6-DOF vehicle engagement simulation
icon: /icons/strikeengine.svg
repo: https://github.com/yashwk/StrikeEngine
blogSlug: aerospace-simulation-architecture-strikeengine
themeColor: "#38bdf8"
domainBadge: "FLIGHT DYNAMICS // 6-DOF GNC"
programmingLanguage: "C++23, Python"
applicationCategory: "Aerospace Simulation Engine"
specs:
  - label: "Dynamics"
    value: "6-DOF / WGS-84"
  - label: "Truth Tick"
    value: "1 kHz (1 ms)"
  - label: "Memory"
    value: "SoA Contiguous"
  - label: "Compute"
    value: "C++23 / Vulkan 1.3"
tags:
  - Aerospace Simulation
  - C++
  - Python
---

**StrikeEngine** is a aerospace simulation engine and GNC framework. I built it for simulating 6-DOF vehicle engagements and large-scale Monte Carlo dispersion studies.

## Core Capabilities

### 1. 6-DOF Simulation

- **1 ms Integration :** Synchronous RK4 integration maintaining 1 kHz physical truth.
- **WGS84 ECEF Rotating Earth:** Full ellipsoidal coordinates, Coriolis accelerations, centrifugal forces, and spherical/J2 gravitational harmonics.
- **Atmosphere & Aerodynamics:** 1976 US Standard Atmosphere, supersonic conical shock wave drag (Taylor-Maccoll), transonic compressibility, and high-AoA Polhamus vortex lift breakdown.
- **Solid Rocket Motors & Staging:** Multi-stage staging sequences, multi-pulse re-ignition, ramjets, and 6 internal ballistics grain geometries (end-burning, cylindrical, star, slotted, tubular, conoïdal).

### 2. Guidance, Navigation & Control (GNC)

- **Coupled 3-Loop Autopilot:** Dynamic pressure gain-scheduling, and 2nd-order fin actuator dynamics with physical rate limits.
- **RF/IR  Seekers:**  supports all kinds of RF , IR seekers with high fidelity
- **Multi-Target Tracking & Gating:** track management, threat scoring, and datalink coordination.
- **Modern Guidance Laws:** Proportional Navigation, Impact Angle Control Guidance (IACG), and Impact Time Control Guidance (ITCG).

### 3. Vulkan Compute Pipeline

For large-scale Monte Carlo dispersion runs, StrikeEngine includes a GPU compute backend written in the Slang. 

The entire 6-DOF pipeline, equations of motion, aerodynamics, motor thrust curves, and autopilot is vectorized and dispatched directly to Vulkan compute queues.

### 4. CLI Support (`strike`)

StrikeEngine includes a standalone CLI utility called `strike` with several built-in subcommands:

- `strike monitor`: Launches a real-time, terminal dashboard featuring a live vertical ASCII trajectory plot, G-load gauge, and instantaneous 6-DOF kinematics.
- `strike run`: Executes scenarios with tabular summaries or high-frequency CSV telemetry exports.
- `strike montecarlo`: Runs multi-threaded stochastic dispersion studies across swept parameters and computes CEP-50 and R-95 circular error metrics.
- `strike bench`: Runs comparative CPU vs. Vulkan GPU compute throughput benchmarks.

```bash
# Launch the live terminal telemetry cockpit
strike monitor data/scenarios/cooperative_bvr_80km_astra.scenario.json --realtime

# Run 100-run stochastic Monte Carlo dispersion analysis
strike montecarlo data/scenarios/cooperative_bvr_80km_astra.scenario.json \
  --runs 100 --threads 8 --sweep mass:165:185
```

### 5. Python SDK & Reinforcement Learning

StrikeEngine provides native Python bindings, plus an Gymnasium environment (`StrikeEnv`) for training vehicle guidance and evasive autopilots using reinforcement learning with Stable-Baselines3.

```python
import strikeengine as se

# Run high-fidelity 6-DOF flyout with 1 line of Python
result = se.run("data/scenarios/cooperative_bvr_80km_astra.scenario.json")
print(f"Passed: {result.passed}, Miss: {result.miss_distance_m:.2f} m, Kill: {result.killed_target}")
print(f"Throughput: {result.steps_per_second:,.0f} steps/sec ({result.real_time_multiplier:.0f}x real-time)")
```

## Real-World Scenarios

The repository has realistic engagement scenarios in `data/scenarios/`:

- **Cooperative BVR 80 km:** Head-on air combat engagement where an LCA Tejas launches an Astra MK2 missile with datalink handoff against a maneuverable Su-30 Flanker target.
- **S-400 vs AWACS at \~300 km:** Long-range surface-to-air lofted trajectory profile against a high-value airborne early warning aircraft.
- **VLS Vertical Launch:** Turnover maneuver from vertical canister launch into horizontal aerodynamic flight and terminal intercept.
