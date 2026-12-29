/* Offline OPSEC Image Metadata Scanner & Batch Stripper
 * Reads JPEG APP1/EXIF/XMP/GPS markers and PNG text chunks purely in-browser,
 * then re-encodes via HTML5 Canvas to wipe 100% of hidden metadata.
 */
const OpsecExif = (() => {
  function readAscii(view, offset, length) {
    let out = "";
    for (let i = 0; i < length && offset + i < view.byteLength; i++) {
      const c = view.getUint8(offset + i);
      if (c === 0) break;
      if (c >= 32 && c <= 126) out += String.fromCharCode(c);
    }
    return out.trim();
  }

  function inspectBuffer(buffer, mimeType) {
    const findings = [];
    const view = new DataView(buffer);

    if (view.byteLength < 12) return findings;

    // JPEG check (FF D8)
    if (view.getUint16(0, false) === 0xFFD8) {
      let offset = 2;
      while (offset + 4 < view.byteLength) {
        if (view.getUint8(offset) !== 0xFF) break;
        const marker = view.getUint8(offset + 1);
        if (marker === 0xDA || marker === 0xD9) break; // SOS / EOI
        const size = view.getUint16(offset + 2, false);
        if (size < 2 || offset + 2 + size > view.byteLength) break;

        if (marker === 0xE1) {
          const header = readAscii(view, offset + 4, 29);
          if (header.startsWith("Exif")) {
            findings.push("EXIF-заголовок");
            parseExifIfd(view, offset + 10, findings);
          } else if (header.includes("adobe.com/xap")) {
            findings.push("XMP-метадані");
          }
        } else if (marker === 0xED) {
          findings.push("IPTC / Photoshop");
        } else if (marker === 0xFE) {
          findings.push("Коментар JPEG");
        }
        offset += 2 + size;
      }
    }
    // PNG check (89 50 4E 47)
    else if (view.getUint32(0, false) === 0x89504E47) {
      let offset = 8;
      while (offset + 8 < view.byteLength) {
        const len = view.getUint32(offset, false);
        const type = readAscii(view, offset + 4, 4);
        if (["tEXt", "zTXt", "iTXt", "eXIf"].includes(type)) {
          findings.push(`PNG-блок ${type}`);
        }
        if (type === "IEND") break;
        offset += 12 + len;
      }
    } else if (mimeType && mimeType.includes("webp")) {
      const text = readAscii(view, 0, Math.min(view.byteLength, 256));
      if (text.includes("EXIF") || text.includes("XMP")) {
        findings.push("WebP EXIF/XMP");
      }
    }

    return [...new Set(findings)];
  }

  function parseExifIfd(view, tiffStart, findings) {
    if (tiffStart + 8 > view.byteLength) return;
    const endian = view.getUint16(tiffStart, false);
    const little = endian === 0x4949;
    if (!little && endian !== 0x4D4D) return;

    const firstIfdOffset = view.getUint32(tiffStart + 4, little);
    const dirStart = tiffStart + firstIfdOffset;
    if (dirStart + 2 > view.byteLength) return;

    const entries = view.getUint16(dirStart, little);
    for (let i = 0; i < entries; i++) {
      const entryOffset = dirStart + 2 + i * 12;
      if (entryOffset + 12 > view.byteLength) break;
      const tag = view.getUint16(entryOffset, little);
      const count = view.getUint32(entryOffset + 4, little);
      const valOffset = view.getUint32(entryOffset + 8, little);

      if (tag === 0x8825) {
        findings.push("GPS-КООРДИНАТИ");
      } else if (tag === 0x010F) {
        const make = readAscii(view, count > 4 ? tiffStart + valOffset : entryOffset + 8, Math.min(count, 32));
        findings.push(make ? `Пристрій: ${make}` : "Виробник камери");
      } else if (tag === 0x0110) {
        const model = readAscii(view, count > 4 ? tiffStart + valOffset : entryOffset + 8, Math.min(count, 32));
        findings.push(model ? `Модель: ${model}` : "Модель камери");
      } else if (tag === 0x0132 || tag === 0x9003) {
        findings.push("Дата/час зйомки");
      } else if (tag === 0x0131) {
        findings.push("ПЗ/прошивка");
      }
    }
  }

  function makeNeutralName(ext = "jpg") {
    const now = new Date();
    const ymd = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")
    ].join("");
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `clean_${ymd}_${rand}.${ext}`;
  }

  async function cleanImageFile(file, quality = 0.9) {
    const buffer = await file.arrayBuffer();
    const findings = inspectBuffer(buffer, file.type);

    const bitmapUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Не вдалося декодувати зображення"));
        el.src = bitmapUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);

      const outMime = file.type === "image/png" ? "image/png" : "image/jpeg";
      const ext = outMime === "image/png" ? "png" : "jpg";

      const blob = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b), outMime, outMime === "image/jpeg" ? quality : undefined)
      );
      if (!blob) throw new Error("Помилка перекодування Canvas");

      const cleanBuf = await blob.arrayBuffer();
      const afterFindings = inspectBuffer(cleanBuf, outMime);

      return {
        originalName: file.name,
        originalSize: file.size,
        cleanName: makeNeutralName(ext),
        cleanSize: blob.size,
        width: img.naturalWidth,
        height: img.naturalHeight,
        findings,
        afterFindings,
        blob
      };
    } finally {
      URL.revokeObjectURL(bitmapUrl);
    }
  }

  return { cleanImageFile };
})();
