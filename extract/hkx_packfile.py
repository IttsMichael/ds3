"""
Minimal reader for Havok 2014 packfiles (hk_2014.1.0-r1, 64-bit, little-endian),
as used by the Dark Souls 3 behavior graph (c0000.behbnd.dcx -> c0000.hkx).

A packfile has three sections: __classnames__ (class name strings), __types__
(empty here) and __data__ (all objects). The data section ends with fixup
tables: local fixups (pointer inside the section -> target offset), global
fixups (pointer -> object in a section) and virtual fixups (object offset ->
class name). We only resolve these; class field layouts are read by callers.

Format: Havok packfile layout as documented by the community (e.g. the
HKX2/hkxpack projects); written from scratch here.
"""

import struct
from dataclasses import dataclass


@dataclass
class Packfile:
    data: bytes                 # the __data__ section (offsets below are relative to it)
    objects: dict[int, str]     # object offset -> class name
    pointers: dict[int, int]    # pointer location -> target offset (local + global fixups)

    def ptr(self, off: int) -> int | None:
        return self.pointers.get(off)

    def u8(self, off): return self.data[off]
    def i8(self, off): return struct.unpack_from("<b", self.data, off)[0]
    def i16(self, off): return struct.unpack_from("<h", self.data, off)[0]
    def i32(self, off): return struct.unpack_from("<i", self.data, off)[0]
    def u32(self, off): return struct.unpack_from("<I", self.data, off)[0]
    def f32(self, off): return struct.unpack_from("<f", self.data, off)[0]

    def cstr(self, off: int) -> str | None:
        """String pointer field (hkStringPtr) at `off`."""
        t = self.ptr(off)
        if t is None:
            return None
        return self.data[t:self.data.index(b"\0", t)].decode("ascii", "replace")

    def array(self, off: int) -> tuple[int | None, int]:
        """hkArray at `off`: (data offset, element count)."""
        return self.ptr(off), self.i32(off + 8)


def _section(raw: bytes, header_off: int) -> tuple[int, list[int]]:
    vals = struct.unpack_from("<7I", raw, header_off + 20)
    return vals[0], list(vals[1:])


def read_packfile(raw: bytes) -> Packfile:
    assert raw[:8] == bytes.fromhex("57e0e05710c0c010"), "not a Havok packfile"
    assert raw[0x28:0x36] == b"hk_2014.1.0-r1", raw[0x28:0x40]
    assert raw[0x10] == 8 and raw[0x11] == 1, "expected 64-bit little-endian"
    sections = {}
    for i in range(3):
        h = 0x40 + i * 0x40
        name = raw[h:h + 19].split(b"\0")[0].decode()
        sections[name] = (i, *_section(raw, h))

    _, cn_start, _ = sections["__classnames__"]
    data_index, start, (local, glob, virt, exports, imports, end) = sections["__data__"]
    data = raw[start:start + local]

    pointers = {}
    for p in range(start + local, start + glob, 8):
        src, dst = struct.unpack_from("<II", raw, p)
        if src != 0xFFFFFFFF:
            pointers[src] = dst
    for p in range(start + glob, start + virt, 12):
        src, sec, dst = struct.unpack_from("<III", raw, p)
        if src != 0xFFFFFFFF:
            assert sec == data_index, "pointer into another section"
            pointers[src] = dst
    objects = {}
    for p in range(start + virt, start + exports, 12):
        src, sec, name_off = struct.unpack_from("<III", raw, p)
        if src != 0xFFFFFFFF:
            n = cn_start + name_off
            objects[src] = raw[n:raw.index(b"\0", n)].decode()
    return Packfile(data, objects, pointers)
