/* Offline Field Operations Module:
 *  - Persistent Tourniquet Timers (24h timestamp + elapsed time + 120-min TCCC alert)
 *  - Quick 9-Line MEDEVAC & SALUTE Radio Script Generator (auto-pulls MGRS from Navigation)
 *  - Local Field Scratchpad (included in encrypted AES-256-GCM backups)
 *  - Offline Readiness Self-Diagnostic (localStorage, SW, Cache API, Canvas, Web Crypto)
 */
const FieldOps = (() => {
  function fmt24(ts) {
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  function fmtElapsed(ts) {
    const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function build9Line({ mgrs, freq, prio, equip, litter, sec, mark, nat, terrain, mist }) {
    return [
      `=== 9-LINE MEDEVAC ===`,
      `1. Локація (MGRS): ${mgrs || "—"}`,
      `2. Частота / Позивний: ${freq || "—"}`,
      `3. Пріоритет: ${prio || "A (Терміновий)"}`,
      `4. Спецобладнання: ${equip || "A (Не потрібно)"}`,
      `5. Тип (L/A): ${litter || "1L (лежачий)"}`,
      `6. Безпека: ${sec || "P (Можливий ворог)"}`,
      `7. Маркування: ${mark || "C (Дим)"}`,
      `8. Статус: ${nat || "A (Військовий)"}`,
      `9. Місцевість: ${terrain || "—"}`,
      mist ? `MIST: ${mist}` : ""
    ].filter(Boolean).join("\n");
  }

  function buildSalute({ size, activity, location, unit, time, equip }) {
    return [
      `=== SALUTE ===`,
      `S (Кількість): ${size || "—"}`,
      `A (Дії): ${activity || "—"}`,
      `L (Місце): ${location || "—"}`,
      `U (Ознаки): ${unit || "—"}`,
      `T (Час): ${time || fmt24(Date.now())}`,
      `E (Техніка/зброя): ${equip || "—"}`
    ].join("\n");
  }

  async function runOfflineDiagnostics() {
    const checks = [];

    // 1. localStorage R/W
    try {
      const k = "__fh_diag_test__";
      localStorage.setItem(k, "1");
      const ok = localStorage.getItem(k) === "1";
      localStorage.removeItem(k);
      checks.push({ name: "Локальне сховище (localStorage)", ok, detail: ok ? "Запис і читання OK" : "Недоступно" });
    } catch (e) {
      checks.push({ name: "Локальне сховище (localStorage)", ok: false, detail: e.message });
    }

    // 2. Service Worker & Cache API
    if (window.__INLINE_DATA__) {
      checks.push({ name: "Офлайн-режим", ok: true, detail: "Портативний однофайловий режим (усі ресурси вбудовано)" });
    } else if ("serviceWorker" in navigator && "caches" in window) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const keys = await caches.keys();
        const fhCaches = keys.filter((k) => k.startsWith("field-handbook-"));
        let cachedCount = 0;
        for (const k of fhCaches) {
          const c = await caches.open(k);
          const reqs = await c.keys();
          cachedCount += reqs.length;
        }
        const ok = Boolean(reg && reg.active && cachedCount >= 8);
        checks.push({
          name: "Service Worker та Cache API",
          ok,
          detail: ok ? `Активний • закешовано ${cachedCount} файлів` : `Очікує HTTPS або перезавантаження (файлів у кеші: ${cachedCount})`
        });
      } catch (e) {
        checks.push({ name: "Service Worker та Cache API", ok: false, detail: e.message });
      }
    } else {
      checks.push({ name: "Service Worker та Cache API", ok: false, detail: "Не підтримується браузером" });
    }

    // 3. Canvas EXIF stripping support
    try {
      const cv = document.createElement("canvas");
      cv.width = 4;
      cv.height = 4;
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#111";
      ctx.fillRect(0, 0, 4, 4);
      const ok = typeof cv.toBlob === "function";
      checks.push({ name: "OPSEC Canvas перекодування", ok, detail: ok ? "Готовий до очищення фото" : "Недоступно" });
    } catch (e) {
      checks.push({ name: "OPSEC Canvas перекодування", ok: false, detail: e.message });
    }

    // 4. Web Crypto AES-256-GCM
    const hasCrypto = Boolean(window.crypto && window.crypto.subtle);
    checks.push({
      name: "Шифрування бекапів (AES-256-GCM)",
      ok: hasCrypto,
      detail: hasCrypto ? "Web Crypto API активний" : "Потрібен HTTPS або localhost (звичайний JSON-бекап працює)"
    });

    // 5. Geodesy self-check (Kyiv round-trip)
    try {
      const m = NavMath.wgs84ToMgrs(50.4501, 30.5234, 5);
      const back = NavMath.mgrsToWgs84(m.mgrs);
      const usk = NavMath.wgs84ToUsk2000(50.4501, 30.5234);
      const backU = NavMath.usk2000ToWgs84(usk.x, usk.y);
      const ok = Math.abs(back.lat - 50.4501) < 1e-4 && Math.abs(backU.lat - 50.4501) < 1e-5;
      checks.push({ name: "Геодезія (MGRS / УСК-2000)", ok, detail: ok ? `OK (${m.mgrs})` : "Похибка розрахунку" });
    } catch (e) {
      checks.push({ name: "Геодезія (MGRS / УСК-2000)", ok: false, detail: e.message });
    }

    return checks;
  }

  return { fmt24, fmtElapsed, build9Line, buildSalute, runOfflineDiagnostics };
})();
