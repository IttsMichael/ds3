#!/usr/bin/env python3
"""
Extract player attack timings from the Dark Souls 3 animation file (c0000.anibnd.dcx).

The file lives in the encrypted game archives (Data1-5.bdt, DLC1-2.bdt). Their
headers (.bhd) are RSA-encrypted with public keys (the same ones UXM uses), the
files inside partly AES-encrypted with keys stored in the header. Read-only:
nothing is written to the game folder.

From each TAE animation we keep, in frames at 60 fps:
  - AttackBehavior events (type 1): hitbox windows with their behavior judge id
  - ChrActionFlag events (type 0) that open the next attack: flag 4 "Cancel - RH
    Attack", 16 "Cancel - LH Attack", 115 "AnimCancelEnd_R1_LightKick" (next R1
    only) and 116 "AnimCancelEnd_R2_HeavyKick" (next R2 only). Flag names from
    the DSAnimStudio TAE template (TAE.Template.DS3.xml).
  - ActivateJumpTableEarly events (type 300): the same cancels opened early
  - the start of the R2 charge window (event type 67)
  - the reference to another animation, when this one only imports one

Ported from heyobi/ds3-frame-dps (tools/ds3_frames.py), MIT license: see
extract/LICENSE-ds3-frame-dps.txt.

Usage:
    python extract/extract_frames.py <game_dir>
"""

import json
import os
import struct
import sys
from pathlib import Path

from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

from extract_params import decompress_dcx

