;; Aphelion Protocol — WebAssembly Orbital & Deterministic Seed Kernel (WAT)
;; Assembled to binary Wasm via scripts/build_wasm.py -> src/engine/orbitalKernelBinary.ts
;; Executes natively inside WebAssembly.instantiate() with zero external dependencies.

(module
  ;; Compute softened N-body gravitational acceleration magnitude: mu / (r_sq + softening_sq)
  (func (export "grav_accel_mag") (param $mu f64) (param $r_sq f64) (param $soft_sq f64) (result f64)
    local.get $mu
    local.get $r_sq
    local.get $soft_sq
    f64.add
    f64.div
  )

  ;; Compute specific orbital energy (vis-viva): 0.5 * v_sq - mu / r
  (func (export "orbital_energy") (param $v_sq f64) (param $mu f64) (param $r f64) (result f64)
    f64.const 0.5
    local.get $v_sq
    f64.mul
    local.get $mu
    local.get $r
    f64.const 1.0e-6
    f64.max
    f64.div
    f64.sub
  )

  ;; Compute circular orbital velocity: sqrt(mu / max(r, 1.0))
  (func (export "circular_speed") (param $mu f64) (param $r f64) (result f64)
    local.get $mu
    local.get $r
    f64.const 1.0
    f64.max
    f64.div
    f64.sqrt
  )

  ;; Deterministic 32-bit SplitMix/Murmur-style sector hash mixer
  (func (export "hash_mix") (param $seed i32) (param $index i32) (result i32)
    local.get $seed
    local.get $index
    i32.const 0x9e3779b9
    i32.mul
    i32.add
    i32.const 0x85ebca6b
    i32.mul
    local.tee $seed
    local.get $seed
    i32.const 13
    i32.shr_u
    i32.xor
    i32.const 0xc2b2ae35
    i32.mul
    local.tee $seed
    local.get $seed
    i32.const 16
    i32.shr_u
    i32.xor
  )
)
