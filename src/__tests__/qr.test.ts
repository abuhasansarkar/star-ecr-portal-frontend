import { describe, it, expect } from "vitest";
import { addEccAndInterleave, alignmentPositions, dataCodewords, encodeQR, formatBits, renderQRSVG, rsRemainder, versionBits } from "@/utils/qr";

// ---------------------------------------------------------------------------
// Known answers from the QR specification (ISO/IEC 18004) and published examples
// ---------------------------------------------------------------------------

describe("QR encoder known answers", () => {
  it("format information for level M, masks 0-7", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(formatBits)).toEqual([0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0]);
  });

  it("version information for versions 7-10", () => {
    expect([7, 8, 9, 10].map(versionBits)).toEqual([0x07c94, 0x085bc, 0x09a99, 0x0a4d3]);
  });

  it("Reed-Solomon codewords for HELLO WORLD 1-M", () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(rsRemainder(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });

  it("data capacity at level M", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(dataCodewords)).toEqual([16, 28, 44, 64, 86, 108, 124, 154, 182, 216]);
    expect(dataCodewords(40)).toBe(2334); // 2331 bytes of text after the mode and length header
  });

  it("alignment pattern positions", () => {
    expect(alignmentPositions(1)).toEqual([]);
    expect(alignmentPositions(2)).toEqual([6, 18]);
    expect(alignmentPositions(7)).toEqual([6, 22, 38]);
    expect(alignmentPositions(10)).toEqual([6, 28, 50]);
    expect(alignmentPositions(32)).toEqual([6, 34, 60, 86, 112, 138]);
    expect(alignmentPositions(40)).toEqual([6, 30, 58, 86, 114, 142, 170]);
  });
});

// ---------------------------------------------------------------------------
// Independent decoder (written from the spec tables, not from the encoder)
// ---------------------------------------------------------------------------

/** ISO table 9, level M: [count, total codewords, data codewords] per block group. */
const BLOCKS_M: Record<number, [number, number, number][]> = {
  1: [[1, 26, 16]],
  2: [[1, 44, 28]],
  3: [[1, 70, 44]],
  4: [[2, 50, 32]],
  5: [[2, 67, 43]],
  6: [[4, 43, 27]],
  7: [[4, 49, 31]],
  8: [[2, 60, 38], [2, 61, 39]],
  9: [[3, 58, 36], [2, 59, 37]],
  10: [[4, 69, 43], [1, 70, 44]],
};
/** ISO annex E alignment centres. */
const ALIGN: Record<number, number[]> = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };
const FORMAT_M = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0];

const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x = x << 1;
  if (x & 0x100) x ^= 0x11d;
}
const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

/** All syndromes are zero for an error-free Reed-Solomon block. */
function syndromesZero(block: number[], ecc: number): boolean {
  for (let i = 0; i < ecc; i++) {
    let s = 0;
    for (const c of block) s = mul(s, EXP[i]) ^ c;
    if (s !== 0) return false;
  }
  return true;
}