# Public RSA keys of the archive headers (from heyobi/ds3-frame-dps, originally UXM)
KEYS = {
    'Data1': '-----BEGIN RSA PUBLIC KEY-----\nMIIBCwKCAQEA05hqyboW/qZaJ3GBIABFVt1X1aa0/sKINklvpkTRC+5Ytbxvp18L\nM1gN6gjTgSJiPUgdlaMbptVa66MzvilEk60aHyVVEhtFWy+HzUZ3xRQm6r/2qsK3\n8wXndgEU5JIT2jrBXZcZfYDCkUkjsGVkYqjBNKfp+c5jlnNwbieUihWTSEO+DA8n\naaCCzZD3e7rKhDQyLCkpdsGmuqBvl02Ou7QeehbPPno78mOYs2XkP6NGqbFFGQwa\nswyyyXlQ23N15ZaFGRRR0xYjrX4LSe6OJ8Mx/Zkec0o7L28CgwCTmcD2wO8TEATE\nAUbbV+1Su9uq2+wQxgnsAp+xzhn9og9hmwIEC35bSQ==\n-----END RSA PUBLIC KEY-----',
    'Data2': '-----BEGIN RSA PUBLIC KEY-----\nMIIBCwKCAQEAvCZAK9UfPdk5JaTlG7n1r0LSVzIan3h0BSLaMXQHOwO7tTGpvtdX\nm2ZLY9y8SVmOxWTQqRq14aVGLTKDyH87hPuKd47Y0E5K5erTqBbXW6AD4El1eir2\nVJz/pwHt73FVziOlAnao1A5MsAylZ9B5QJyzHJQG+LxzMzmWScyeXlQLOKudfiIG\n0qFw/xhRMLNAI+iypkzO5NKblYIySUV5Dx7649XdsZ5UIwJUhxONsKuGS+MbeTFB\nmTMehtNj5EwPxGdT4CBPAWdeyPhpoHJHCbgrtnN9akwQmpwdBBxT/sTD16Adn9B+\nTxuGDQQALed4S4KvM+fadx27pQz8pP9VLwIEL67iCQ==\n-----END RSA PUBLIC KEY-----',
    'Data3': '-----BEGIN RSA PUBLIC KEY-----\nMIIBCwKCAQEAqLytWD20TSXPeAA1RGDwPW18nJwe2rBX+0HPtdzFmQc/KmQlWrP+\n94k6KClK5f7m0xUHwT8+yFGLxPdRvUPyOhBEnRA6tkObVDSxij5y0Jh4h4ilAO73\nI8VMcmscS71UKkck4444+eR4vVd+SPlzIu8VgqLefvEn/sX/pAevDp7w+gD0NgvO\ne9U6iWEXKwTOPB97X+Y2uB03gSSognmV8h2dtUFJ4Ryn5jrpWmsuUbdvGp0CWBKH\nCFruNXnfsG0hlf9LqbVmEzbFl/MhjBmbVjjtelorZsoLPK+OiPTHW5EcwwnPh1vH\nFFGM7qRMc0yvHqJnniEWDsSz8Bvg+GxpgQIEC8XNVw==\n-----END RSA PUBLIC KEY-----',
    'Data4': '-----BEGIN RSA PUBLIC KEY-----\nMIIBCwKCAQEArfUaZWjYAUaZ0q+5znpX55GeyepawCZ5NnsMjIW9CA3vrOgUGRkh\n6aAU9frlafQ81LQMRgAznOnQGE7K3ChfySDpq6b47SKm4bWPqd7Ulh2DTxIgi6QP\nqm4UUJL2dkLaCnuoya/pGMOOvhT1LD/0CKo/iKwfBcYf/OAnwSnxMRC3SNRugyvF\nylCet9DEdL5L8uBEa4sV4U288ZxZSZLg2tB10xy5SHAsm1VNP4Eqw5iJbqHEDKZW\nn2LJP5t5wpEJvV2ACiA4U5fyjQLDzRwtCKzeK7yFkKiZI95JJhU/3DnVvssjIxku\ngYZkS9D3k9m+tkNe0VVrd4mBEmqVxg+V9wIEL6Y6tw==\n-----END RSA PUBLIC KEY-----',
    'Data5': '-----BEGIN RSA PUBLIC KEY-----\nMIIBCwKCAQEAvKTlU3nka4nQesRnYg1NWovCCTLhEBAnjmXwI69lFYfc4lvZsTrQ\nE0Y25PtoP0ZddA3nzflJNz1rBwAkqfBRGTeeTCAyoNp/iel3EAkid/pKOt3JEkHx\nrojRuWYSQ0EQawcBbzCfdLEjizmREepRKHIUSDWgu0HTmwSFHHeCFbpBA1h99L2X\nizH5XFTOu0UIcUmBLsK6DYsIj5QGrWaxwwXcTJN/X+/syJ/TbQK9W/TCGaGiirGM\n1u2wvZXSZ7uVM3CHwgNhAMiqLvqORygcDeNqxgq+dXDTxka43j7iPJWdHs8b25fy\naH3kbUxKlDGaEENNNyZQcQrgz8Q76jIE0QIEFUsz9w==\n-----END RSA PUBLIC KEY-----',
    'DLC1': '-----BEGIN RSA PUBLIC KEY-----\nMIIBCwKCAQEAsCGM9dFwzaIOUIin3DXy7xrmI2otKGLZJQyKi5X3znKhSTywpcFc\nKoW6hgjeh4fJW24jhzwBosG6eAzDINm+K02pHCG8qZ/D/hIbu+ui0ENDKqrVyFhn\nQtX5/QJkVQtj8M4a0FIfdtE3wkxaKtP6IXWIy4DesSdGWONVWLfi2eq62A5ts5MF\nqMoSV3XjTYuCgXqZQ6eOE+NIBQRqpZxLNFSzbJwWXpAg2kBMkpy5+ywOByjmWzUw\njnIFl1T17R8DpTU/93ojx+/q1p+b1o5is5KcoP7QwjOqzjHJH8bTytzRbgmRcDMW\n3ahxgI070d45TMXK2YwRzI6/JbM1P29anQIEFezyYw==\n-----END RSA PUBLIC KEY-----',
    'DLC2': '-----BEGIN RSA PUBLIC KEY-----\nMIIBCwKCAQEAtCXU9a/GBMVoqtpQox9p0/5sWPaIvDp8avLFnIBhN7vkgTwulZHi\nu64vZAiUAdVeFX4F+Qtk+5ivK488Mu2CzAMJcz5RvyMQJtOQXuDDqzIv21Tr5zuu\nsswoErHxxP8TZNxkHm7Ram7Oqtn7LQnMTYxsBgZZ34yJkRtAmZnGoCu5YaUR5euk\n8lF75idi97ssczUNV212tLzIMa1YOV7sxOb7+gc0VTIqs3pa+OXLPI/bMfwUc/KN\njur5aLDDntQHGx5zuNtc78gMGwlmPqDhgTusKPO4VyKvoL0kITYvukoXJATaa1HI\nWVUjhLm+/uj8r8PNgolerDeS+8FM5Bpe9QIEHwCZLw==\n-----END RSA PUBLIC KEY-----',
}


