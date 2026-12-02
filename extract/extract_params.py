#!/usr/bin/env python3
"""
Extract param tables from Dark Souls 3 regulation file (Data0.bdt).

Reads the encrypted regulation file, decrypts (AES-128-CBC), decompresses
(DCX/zlib), unpacks the BND4 archive, and parses PARAM tables using
Paramdex XML field definitions.

Binary format approach based on heyobi/ds3-frame-dps (MIT license).
Field definitions from soulsmods/Paramdex (used as schema reference only).

Usage:
    python extract/extract_params.py <game_dir> <paramdex_dir>

Example:
    python extract/extract_params.py \\
        "~/.steam/steam/steamapps/common/DARK SOULS III/Game" \\
        ~/Paramdex
"""

import json
import os
import struct
import sys
import xml.etree.ElementTree as ET
import zlib
from pathlib import Path

try:
    from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
    def aes_cbc_decrypt(key: bytes, iv: bytes, data: bytes) -> bytes:
        cipher = Cipher(algorithms.AES(key), modes.CBC(iv))
        decryptor = cipher.decryptor()
        return decryptor.update(data) + decryptor.finalize()
except ImportError:
    # Fallback: PyCryptodome
    from Crypto.Cipher import AES
    def aes_cbc_decrypt(key: bytes, iv: bytes, data: bytes) -> bytes:
        cipher = AES.new(key, AES.MODE_CBC, iv)
        return cipher.decrypt(data)


AES_KEY = b"ds3#jn/8_7(rsY9pg55GFN7VFL#+3n/)"

# Param tables we need for the damage calculator and wiki
TABLES_TO_EXTRACT = [
    "EquipParamWeapon",
    "ReinforceParamWeapon",
    "CalcCorrectGraph",
    "AttackElementCorrectParam",
    "SpEffectParam",
    "EquipParamAccessory",
    "BehaviorParam_PC",
    "AtkParam_Pc",
    "NpcParam",
    "CharaInitParam",
    "Magic",
    "EquipParamGoods",
    "EquipParamProtector",
]

# Mapping from BND4 file basename to Paramdex XML def name
PARAM_TYPE_MAP = {
    "EquipParamWeapon": "EQUIP_PARAM_WEAPON_ST",
    "ReinforceParamWeapon": "REINFORCE_PARAM_WEAPON_ST",
    "CalcCorrectGraph": "CACL_CORRECT_GRAPH_ST",
    "AttackElementCorrectParam": "ATTACK_ELEMENT_CORRECT_PARAM_ST",
    "SpEffectParam": "SP_EFFECT_PARAM_ST",
    "EquipParamAccessory": "EQUIP_PARAM_ACCESSORY_ST",
    "BehaviorParam_PC": "BEHAVIOR_PARAM_ST",
    "AtkParam_Pc": "ATK_PARAM_ST",
    "NpcParam": "NPC_PARAM_ST",
    "CharaInitParam": "CHARACTER_INIT_PARAM",
    "Magic": "MAGIC_PARAM_ST",
    "EquipParamGoods": "EQUIP_PARAM_GOODS_ST",
    "EquipParamProtector": "EQUIP_PARAM_PROTECTOR_ST",
}


