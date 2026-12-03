import { md5 } from './md5';

/**
 * DS3 PC save (.sl2): a BND4 container of 12 entries (USER_DATA000-009 characters,
 * 010 system data with the load-screen summaries, 011 unknown). Each entry is
 * [MD5 of the rest][AES-128-CBC IV][encrypted data]; the plain data is PKCS#7 padded.
 * Sources: the layout and key as used by jtesta/souls_givifier and
 * alfizari/Dark-Souls-3-Save-Editor-PS4-PC (pc.py); checked on the owner's save:
 * every entry decrypts with valid padding and a matching MD5.
 */
const KEY = new Uint8Array([0xfd, 0x46, 0x4d, 0x69, 0x5e, 0x69, 0xa3, 0x9a, 0x10, 0xe3, 0x19, 0xa7, 0xac, 0xe8, 0xb7, 0xfa]);
const HEADER = 64;
const ENTRY_HEADER = 32;

export interface Sl2Entry {
  index: number;
  name: string;
  offset: number;
  size: number;
  checksumOk: boolean;
}

export function parseSl2(file: Uint8Array): Sl2Entry[] {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (file.length < HEADER || String.fromCharCode(...file.subarray(0, 4)) !== 'BND4') throw new Error('Not a Dark Souls III save file (no BND4 header).');
  const count = v.getInt32(12, true);
  if (count < 11 || count > 64 || HEADER + count * ENTRY_HEADER > file.length) throw new Error(`Unexpected entry count ${count}.`);
  const entries: Sl2Entry[] = [];
  for (let i = 0; i < count; i++) {
    const p = HEADER + i * ENTRY_HEADER;
    if (v.getUint32(p, true) !== 0x50 || v.getInt32(p + 4, true) !== -1) throw new Error(`Entry ${i}: unexpected header.`);
    const size = Number(v.getBigInt64(p + 8, true));
    const offset = v.getInt32(p + 16, true);
    const nameOffset = v.getInt32(p + 20, true);
    if (size < 48 || (size - 32) % 16 || offset < 0 || offset + size > file.length || nameOffset < 0 || nameOffset >= file.length) {
      throw new Error(`Entry ${i}: size or offset out of range.`);
    }
    let name = '';
    for (let o = nameOffset; o + 1 < file.length && v.getUint16(o, true); o += 2) name += String.fromCharCode(v.getUint16(o, true));
    const blob = file.subarray(offset, offset + size);
    entries.push({ index: i, name, offset, size, checksumOk: equal(md5(blob.subarray(16)), blob.subarray(0, 16)) });
  }
  return entries;
}

const key = (usage: KeyUsage) => crypto.subtle.importKey('raw', KEY, 'AES-CBC', false, [usage]);

/** Plain entry data (padding removed). Throws when the padding is invalid. */
export async function decryptEntry(file: Uint8Array, e: Sl2Entry): Promise<Uint8Array<ArrayBuffer>> {
  const blob = file.subarray(e.offset, e.offset + e.size);
  const plain = await crypto.subtle.decrypt({ name: 'AES-CBC', iv: blob.slice(16, 32) }, await key('decrypt'), blob.slice(32));
  return new Uint8Array(plain);
}

/** The stored entry for plain data: checksum, IV, encrypted data. */
export async function encryptEntry(plain: Uint8Array<ArrayBuffer>, iv: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const enc = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, await key('encrypt'), plain));
  const out = new Uint8Array(32 + enc.length);
  out.set(iv, 16);
  out.set(enc, 32);
  out.set(md5(out.subarray(16)), 0);
  return out;
}

/** A copy of the file with some entries replaced, each re-encrypted with its own IV and a new checksum. */
export async function replaceEntries(file: Uint8Array, changes: { entry: Sl2Entry; plain: Uint8Array<ArrayBuffer> }[]): Promise<Uint8Array<ArrayBuffer>> {
  const out = file.slice();
  for (const { entry, plain } of changes) {
    const blob = await encryptEntry(plain, entryIv(file, entry));
    if (blob.length !== entry.size) throw new Error(`Entry ${entry.index}: size changed (${blob.length}, was ${entry.size}).`);
    out.set(blob, entry.offset);
  }
  return out;
}

export const entryIv = (file: Uint8Array, e: Sl2Entry) => file.slice(e.offset + 16, e.offset + 32);

function equal(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}
