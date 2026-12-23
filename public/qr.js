// A QR code of a web address, as rows of true (dark) and false: bytes, error correction M, versions 1 to 6, so at most 106 characters,
// else null. ISO/IEC 18004; up to version 6 all blocks are equally long, and there is no version number to draw.
const WORDS = [26, 44, 70, 100, 134, 172], CHECK = [10, 16, 26, 18, 24, 16], BLOCKS = [1, 1, 1, 2, 2, 4];
const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
  (x, y) => (x * y) % 2 + (x * y) % 3, (x, y) => ((x * y) % 2 + (x * y) % 3) % 2, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2];

const times = (a, b) => { let r = 0; for (; b; b >>= 1) { if (b & 1) r ^= a; a = (a << 1) ^ (a & 128 ? 0x11d : 0); } return r; }; // in GF(256)

// Reed-Solomon: what is left of the words after a division by the generator polynomial.
function check(words, length) {
  const by = Array(length).fill(0), left = Array(length).fill(0);
  by[length - 1] = 1;
  for (let i = 0, root = 1; i < length; i++, root = times(root, 2)) for (let j = 0; j < length; j++) by[j] = times(by[j], root) ^ (by[j + 1] ?? 0);
  for (const word of words) {
    const factor = word ^ left.shift();
    left.push(0);
    by.forEach((v, i) => { left[i] ^= times(v, factor); });
  }
  return left;
}

// How hard it is to read: long runs, squares, what looks like a corner, and far more of one colour than of the other.
function penalty(rows) {
  const lines = [...rows, ...rows.map((_, x) => rows.map((row) => row[x]))].map((line) => line.map(Number).join('')), size = rows.length, dark = lines.slice(0, size).join('').replaceAll('0', '').length;
  let sum = Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
  for (const line of lines) sum += (line.match(/0{5,}|1{5,}/g) ?? []).reduce((n, run) => n + run.length - 2, 0) + 40 * [...line.matchAll(/(?=10111010000|00001011101)/g)].length;
  for (let y = 1; y < size; y++) for (let x = 1; x < size; x++) if (rows[y][x] === rows[y - 1][x] && rows[y][x] === rows[y][x - 1] && rows[y][x] === rows[y - 1][x - 1]) sum += 3;
  return sum;
}

export function qrCode(text, mask) {
  const bytes = [...new TextEncoder().encode(text)], v = WORDS.findIndex((n, i) => n - CHECK[i] * BLOCKS[i] >= bytes.length + 2);
  if (v < 0) return null;
  const size = 21 + 4 * v, long = (WORDS[v] - CHECK[v] * BLOCKS[v]) / BLOCKS[v];
  // Four bits say that bytes follow, eight how many, four that they end; what is empty then is filled up.
  const halves = [4, bytes.length >> 4, bytes.length & 15, ...bytes.flatMap((b) => [b >> 4, b & 15]), 0], words = [];
  while (halves.length) words.push((halves.shift() << 4) | halves.shift());
  for (let i = 0; words.length < long * BLOCKS[v]; i++) words.push(i % 2 ? 0x11 : 0xec);
  const blocks = Array.from({ length: BLOCKS[v] }, (_, i) => words.slice(i * long, (i + 1) * long)), checks = blocks.map((b) => check(b, CHECK[v]));
  const across = (list) => list[0].flatMap((_, i) => list.map((b) => b[i])), stream = [...across(blocks), ...across(checks)].flatMap((w) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (w >> i) & 1));

  // What every code has: three corners, one smaller square from version 2 on, and two dotted lines. The rest is free.
  const rows = Array.from({ length: size }, () => Array(size).fill(null)), put = (x, y, dark) => { if (rows[y]?.[x] !== undefined) rows[y][x] = dark; };
  for (let i = 8; i < size - 8; i++) { put(i, 6, i % 2 === 0); put(6, i, i % 2 === 0); }
  const square = (cx, cy, r, light) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) put(cx + x, cy + y, !light.includes(Math.max(Math.abs(x), Math.abs(y)))); };
  for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) square(x, y, 4, [2, 4]);
  if (v) square(size - 7, size - 7, 2, [1]);
  // Which mask was laid over it, written twice.
  const format = (which) => {
    let left = which;
    for (let i = 0; i < 10; i++) left = (left << 1) ^ ((left >> 9) * 0x537);
    const bits = ((which << 10) | left) ^ 0x5412, bit = (i) => ((bits >> i) & 1) === 1;
    for (let i = 0; i < 15; i++) {
      put(i < 8 ? 8 : i < 9 ? 7 : 14 - i, i < 6 ? i : i < 8 ? i + 1 : 8, bit(i));
      put(i < 8 ? size - 1 - i : 8, i < 8 ? 8 : size - 15 + i, bit(i));
    }
    put(8, size - 8, true);
  };
  format(0);
  // The words go up and down in pairs of columns from the right, past what is there.
  const free = [];
  for (let right = size - 1; right > 0; right -= right === 8 ? 3 : 2) for (let i = 0; i < size; i++) for (const x of [right, right - 1]) {
    const y = ((right < 6 ? right : right - 1) >> 1) % 2 === ((size - 2) >> 1) % 2 ? size - 1 - i : i;
    if (rows[y][x] === null) free.push([x, y]);
  }
  const masked = (which) => {
    format(which);
    free.forEach(([x, y], i) => { rows[y][x] = ((stream[i] ?? 0) === 1) !== (MASKS[which](x, y) === 0); });
    return rows.map((row) => [...row]);
  };
  return mask === undefined ? MASKS.map((_, i) => masked(i)).reduce((best, one) => (penalty(one) < penalty(best) ? one : best)) : masked(mask);
}
