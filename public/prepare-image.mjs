// Copy compressed image data without allocating a decoded raster. Keep colour
// information, but never copy arbitrary application blocks or text chunks.
function check(ok) {
  if (!ok) throw new Error("Invalid or unsupported image");
}

function readOrientation(bytes) {
  if (tag(bytes, 0, 6) === "Exif\0\0") bytes = bytes.subarray(6);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const little = view.getUint16(0) === 0x4949;
  check(little || view.getUint16(0) === 0x4d4d);
  const short = (i) => view.getUint16(i, little);
  check(short(2) === 42);
  const offset = view.getUint32(4, little);
  const count = short(offset);
  for (let i = 0; i < count; i++) {
    const p = offset + 2 + i * 12;
    if (short(p) !== 274) continue;
    check(short(p + 2) === 3 && view.getUint32(p + 4, little) === 1);
    const value = short(p + 8);
    check(value >= 1 && value <= 8);
    return value;
  }
  return 1;
}

function tag(bytes, at, length = 4) {
  return String.fromCharCode(...bytes.subarray(at, at + length));
}

export function prepare(buffer, type) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const parts = [];
  let orientation = 1;
  let chunks = 0;
  function keep(start, end) {
    check(end <= bytes.length);
    parts.push(bytes.subarray(start, end));
  }
  if (type === "image/jpeg") {
    check(view.getUint16(0) === 0xffd8);
    keep(0, 2);
    let pos = 2;
    let scanned = false;
    while (true) {
      check(++chunks <= 65536 && bytes[pos++] === 255);
      while (bytes[pos] === 255) pos++;
      const marker = bytes[pos++];
      const start = pos - 2;
      if (marker === 0xd9) {
        check(scanned);
        keep(start, pos);
        break;
      }
      const length = view.getUint16(pos);
      check(length >= 2 && pos + length <= bytes.length);
      const body = bytes.subarray(pos + 2, pos + length);
      pos += length;
      if (marker === 0xe1 && tag(body, 0, 6) === "Exif\0\0")
        orientation = readOrientation(body);
      if (marker >= 0xe0 && marker <= 0xef) {
        if (
          (marker === 0xe2 && tag(body, 0, 12) === "ICC_PROFILE\0") ||
          (marker === 0xee && body.length === 12 && tag(body, 0, 5) === "Adobe")
        )
          keep(start, pos);
        continue;
      }
      if (marker === 0xfe) continue;
      check([0xc0, 0xc1, 0xc2, 0xc4, 0xdb, 0xdd, 0xda].includes(marker));
      // Progressive scans can have more metadata between them.
      if (marker === 0xda) {
        scanned = true;
        while (pos < bytes.length) {
          if (bytes[pos] !== 255) {
            pos++;
            continue;
          }
          const next = bytes[pos + 1];
          if (next === 0 || (next >= 0xd0 && next <= 0xd7)) pos += 2;
          else break;
        }
      }
      keep(start, pos);
    }
  } else if (type === "image/png") {
    check(view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a);
    keep(0, 8);
    let pixels = false;
    for (let pos = 8; ;) {
      const end = pos + 12 + view.getUint32(pos);
      const name = tag(bytes, pos + 4);
      check(++chunks <= 65536 && end <= bytes.length && name !== "acTL");
      if (pos === 8) check(name === "IHDR");
      if (name === "eXIf")
        orientation = readOrientation(bytes.subarray(pos + 8, end - 4));
      if (name === "IDAT") pixels = true;
      if (
        [
          "IHDR",
          "PLTE",
          "tRNS",
          "IDAT",
          "IEND",
          "iCCP",
          "sRGB",
          "gAMA",
          "cHRM",
          "cICP",
        ].includes(name)
      )
        keep(pos, end);
      if (name === "IEND") {
        check(pixels && end === pos + 12);
        break;
      }
      pos = end;
    }
  } else {
    check(
      type === "image/webp" &&
        tag(bytes, 0) === "RIFF" &&
        tag(bytes, 8) === "WEBP",
    );
    const size = view.getUint32(4, true) + 8;
    check(size <= bytes.length);
    keep(0, 12);
    let pixels = false;
    for (let pos = 12; pos < size;) {
      const name = tag(bytes, pos);
      const length = view.getUint32(pos + 4, true);
      const end = pos + 8 + length;
      const padded = end + (length % 2);
      check(
        ++chunks <= 65536 &&
          padded <= size &&
          name !== "ANIM" &&
          name !== "ANMF",
      );
      if (name === "EXIF")
        orientation = readOrientation(bytes.subarray(pos + 8, end));
      if (name === "VP8X") {
        check(length === 10 && !(bytes[pos + 8] & 2));
        bytes[pos + 8] &= ~0x0c;
      }
      if (name === "VP8 " || name === "VP8L") pixels = true;
      if (["VP8X", "ICCP", "ALPH", "VP8 ", "VP8L"].includes(name)) {
        if (padded !== end) bytes[end] = 0;
        keep(pos, padded);
      }
      pos = padded;
    }
    check(pixels);
    view.setUint32(4, parts.reduce((n, p) => n + p.length, 0) - 8, true);
  }
  return { blob: new Blob(parts, { type }), orientation };
}

if (
  typeof WorkerGlobalScope !== "undefined" &&
  self instanceof WorkerGlobalScope
) {
  self.onmessage = async ({ data }) => {
    try {
      self.postMessage(prepare(await data.arrayBuffer(), data.type));
    } catch {
      self.postMessage(null);
    }
  };
}
