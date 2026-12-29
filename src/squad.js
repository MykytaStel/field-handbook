/* Offline Squad & Field Utilities:
 *  - Shift Schedule Generator (24/48h)
 *  - Cryptographic DMR Hex Key / Password / Callsign Generator (Web Crypto, zero history)
 *  - TCCC DD-1380 Casualty Card Formatter
 */
const SquadTools = (() => {
  const CALLSIGNS = [
    "Сокіл", "Граніт", "Кедр", "Яструб", "Ворон", "Беркут", "Титан", "Грім",
    "Вітер", "Скеля", "Іскра", "Маяк", "Компас", "Щит", "Спис", "Хвиля",
    "Сталь", "Промінь", "Дуб", "Кремінь", "Рубіж", "Фронт", "Вектор", "Оріон"
  ];

  function generateShifts({ members, startHour = 0, shiftHours = 2, totalHours = 24 }) {
    const clean = members.map((m) => m.trim()).filter(Boolean);
    if (!clean.length) throw new Error("Додай хоча б 1 позивний");
    const step = Math.max(1, Math.min(12, Number(shiftHours) || 2));
    const total = Math.max(step, Math.min(72, Number(totalHours) || 24));
    const rows = [];
    let idx = 0;
    for (let h = 0; h < total; h += step) {
      const fromH = (startHour + h) % 24;
      const toH = (startHour + h + step) % 24;
      const dayTag = startHour + h >= 24 ? "+1д " : "";
      const span = `${dayTag}${String(fromH).padStart(2, "0")}:00–${String(toH).padStart(2, "0")}:00`;
      rows.push({ span, who: clean[idx % clean.length] });
      idx++;
    }
    return rows;
  }

  function randomHex(hexLen) {
    const bytes = new Uint8Array(Math.ceil(hexLen / 2));
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase().slice(0, hexLen);
  }

  function randomPassword(len = 16) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*";
    const arr = new Uint32Array(len);
    crypto.getRandomValues(arr);
    return Array.from(arr, (n) => chars[n % chars.length]).join("");
  }

  function randomCallsigns(count = 4) {
    const arr = new Uint32Array(count);
    crypto.getRandomValues(arr);
    const out = [];
    for (let i = 0; i < count; i++) {
      const base = CALLSIGNS[arr[i] % CALLSIGNS.length];
      const num = (arr[i] % 89) + 10;
      out.push(`${base}-${num}`);
    }
    return out;
  }

  function buildDD1380({ callsign, time, mech, zone, tq, avpu, meds }) {
    return [
      `=== TCCC DD-1380 ===`,
      `Позивний: ${callsign || "—"} | Час: ${time || "—"}`,
      `Механізм: ${mech || "—"} | Зона: ${zone || "—"}`,
      `Турнікет: ${tq || "Не накладався"}`,
      `Свідомість (AVPU): ${avpu || "A"}`,
      `Допомога/ліки: ${meds || "—"}`
    ].join("\n");
  }

  return { generateShifts, randomHex, randomPassword, randomCallsigns, buildDD1380 };
})();