function decode(m: number[][]): { text: string; mask: number; version: number } {
  const size = m.length;
  const version = (size - 17) / 4;
  // Format, copy 1 around the top-left finder: row 8 holds bits 14..9 in columns 0-5, then bit 8 at
  // column 7 and bit 7 at column 8; column 8 holds bit 6 at row 7 and bits 5..0 in rows 5..0.
  let fmt1 = 0;
  for (let c = 0; c <= 5; c++) fmt1 |= m[8][c] << (14 - c);
  fmt1 |= (m[8][7] << 8) | (m[8][8] << 7) | (m[7][8] << 6);
  for (let r = 0; r <= 5; r++) fmt1 |= m[r][8] << r;
  // Copy 2: row 8 at the right holds bits 7..0 (bit 0 at the edge); column 8 at the bottom holds
  // bits 8..14 (bit 14 in the last row).
  let fmt2 = 0;
  for (let i = 0; i < 8; i++) fmt2 |= m[8][size - 1 - i] << i;
  for (let i = 8; i < 15; i++) fmt2 |= m[size - 15 + i][8] << i;
  if (fmt1 !== fmt2) throw new Error(`format copies differ ${fmt1.toString(16)} / ${fmt2.toString(16)}`);
  const mask = FORMAT_M.indexOf(fmt1);
  if (mask < 0) throw new Error(`unknown format ${fmt1.toString(16)}`);
  if (m[size - 8][8] !== 1) throw new Error("dark module missing");

  const reserved = (r: number, c: number) => {
    if (r < 9 && c < 9) return true; // top-left finder, separator, format
    if (r < 9 && c >= size - 8) return true; // top-right
    if (r >= size - 8 && c < 9) return true; // bottom-left
    if (r === 6 || c === 6) return true; // timing
    if (version >= 7 && ((r < 6 && c >= size - 11 && c < size - 8) || (c < 6 && r >= size - 11 && r < size - 8))) return true;
    const a = ALIGN[version];
    for (const ar of a) {
      for (const ac of a) {
        const nearFinder = (ar === 6 && ac === 6) || (ar === 6 && ac === a[a.length - 1]) || (ar === a[a.length - 1] && ac === 6);
        if (!nearFinder && Math.abs(r - ar) <= 2 && Math.abs(c - ac) <= 2) return true;
      }
    }
    return false;
  };
  const masked = (r: number, c: number) =>
    [
      (r + c) % 2 === 0,
      r % 2 === 0,
      c % 3 === 0,
      (r + c) % 3 === 0,
      (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      ((r * c) % 2) + ((r * c) % 3) === 0,
      (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
      (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
    ][mask];

  // Read the bit stream: column pairs from the right, alternating up and down.
  const bits: number[] = [];
  let up = true;
  for (let c = size - 1; c > 0; c -= 2) {
    if (c === 6) c = 5;
    for (let k = 0; k < size; k++) {
      const r = up ? size - 1 - k : k;
      for (const cc of [c, c - 1]) if (!reserved(r, cc)) bits.push(m[r][cc] ^ (masked(r, cc) ? 1 : 0));
    }
    up = !up;
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8).join(""), 2));

  // De-interleave into blocks and check each one.
  const groups = BLOCKS_M[version].flatMap(([count, total, data]) => Array.from({ length: count }, () => ({ total, data })));
  const blocks = groups.map(() => [] as number[]);
  let p = 0;
  const maxData = Math.max(...groups.map((g) => g.data));
  for (let i = 0; i < maxData; i++) groups.forEach((g, b) => i < g.data && blocks[b].push(bytes[p++]));
  const ecc = groups[0].total - groups[0].data;
  for (let i = 0; i < ecc; i++) groups.forEach((_, b) => blocks[b].push(bytes[p++]));
  blocks.forEach((block, b) => {
    if (!syndromesZero(block, ecc)) throw new Error(`block ${b} fails the Reed-Solomon check`);
  });
  const data = blocks.flatMap((block, b) => block.slice(0, groups[b].data));

  const stream = data.flatMap((byte) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (byte >> i) & 1));
  const read = (from: number, len: number) => parseInt(stream.slice(from, from + len).join(""), 2);
  if (read(0, 4) !== 0b0100) throw new Error("not byte mode");
  const countBits = version <= 9 ? 8 : 16;
  const len = read(4, countBits);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = read(4 + countBits + i * 8, 8);
  return { text: new TextDecoder().decode(out), mask, version };
}

describe("QR encoder round trip", () => {
  const otpauth = "otpauth://totp/StarPay:ejer%40kaffebar.dk?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=StarPay&algorithm=SHA1&digits=6&period=30";
  // Lengths chosen to land in every version 1-10 (byte capacity at M: 14, 26, 42, 62, 84, 106, 122, 152, 180, 213).
  const ascii = "StarPay kaffebar 2FA test ".repeat(10);
  const samples = [1, 14, 20, 40, 60, 80, 100, 120, 150, 178, 210].map((n) => ascii.slice(0, n));
  samples.push("Kaffe med æøå ☕"); // UTF-8 multibyte

  it.each(samples.map((s) => [new TextEncoder().encode(s).length, s]))("decodes %i bytes with every mask", (_n, text) => {
    for (let mask = 0; mask < 8; mask++) {
      const decoded = decode(encodeQR(text as string, mask));
      expect(decoded.text).toBe(text);
      expect(decoded.mask).toBe(mask);
    }
  });

  it("covers versions 1 to 10", () => {
    const versions = new Set(samples.map((s) => decode(encodeQR(s)).version));
    expect([...versions].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("encodes a real two-factor setup link", () => {
    const decoded = decode(encodeQR(otpauth));
    expect(decoded.text).toBe(otpauth);
    expect(decoded.version).toBeGreaterThanOrEqual(6);
  });

  it("interleaves blocks as the spec's block table says", () => {
    // Version 5-M: 2 blocks of 43 data codewords; the first output bytes alternate between them.
    const data = Array.from({ length: 86 }, (_, i) => i);
    const out = addEccAndInterleave(data, 5);
    expect(out.slice(0, 4)).toEqual([0, 43, 1, 44]);
    expect(out).toHaveLength(134);
  });

  it("renders an SVG with a 4-module quiet zone", () => {
    const matrix = encodeQR("abc");
    const svg = renderQRSVG(matrix, { size: 120 });
    expect(svg).toContain(`viewBox="0 0 ${matrix.length + 8} ${matrix.length + 8}"`);
    expect(svg).toContain("M4,4h1v1h-1z"); // top-left finder corner, offset by the border
  });
});
