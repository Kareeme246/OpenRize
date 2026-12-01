# The energy monitor runs only where the OS reports per-process energy

Status: Accepted

Date: 2026-11-30

## Context

The energy monitor samples the app's own power use every `SAMPLE_INTERVAL` (15 s) and shows it in Settings. macOS reports billed energy per process. Windows has no per-process energy counter; all the sampler could do there is turn CPU time into an energy guess and store that, which would present estimates as measurements.

## Decision

- Each platform file under `src-tauri/src/energy/` sets `HAS_ENERGY_COUNTER`: `true` on macOS, `false` on Windows and on unsupported platforms. `energy.rs` re-exports it.
- `spawn_sampler` returns without starting the `energy-sampler` thread when `HAS_ENERGY_COUNTER` is false, so no CPU-time-only samples are written.
- The UI gate is `HAS_ENERGY_MONITOR` in `src/lib/platform.ts`: `true` on macOS, `false` on Windows, which hides the energy section of Settings (`src/pages/Settings.tsx`).
- On Windows, `read_proc_rusage` still returns kernel plus user CPU time with `billed_energy_nj` left at 0.
- `read_battery_info` on Windows reads `GetSystemPowerStatus`: `BatteryFlag` bit 128 means there is no battery, `ACLineStatus` is 0 offline, 1 online and 255 unknown, and a `BatteryLifePercent` above 100 (255) means unknown. Only a present battery with `ACLineStatus` 0 counts as on battery, and its percent is reported only when known.
- When the energy counter reports zero for a sample, `run_sampler_loop` estimates the energy from active CPU time at about 3 W per core-second (`cpu_seconds * 3.0`).

## Consequences

- `HAS_ENERGY_COUNTER` and `HAS_ENERGY_MONITOR` must change together for macOS and Windows; turning on one without the other shows an empty monitor or writes samples nobody sees.
- Adding energy monitoring on Windows needs a real per-process energy source, not a CPU-time estimate.

## Source

- `src-tauri/src/energy.rs` - `HAS_ENERGY_COUNTER`
- `src-tauri/src/energy/windows.rs` - `HAS_ENERGY_COUNTER`
- `src-tauri/src/energy/windows.rs` - `read_battery_info`
- `src-tauri/src/energy.rs` - `run_sampler_loop` (CPU-time estimate)
