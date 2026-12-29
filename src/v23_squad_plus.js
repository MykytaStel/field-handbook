/* v2.3 Squad Logistics, Multi-post Shift Rotation, CSV Export & SHA-256 Integrity */
const SquadPlus = (() => {
  function generateAdvancedShifts({ members, exclude = [], startHour = 0, shiftHours = 2, totalHours = 24, posts = 1 }) {
    const exclSet = new Set(exclude.map((x) => x.trim().toLowerCase()).filter(Boolean));
    const pool = members.map((m) => m.trim()).filter((m) => m && !exclSet.has(m.toLowerCase()));
    if (!pool.length) throw new Error("Не залишилось доступних бійців після виключень");
    const step = Math.max(1, Math.min(12, Number(shiftHours) || 2));
    const total = Math.max(step, Math.min(72, Number(totalHours) || 24));
    const postCount = Math.max(1, Math.min(4, Number(posts) || 1));
    const lines = [];
    let cursor = 0;
    for (let h = 0; h < total; h += step) {
      const fH = (startHour + h) % 24;
      const tH = (startHour + h + step) % 24;
      const span = `${startHour + h >= 24 ? "+1д " : ""}${String(fH).padStart(2, "0")}:00–${String(tH).padStart(2, "0")}:00`;
      const assigned = [];
      for (let p = 0; p < postCount; p++) {
        assigned.push(`П${p + 1}:${pool[(cursor + p) % pool.length]}`);
      }
      lines.push(`${span}  →  ${assigned.join(" | ")}`);
      cursor = (cursor + postCount) % pool.length;
    }
    return lines;
  }

  function gearToCsv(gearList) {
    const header = "item,who,status,note";
    const rows = (gearList || []).map((g) => {
      const st = g.defect ? "DEFECT" : g.returned ? "RETURNED" : "ACTIVE";
      return [g.item, g.who, st, g.note || ""].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",");
    });
    return [header, ...rows].join("\n");
  }

  async function sha256Hex(str) {
    if (!crypto.subtle) return "no-subtle";
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  }

  return { generateAdvancedShifts, gearToCsv, sha256Hex };
})();
