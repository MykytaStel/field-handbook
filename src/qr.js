/* Zero-dependency Offline QR Code Generator (Byte Mode, Error Correction L, Versions 1..6, up to 134 UTF-8 bytes) */
const OfflineQR = (() => {
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x = (x << 1) ^ (x & 0x80 ? 0x11d : 0);
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGenerator(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const rem = new Uint8Array(ecLen);
    for (const byte of data) {
      const factor = byte ^ rem[0];
      for (let i = 0; i < ecLen - 1; i++) rem[i] = rem[i + 1];
      rem[ecLen - 1] = 0;
      if (factor !== 0) {
        for (let i = 0; i < ecLen; i++) rem[i] ^= gfMul(gen[i + 1], factor);
      }
    }
    return rem;
  }

  // Version table for EC Level L (single block for v1-v5, 2 blocks for v6)
  // [ver, size, totalDataBytes, ecBytesPerBlock, blocks, alignCenter]
  const VERSIONS = [
    [1, 21, 19,  7, 1, null],
    [2, 25, 34, 10, 1, 18],
    [3, 29, 55, 15, 1, 22],
    [4, 33, 80, 20, 1, 26],
    [5, 37, 108, 26, 1, 30],
    [6, 41, 136, 18, 2, 34]
  ];

  function encodeMatrix(text) {
    const bytes = new TextEncoder().encode(text);
    const spec = VERSIONS.find((v) => bytes.length + 2 <= v[2]);
    if (!spec) throw new Error("Текст задовгий для компактного QR (макс ~130 байт)");
    const [ver, size, dataCap, ecLen, blocks, alignPos] = spec;

    // Build bit stream: Mode 0100 (Byte), 8-bit length, payload, terminator, pad bytes
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4);
    pushBits(bytes.length, 8);
    for (const b of bytes) pushBits(b, 8);
    for (let i = 0; i < 4 && bits.length < dataCap * 8; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataBytes = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dataBytes.push(b);
    }
    let padIdx = 0;
    while (dataBytes.length < dataCap) {
      dataBytes.push(padIdx % 2 === 0 ? 0xec : 0x11);
      padIdx++;
    }

    // Split into blocks & interleave
    const blkSize = dataCap / blocks;
    const dBlocks = [];
    const eBlocks = [];
    for (let b = 0; b < blocks; b++) {
      const slice = dataBytes.slice(b * blkSize, (b + 1) * blkSize);
      dBlocks.push(slice);
      eBlocks.push(rsRemainder(slice, ecLen));
    }
    const codewords = [];
    for (let i = 0; i < blkSize; i++) for (let b = 0; b < blocks; b++) codewords.push(dBlocks[b][i]);
    for (let i = 0; i < ecLen; i++) for (let b = 0; b < blocks; b++) codewords.push(eBlocks[b][i]);

    // Matrix: 0 = empty, 1 = light, 2 = dark, +4 = reserved function module
    const m = Array.from({ length: size }, () => new Uint8Array(size));
    const setFunc = (r, c, dark) => {
      if (r >= 0 && r < size && c >= 0 && c < size) m[r][c] = (dark ? 2 : 1) | 4;
    };

    const drawFinder = (tr, tc) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const dark = inOuter && (
            r === 0 || r === 6 || c === 0 || c === 6 ||
            (r >= 2 && r <= 4 && c >= 2 && c <= 4)
          );
          setFunc(tr + r, tc + c, dark);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Alignment pattern
    if (alignPos !== null) {
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
          setFunc(alignPos + r, alignPos + c, dark);
        }
      }
    }

    // Reserve format info & dark module
    for (let i = 0; i < 9; i++) {
      if (m[8][i] === 0) m[8][i] = 5;
      if (m[i][8] === 0) m[i][8] = 5;
    }
    for (let i = size - 8; i < size; i++) {
      if (m[8][i] === 0) m[8][i] = 5;
      if (m[i][8] === 0) m[i][8] = 5;
    }
    setFunc(4 * ver + 9, 8, true);

    // Place data bits (mask 0: (r + c) % 2 === 0)
    const cwBits = [];
    for (const cw of codewords) for (let i = 7; i >= 0; i--) cwBits.push((cw >> i) & 1);
    let bitIdx = 0;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = right - dx;
          if (m[r][c] === 0) {
            let bit = bitIdx < cwBits.length ? cwBits[bitIdx++] : 0;
            if ((r + c) % 2 === 0) bit ^= 1; // Mask 0
            m[r][c] = bit ? 2 : 1;
          }
        }
      }
      upward = !upward;
    }

    // Format string for EC Level L (01) + Mask 0 (000) -> 01000 -> BCH+XOR = 111011111000100 (0x77C4)
    const fmt = 0x77C4;
    for (let i = 0; i <= 5; i++) setFunc(8, i, (fmt >> (14 - i)) & 1);
    setFunc(8, 7, (fmt >> 8) & 1);
    setFunc(8, 8, (fmt >> 7) & 1);
    setFunc(7, 8, (fmt >> 6) & 1);
    for (let i = 0; i <= 5; i++) setFunc(5 - i, 8, (fmt >> (5 - i)) & 1);
    for (let i = 0; i < 8; i++) setFunc(8, size - 1 - i, (fmt >> i) & 1);
    for (let i = 0; i < 7; i++) setFunc(size - 7 + i, 8, (fmt >> (14 - i)) & 1);

    return { size, matrix: m };
  }

  function toSvg(text, px = 210) {
    const { size, matrix } = encodeMatrix(text);
    const q = 4; // quiet zone
    const total = size + q * 2;
    let rects = "";
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if ((matrix[r][c] & 3) === 2) {
          rects += `<rect x="${c + q}" y="${r + q}" width="1" height="1"/>`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${px}" height="${px}" style="background:#fff;border-radius:8px;display:block;margin:0 auto;"><g fill="#000">${rects}</g></svg>`;
  }

  return { toSvg };
})();
