#!/usr/bin/env python3
"""
Aphelion Protocol — Polyglot Build Tool (Python 3)
1. Encodes src/engine/orbital_kernel.wat into a standards-compliant WebAssembly v1 binary.
2. Emits src/engine/orbitalKernelBinary.ts for zero-404 offline WebAssembly.instantiate().
3. Validates src/data/catalog.json schema integrity.
"""
import json
import os
import struct
import sys

def uleb128(n: int) -> bytes:
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            break
    return bytes(out)

def sleb128(n: int) -> bytes:
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if (n == 0 and (b & 0x40) == 0) or (n == -1 and (b & 0x40) != 0):
            out.append(b)
            break
        out.append(b | 0x80)
    return bytes(out)

def vec(items: list[bytes]) -> bytes:
    return uleb128(len(items)) + b"".join(items)

def section(sec_id: int, payload: bytes) -> bytes:
    return bytes([sec_id]) + uleb128(len(payload)) + payload

def encode_name(s: str) -> bytes:
    b = s.encode("utf-8")
    return uleb128(len(b)) + b

def f64_const(val: float) -> bytes:
    return b"\x44" + struct.pack("<d", val)

def i32_const(val: int) -> bytes:
    # signed 32-bit interpretation for LEB128
    if val >= 0x80000000:
        val -= 0x100000000
    return b"\x41" + sleb128(val)

def build_orbital_wasm() -> bytes:
    I32 = 0x7F
    F64 = 0x7C
    FUNC = 0x60

    # Type section (section 1)
    t_fff_f = bytes([FUNC]) + vec([bytes([F64]), bytes([F64]), bytes([F64])]) + vec([bytes([F64])])
    t_ff_f  = bytes([FUNC]) + vec([bytes([F64]), bytes([F64])]) + vec([bytes([F64])])
    t_ii_i  = bytes([FUNC]) + vec([bytes([I32]), bytes([I32])]) + vec([bytes([I32])])
    type_sec = section(1, vec([t_fff_f, t_ff_f, t_ii_i]))

    # Function section (section 3): maps func index -> type index
    func_sec = section(3, vec([
        uleb128(0),  # 0: grav_accel_mag(f64, f64, f64) -> f64
        uleb128(0),  # 1: orbital_energy(f64, f64, f64) -> f64
        uleb128(1),  # 2: circular_speed(f64, f64) -> f64
        uleb128(2),  # 3: hash_mix(i32, i32) -> i32
    ]))

    # Export section (section 7)
    exp_sec = section(7, vec([
        encode_name("grav_accel_mag") + b"\x00" + uleb128(0),
        encode_name("orbital_energy") + b"\x00" + uleb128(1),
        encode_name("circular_speed") + b"\x00" + uleb128(2),
        encode_name("hash_mix") + b"\x00" + uleb128(3),
    ]))

    # Code section (section 10)
    # 0: grav_accel_mag(mu, r_sq, soft_sq) = mu / (r_sq + soft_sq)
    body0 = (
        b"\x00"  # 0 local decls
        + b"\x20\x00"  # local.get 0 ($mu)
        + b"\x20\x01"  # local.get 1 ($r_sq)
        + b"\x20\x02"  # local.get 2 ($soft_sq)
        + b"\xa0"      # f64.add
        + b"\xa3"      # f64.div
        + b"\x0b"      # end
    )

    # 1: orbital_energy(v_sq, mu, r) = 0.5 * v_sq - mu / max(r, 1e-6)
    body1 = (
        b"\x00"
        + f64_const(0.5)
        + b"\x20\x00"  # v_sq
        + b"\xa2"      # f64.mul
        + b"\x20\x01"  # mu
        + b"\x20\x02"  # r
        + f64_const(1e-6)
        + b"\xa5"      # f64.max
        + b"\xa3"      # f64.div
        + b"\xa1"      # f64.sub
        + b"\x0b"
    )

    # 2: circular_speed(mu, r) = sqrt(mu / max(r, 1.0))
    body2 = (
        b"\x00"
        + b"\x20\x00"  # mu
        + b"\x20\x01"  # r
        + f64_const(1.0)
        + b"\xa5"      # f64.max
        + b"\xa3"      # f64.div
        + b"\x9f"      # f64.sqrt
        + b"\x0b"
    )

    # 3: hash_mix(seed, index)
    body3 = (
        b"\x00"
        + b"\x20\x00"             # local.get seed
        + b"\x20\x01"             # local.get index
        + i32_const(0x9E3779B9)
        + b"\x6c"                 # i32.mul
        + b"\x6a"                 # i32.add
        + i32_const(0x85EBCA6B)
        + b"\x6c"                 # i32.mul
        + b"\x22\x00"             # local.tee seed
        + b"\x20\x00"             # local.get seed
        + i32_const(13)
        + b"\x76"                 # i32.shr_u
        + b"\x73"                 # i32.xor
        + i32_const(0xC2B2AE35)
        + b"\x6c"                 # i32.mul
        + b"\x22\x00"             # local.tee seed
        + b"\x20\x00"             # local.get seed
        + i32_const(16)
        + b"\x76"                 # i32.shr_u
        + b"\x73"                 # i32.xor
        + b"\x0b"
    )

    code_sec = section(10, vec([
        uleb128(len(body0)) + body0,
        uleb128(len(body1)) + body1,
        uleb128(len(body2)) + body2,
        uleb128(len(body3)) + body3,
    ]))

    wasm = b"\x00asm\x01\x00\x00\x00" + type_sec + func_sec + exp_sec + code_sec
    return wasm

def validate_catalog(path: str) -> dict:
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    required_keys = [
        "shipModules",
        "shipBlueprint",
        "characterAugments",
        "townshipModules",
        "marketItems",
        "emergentArcs",
        "crewSpecialists",
    ]
    for k in required_keys:
        if k not in data:
            raise ValueError(f"Missing required catalog key: {k}")
    return data

def main() -> int:
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    wasm_bytes = build_orbital_wasm()

    os.makedirs(os.path.join(root, "public", "wasm"), exist_ok=True)
    wasm_path = os.path.join(root, "public", "wasm", "orbital_kernel.wasm")
    with open(wasm_path, "wb") as f:
        f.write(wasm_bytes)

    byte_list = ", ".join(str(b) for b in wasm_bytes)
    ts_path = os.path.join(root, "src", "engine", "orbitalKernelBinary.ts")
    with open(ts_path, "w", encoding="utf-8") as f:
        f.write(
            "// Auto-generated by scripts/build_wasm.py from src/engine/orbital_kernel.wat\n"
            "// Do not edit manually. Re-run: python3 scripts/build_wasm.py\n"
            f"export const ORBITAL_WASM_BYTE_LENGTH = {len(wasm_bytes)};\n"
            f"export const ORBITAL_WASM_BYTES = new Uint8Array([{byte_list}]);\n"
        )

    catalog = validate_catalog(os.path.join(root, "src", "data", "catalog.json"))
    print(
        f"[build_wasm.py] Assembled orbital_kernel.wasm ({len(wasm_bytes)} bytes) "
        f"& validated catalog ({len(catalog['shipModules'])} modules, "
        f"{len(catalog['emergentArcs'])} arcs, {len(catalog['marketItems'])} items)."
    )
    return 0

if __name__ == "__main__":
    sys.exit(main())
