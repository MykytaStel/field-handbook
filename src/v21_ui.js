/* v2.1 UI/UX, Settings profiles, LocalStorage migrations, TQ live bar, hotkeys */
const FieldUI = (() => {
  const SCHEMA_VERSION = 2;

  function migrateState(raw) {
    if (!raw || typeof raw !== "object") {
      return { schemaVersion: SCHEMA_VERSION, mastered: [], bookmarks: [], srs: {}, customCards: [], checklist: {}, batteries: [], tqTimers: [], roster: [], gear: [], handover: { sit: "", chk: "", pwr: "" }, notes: "", vaultEncrypted: null, uavEnabled: true, gloveMode: false, vibrate: false, lastBackupAt: null, night: false, nightProfile: "soft", fontScale: "md", compactList: false, readOnly: false, vaultAutoLockMin: 0, lastTab: "handbook", securityLog: [] };
    }
    return {
      schemaVersion: SCHEMA_VERSION,
      mastered: Array.isArray(raw.mastered) ? raw.mastered : [],
      bookmarks: Array.isArray(raw.bookmarks) ? raw.bookmarks : [],
      srs: raw.srs && typeof raw.srs === "object" ? raw.srs : {},
      customCards: Array.isArray(raw.customCards) ? raw.customCards : [],
      checklist: raw.checklist && typeof raw.checklist === "object" ? raw.checklist : {},
      batteries: Array.isArray(raw.batteries) ? raw.batteries : [],
      tqTimers: Array.isArray(raw.tqTimers) ? raw.tqTimers : [],
      roster: Array.isArray(raw.roster) ? raw.roster : [],
      gear: Array.isArray(raw.gear) ? raw.gear : [],
      handover: raw.handover && typeof raw.handover === "object" ? raw.handover : { sit: "", chk: "", pwr: "" },
      notes: typeof raw.notes === "string" ? raw.notes : "",
      vaultEncrypted: raw.vaultEncrypted || null,
      uavEnabled: raw.uavEnabled !== undefined ? Boolean(raw.uavEnabled) : true,
      gloveMode: Boolean(raw.gloveMode),
      vibrate: Boolean(raw.vibrate),
      lastBackupAt: raw.lastBackupAt || null,
      night: Boolean(raw.night),
      nightProfile: ["soft", "contrast"].includes(raw.nightProfile) ? raw.nightProfile : "soft",
      fontScale: ["sm", "md", "lg", "xl"].includes(raw.fontScale) ? raw.fontScale : "md",
      compactList: Boolean(raw.compactList),
      readOnly: Boolean(raw.readOnly),
      vaultAutoLockMin: Number(raw.vaultAutoLockMin) || 0,
      lastTab: typeof raw.lastTab === "string" ? raw.lastTab : "handbook",
      securityLog: Array.isArray(raw.securityLog) ? raw.securityLog.slice(-30) : []
    };
  }

  function appendLog(state, event) {
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    state.securityLog = [...(state.securityLog || []), `${ts} — ${event}`].slice(-30);
  }

  function passwordStrength(pass) {
    if (!pass) return { label: "Без пароля (відкритий JSON)", score: 0 };
    let s = 0;
    if (pass.length >= 8) s++;
    if (pass.length >= 12) s++;
    if (/[A-ZА-ЯІЇЄҐ]/.test(pass) && /[a-zа-яіїєґ]/.test(pass)) s++;
    if (/[0-9]/.test(pass) && /[^A-Za-z0-9]/.test(pass)) s++;
    const map = ["Слабкий", "Базовий", "Хороший", "Надійний", "Сильний"];
    return { label: map[Math.min(4, s)], score: s };
  }

  function storageEstimateBytes() {
    let bytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        const v = localStorage.getItem(k) || "";
        bytes += (k.length + v.length) * 2;
      }
    } catch (_) {}
    return bytes;
  }

  return { migrateState, appendLog, passwordStrength, storageEstimateBytes };
})();