def decrypt_regulation(path: Path) -> bytes:
    """Decrypt the regulation file (Data0.bdt)."""
    raw = path.read_bytes()
    iv = raw[:16]
    body = raw[16:]
    # Truncate to 16-byte boundary
    body = body[: len(body) // 16 * 16]
    return aes_cbc_decrypt(AES_KEY, iv, body)


def decompress_dcx(data: bytes) -> bytes:
    """Decompress DCX (DEFLATE) data."""
    if data[:4] != b"DCX\0":
        return data
    fmt = data[0x28:0x2C]
    if fmt != b"DFLT":
        raise ValueError(f"Unsupported DCX compression: {fmt!r}")
    # Find DCA marker
    dca_pos = data.index(b"DCA\0")
    header_len = struct.unpack_from(">i", data, dca_pos + 4)[0]
    compressed = data[dca_pos + header_len:]
    return zlib.decompress(compressed)


def parse_bnd4(data: bytes) -> dict[str, bytes]:
    """Parse a BND4 archive into a dict of {name: file_data}."""
    assert data[:4] == b"BND4", f"Not a BND4 archive: {data[:4]!r}"

    big_endian = data[0x09] != 0
    bit_big = data[0x0A] == 0
    e = ">" if big_endian else "<"

    file_count = struct.unpack_from(f"{e}i", data, 0x0C)[0]
    hdr_size = struct.unpack_from(f"{e}q", data, 0x20)[0]
    unicode_names = data[0x30] != 0
    fmt_byte = data[0x31]

    # Correct bit order if needed
    if not bit_big:
        fmt_byte = int(f"{fmt_byte:08b}"[::-1], 2)

    has_ids = bool(fmt_byte & 0x02)
    has_names1 = bool(fmt_byte & 0x04)
    has_names2 = bool(fmt_byte & 0x08)
    long_offsets = bool(fmt_byte & 0x10)
    has_comp = bool(fmt_byte & 0x20)

    files = {}
    for k in range(file_count):
        base = 0x40 + k * hdr_size
        pos = base + 8  # skip flags + padding

        comp_size = struct.unpack_from(f"{e}q", data, pos)[0]
        pos += 8

        if has_comp:
            pos += 8  # skip uncompressed size

        if long_offsets:
            data_offset = struct.unpack_from(f"{e}q", data, pos)[0]
            pos += 8
        else:
            data_offset = struct.unpack_from(f"{e}I", data, pos)[0]
            pos += 4

        if has_ids:
            pos += 4  # skip file ID

        name = None
        if has_names1 or has_names2:
            name_offset = struct.unpack_from(f"{e}I", data, pos)[0]
            if unicode_names:
                end = data.index(b"\x00\x00", name_offset)
                # Align to even boundary for UTF-16
                if (end - name_offset) % 2 != 0:
                    end += 1
                name = data[name_offset:end].decode("utf-16-le").rstrip("\x00")
            else:
                end = data.index(b"\x00", name_offset)
                name = data[name_offset:end].decode("shift-jis")

        if name is not None:
            # Extract basename without extension
            basename = name.rsplit("\\", 1)[-1].rsplit("/", 1)[-1]
            if basename.endswith(".param"):
                basename = basename[:-6]
            file_data = data[data_offset: data_offset + comp_size]
            files[basename] = file_data

    return files


import re

def parse_paramdex_xml(xml_path: Path) -> list[dict]:
    """Parse a Paramdex XML field definition file.

    The Def attribute format is: "type name[:bitsize][arraylen] [= default]"
    Examples:
        "s32 behaviorVariationId = 4800"
        "f32 weight"
        "u8 rightHandEquipable:1 = 1"
        "dummy8 pad1[38]"
    """
    tree = ET.parse(xml_path)
    root = tree.getroot()
    fields = []

    # Pattern: type name[:bits][[arraylen]] [[ENUM]] [= default]
    # Name can be a word or hex like 0x00
    # [N] is array notation; [NAME] is enum annotation (ignored)
    pattern = re.compile(
        r'^(\w+)\s+'           # type
        r'([^\s:\[=]+(?: [^\s:\[=]+)*)'  # name: may contain spaces ("Blowing Correction") or "&" ("HP&MP_RestoreId0")
        r'(?::(\d+))?'         # optional :bitsize
        r'(?:\[(\d+)\])?'     # optional [arraylen] (digits only)
        r'(?:\s+\[[A-Za-z_]\w*\])?' # optional [ENUM] annotation (ignored)
        r'(?:\s*=\s*(.+))?$'  # optional = default
    )

    name_counts: dict[str, int] = {}
    for field_elem in root.iter("Field"):
        def_str = field_elem.get("Def", "").strip()
        m = pattern.match(def_str)
        if not m:
            # a skipped field would shift every later field to the wrong offset
            raise ValueError(f"{xml_path.name}: cannot parse field {def_str!r}")
        ftype, fname, bits, arrlen, default = m.groups()
        # Make duplicate names unique by appending _N
        if fname in name_counts:
            name_counts[fname] += 1
            unique_name = f"{fname}_{name_counts[fname]}"
        else:
            name_counts[fname] = 0
            unique_name = fname
        fields.append({
            "name": unique_name,
            "type": ftype,
            "bit_size": int(bits) if bits else -1,
            "array_length": int(arrlen) if arrlen else 1,
        })

    return fields


TYPE_FORMATS = {
    "s8": ("b", 1),
    "u8": ("B", 1),
    "s16": ("h", 2),
    "u16": ("H", 2),
    "s32": ("i", 4),
    "u32": ("I", 4),
    "f32": ("f", 4),
    "f64": ("d", 8),
    "s64": ("q", 8),
    "u64": ("Q", 8),
    "angle32": ("f", 4),
    "b8": ("B", 1),
    "b32": ("I", 4),
}


def parse_param_rows(param_data: bytes, fields: list[dict]) -> dict[int, dict]:
    """Parse PARAM file rows using field definitions."""
    if len(param_data) < 0x30:
        return {}

    row_count = struct.unpack_from("<H", param_data, 0x0A)[0]
    f2d = param_data[0x2D] if len(param_data) > 0x2D else 0

    # Determine row index format and offset
    if f2d & 4:
        idx_start = 0x40
        idx_entry_size = 24
        idx_fmt = "wide"
    elif (f2d & 3) == 3:
        idx_start = 0x40
        idx_entry_size = 12
        idx_fmt = "narrow40"
    else:
        idx_start = 0x30
        idx_entry_size = 12
        idx_fmt = "narrow30"

    # Read row index
    rows_index = []
    for i in range(row_count):
        pos = idx_start + i * idx_entry_size
        if idx_fmt == "wide":
            row_id = struct.unpack_from("<i", param_data, pos)[0]
            data_offset = struct.unpack_from("<q", param_data, pos + 8)[0]
        else:
            row_id = struct.unpack_from("<i", param_data, pos)[0]
            data_offset = struct.unpack_from("<I", param_data, pos + 4)[0]
        rows_index.append((row_id, data_offset))

    # Parse each row using field defs
    result = {}
    for row_id, data_offset in rows_index:
        row = {}
        pos = data_offset
        bit_pos = 0       # current bit offset within a bitfield container
        bit_container_type = None  # type of the current bitfield container

        for field in fields:
            fname = field["name"]
            ftype = field["type"]
            bit_size = field["bit_size"]
            array_len = field["array_length"]

            is_bitfield = bit_size > 0

            # If we were in a bitfield and this field is NOT a bitfield
            # (or is a different container type), flush the bitfield container
            if bit_pos > 0 and (not is_bitfield or ftype != bit_container_type):
                if bit_container_type and bit_container_type in TYPE_FORMATS:
                    pos += TYPE_FORMATS[bit_container_type][1]
                bit_pos = 0
                bit_container_type = None

            # Handle dummy/padding
            if ftype == "dummy8":
                pos += array_len
                bit_pos = 0
                bit_container_type = None
                continue

            # Handle fixed strings
            if ftype == "fixstr":
                size = array_len
                if pos + size <= len(param_data):
                    raw = param_data[pos: pos + size]
                    val = raw.split(b"\x00", 1)[0].decode("ascii", errors="replace")
                    row[fname] = val
                pos += size
                continue

            if ftype == "fixstrW":
                size = array_len * 2
                if pos + size <= len(param_data):
                    raw = param_data[pos: pos + size]
                    val = raw.split(b"\x00\x00", 1)[0].decode("utf-16-le", errors="replace")
                    row[fname] = val
                pos += size
                continue

            # Bitfield handling
            if is_bitfield and ftype in TYPE_FORMATS:
                fmt_char, byte_size = TYPE_FORMATS[ftype]
                bit_container_type = ftype
                if pos + byte_size <= len(param_data):
                    container_val = struct.unpack_from(f"<{fmt_char}", param_data, pos)[0]
                    mask = (1 << bit_size) - 1
                    val = (container_val >> bit_pos) & mask
                    row[fname] = val
                bit_pos += bit_size
                if bit_pos >= byte_size * 8:
                    pos += byte_size
                    bit_pos = 0
                    bit_container_type = None
                continue

            if ftype not in TYPE_FORMATS:
                continue

            fmt_char, byte_size = TYPE_FORMATS[ftype]

            if array_len > 1:
                vals = []
                for _ in range(array_len):
                    if pos + byte_size <= len(param_data):
                        val = struct.unpack_from(f"<{fmt_char}", param_data, pos)[0]
                        vals.append(val)
                    pos += byte_size
                row[fname] = vals
            else:
                if pos + byte_size <= len(param_data):
                    val = struct.unpack_from(f"<{fmt_char}", param_data, pos)[0]
                    if ftype in ("f32", "f64", "angle32"):
                        val = round(val, 6)
                    row[fname] = val
                pos += byte_size

        result[row_id] = row

    return result


def main():
    if len(sys.argv) < 3:
        print("Usage: python extract/extract_params.py <game_dir> <paramdex_dir>")
        print()
        print("Example:")
        print('    python extract/extract_params.py '
              '"~/.steam/steam/steamapps/common/DARK SOULS III/Game" '
              '~/Paramdex')
        sys.exit(1)

    game_dir = Path(sys.argv[1]).expanduser()
    paramdex_dir = Path(sys.argv[2]).expanduser()

    reg_path = game_dir / "Data0.bdt"
    if not reg_path.exists():
        print(f"Error: {reg_path} not found")
        sys.exit(1)

    defs_dir = paramdex_dir / "DS3" / "Defs"
    if not defs_dir.exists():
        print(f"Error: Paramdex defs not found at {defs_dir}")
        sys.exit(1)

    # Output directory
    out_dir = Path(__file__).parent.parent / "data" / "raw"
    out_dir.mkdir(parents=True, exist_ok=True)

    print("Decrypting regulation file...")
    decrypted = decrypt_regulation(reg_path)

    print("Decompressing DCX...")
    decompressed = decompress_dcx(decrypted)

    print("Parsing BND4 archive...")
    param_files = parse_bnd4(decompressed)
    print(f"  Found {len(param_files)} param files")
    # Print all param names for debugging
    for name in sorted(param_files.keys()):
        print(f"    {name}")

    for table_name in TABLES_TO_EXTRACT:
        if table_name not in param_files:
            print(f"  WARNING: {table_name} not found in archive")
            continue

        type_name = PARAM_TYPE_MAP[table_name]
        xml_path = defs_dir / f"{type_name}.xml"
        if not xml_path.exists():
            print(f"  WARNING: {xml_path} not found")
            continue

        print(f"  Extracting {table_name}...")
        fields = parse_paramdex_xml(xml_path)
        rows = parse_param_rows(param_files[table_name], fields)
        print(f"    {len(rows)} rows")

        out_path = out_dir / f"{table_name}.json"
        with open(out_path, "w") as f:
            json.dump(rows, f, indent=2, ensure_ascii=False)
        print(f"    Wrote {out_path}")

    print("Done!")


if __name__ == "__main__":
    main()