ARCHIVES = ["DLC2", "DLC1", "Data5", "Data4", "Data3", "Data2", "Data1"]
FPS = 60
# Attack animations: 30000-39999 within each TAE (light, heavy, dual attack chains)
ANIM_RANGE = range(30000, 40000)
CANCEL_FLAGS = {4: "rh", 16: "lh", 115: "r1", 116: "r2", 117: "l1"}
# Event type 300 "ActivateJumpTableEarly": opens a cancel (jump table) early;
# how early depends on JudgeHowEarly (0 default, 1 equip load, 2 weapon weight
# rate, 4 always as early as possible). Event type 67 marks the R2 charge window
# in heavy-attack start animations. Names: DSAnimStudio TAE.Template.DS3.xml.
EARLY_EVENT = 300
CHARGE_EVENT = 67


def aes_ecb_decrypt(key: bytes, data: bytes) -> bytes:
    d = Cipher(algorithms.AES(key), modes.ECB()).decryptor()
    return d.update(data) + d.finalize()


def rsa_public_key(pem: str) -> tuple[int, int]:
    """Modulus and exponent of a PKCS#1 RSA public key."""
    import base64
    b = base64.b64decode("".join(l for l in pem.strip().splitlines() if "-----" not in l))

    def tlv(p):
        ln = b[p + 1]
        p += 2
        if ln & 0x80:
            k = ln & 0x7F
            ln = int.from_bytes(b[p:p + k], "big")
            p += k
        return p, ln

    p, _ = tlv(0)
    p, ln = tlv(p)
    n = int.from_bytes(b[p:p + ln], "big")
    p += ln
    p, ln = tlv(p)
    return n, int.from_bytes(b[p:p + ln], "big")


def rsa_decrypt(data: bytes, pem: str) -> bytes:
    n, e = rsa_public_key(pem)
    k = (n.bit_length() + 7) // 8
    out = bytearray()
    for i in range(0, len(data), k):
        out += pow(int.from_bytes(data[i:i + k], "big"), e, n).to_bytes(k - 1, "big")
    return bytes(out)


def path_hash(path: str) -> int:
    p = path.strip().replace("\\", "/").lower()
    if not p.startswith("/"):
        p = "/" + p
    h = 0
    for ch in p:
        h = (h * 37 + ord(ch)) & 0xFFFFFFFF
    return h


def bhd5_entries(bhd: bytes) -> dict:
    assert bhd[:4] == b"BHD5", bhd[:16]
    bucket_count, buckets_off = struct.unpack_from("<ii", bhd, 0x10)
    entries = {}
    for bi in range(bucket_count):
        cnt, off = struct.unpack_from("<ii", bhd, buckets_off + bi * 8)
        for j in range(cnt):
            h, padded, foff, _sha, aes_off, unpadded = struct.unpack_from("<IiqqqQ", bhd, off + j * 0x28)
            aes = None
            if aes_off:
                key = bhd[aes_off:aes_off + 16]
                rc = struct.unpack_from("<i", bhd, aes_off + 16)[0]
                aes = (key, [struct.unpack_from("<qq", bhd, aes_off + 20 + 16 * r) for r in range(rc)])
            entries[h] = (padded, foff, aes, unpadded)
    return entries


def read_archive_file(game_dir: Path, path: str) -> bytes:
    h = path_hash(path)
    for arc in ARCHIVES:
        bhd_path = game_dir / f"{arc}.bhd"
        if not bhd_path.exists():
            continue
        raw = bhd_path.read_bytes()
        bhd = raw if raw[:4] == b"BHD5" else rsa_decrypt(raw, KEYS[arc])
        entries = bhd5_entries(bhd)
        if h not in entries:
            continue
        padded, foff, aes, unpadded = entries[h]
        with open(game_dir / f"{arc}.bdt", "rb") as f:
            f.seek(foff)
            data = bytearray(f.read(padded))
        if aes:
            key, ranges = aes
            for s, e in ranges:
                if s != -1 and e != -1 and s != e:
                    data[s:e] = aes_ecb_decrypt(key, bytes(data[s:e]))
        print(f"  {path} found in {arc}")
        return bytes(data[:unpadded]) if unpadded > 0 else bytes(data)
    raise SystemExit(f"Not found in archives: {path}")


def bnd4_files(data: bytes) -> list[tuple[str, bytes]]:
    """All (name, data) in a BND4 archive. Our extract_params.parse_bnd4 keeps only
    one file per basename and drops unnamed ones; the anibnd needs every TAE."""
    assert data[:4] == b"BND4", data[:4]
    e = ">" if data[9] == 1 else "<"
    nfiles = struct.unpack_from(e + "i", data, 0x0C)[0]
    hdr_size = struct.unpack_from(e + "q", data, 0x20)[0]
    unicode = data[0x30] == 1
    raw = data[0x31]
    fmt = raw if (data[10] == 0 or (raw & 1 and not raw & 0x80)) else int(f"{raw:08b}"[::-1], 2)
    files = []
    for k in range(nfiles):
        p = 0x40 + k * hdr_size + 8
        size = struct.unpack_from(e + "q", data, p)[0]
        p += 8
        if fmt & 0x20:
            p += 8
        if fmt & 0x10:
            off = struct.unpack_from(e + "q", data, p)[0]
            p += 8
        else:
            off = struct.unpack_from(e + "I", data, p)[0]
            p += 4
        if fmt & 0x02:
            p += 4
        name = ""
        if fmt & 0x0C:
            no = struct.unpack_from(e + "I", data, p)[0]
            if unicode:
                end = no
                while data[end:end + 2] != b"\0\0":
                    end += 2
                name = data[no:end].decode("utf-16-le")
            else:
                name = data[no:data.index(b"\0", no)].decode("shift_jis", "replace")
        files.append((name, data[off:off + size]))
    return files


def parse_tae(t: bytes) -> tuple[int, dict]:
    """-> (internal tae id, {anim id: {hits, rh, lh, ref}}) for attack animations.
    hits: [start, end, attack type, behavior judge id]; rh/lh/r1/r2/l1: cancel
    frames; early: [start, end, jump table, judge]; charge: R2 charge window start;
    ref: imported animation (file * 1e6 + anim)."""
    assert t[:4] == b"TAE ", t[:4]
    tae_id, nanims, anims_off = struct.unpack_from("<iiq", t, 0x50)
    anims = {}
    for a in range(nanims):
        aid, aoff = struct.unpack_from("<qq", t, anims_off + a * 16)
        if aid % 1000000 not in ANIM_RANGE:
            continue
        ev_off, _grp, _times, file_off, nev = struct.unpack_from("<qqqqi", t, aoff)
        hits, cancels, early, charge = [], {name: [] for name in CANCEL_FLAGS.values()}, [], None
        for k in range(nev):
            s_off, e_off, d_off = struct.unpack_from("<qqq", t, ev_off + k * 24)
            start = round(struct.unpack_from("<f", t, s_off)[0] * FPS)
            end = round(struct.unpack_from("<f", t, e_off)[0] * FPS)
            etype = struct.unpack_from("<q", t, d_off)[0]
            if etype == 1:
                # AttackBehavior: attack type, (unknown), behavior judge id
                atk_type, _, judge = struct.unpack_from("<iii", t, d_off + 16)
                hits.append([start, end, atk_type, judge])
            elif etype == EARLY_EVENT:
                jump_table, judge = struct.unpack_from("<hh", t, d_off + 16)
                early.append([start, end, jump_table, judge])
            elif etype == CHARGE_EVENT and (charge is None or start < charge):
                charge = start
            elif etype == 0:
                flag = struct.unpack_from("<i", t, d_off + 16)[0]
                if flag in CANCEL_FLAGS:
                    cancels[CANCEL_FLAGS[flag]].append(start)
        ref_flag, _, _, imported, _ = struct.unpack_from("<qqqii", t, file_off)
        entry = {"hits": sorted(hits), **{k: sorted(v) for k, v in cancels.items()}, "early": sorted(early)}
        if charge is not None:
            entry["charge"] = charge
        if ref_flag == 1 and imported > 0:
            entry["ref"] = imported
        anims[aid % 1000000] = entry
    return tae_id, anims


def main():
    if len(sys.argv) < 2:
        print("Usage: python extract/extract_frames.py <game_dir>")
        sys.exit(1)
    game_dir = Path(sys.argv[1]).expanduser()
    print("Reading player animations...")
    ani = bnd4_files(decompress_dcx(read_archive_file(game_dir, "/chr/c0000.anibnd.dcx")))
    out = {}
    for name, data in ani:
        if name.lower().endswith(".tae") and data[:4] == b"TAE ":
            _, anims = parse_tae(data)
            # key: file number (a23.tae -> 23), the number animation references use
            number = int(name.replace("\\", "/").rsplit("/", 1)[-1][1:-4])
            if anims:
                out[str(number)] = {str(k): v for k, v in sorted(anims.items())}
    out_path = Path(__file__).parent.parent / "data" / "raw" / "TaeAttacks.json"
    with open(out_path, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"  {len(out)} TAEs with attack animations -> {out_path}")


if __name__ == "__main__":
    main()
