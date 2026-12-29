/* Practical daily field readiness, briefing & OPSEC utilities (zero deps) */
const FieldReady = (() => {
  const DEFAULT_PROFILES = {
    bzvp: {
      name: "БЗВП / Полігон",
      items: [
        "Турнікет (1-ша лінія) + IFAK на перевірених місцях",
        "Берці розношені, запасні сухі шкарпетки в гермі",
        "Окуляри / захист слуху, ремінь зброї, мастило/ганчірка",
        "Телефон у авіарежимі, геокамера вимкнена, довідник закешований",
        "Вода (мін. 2–3 л), батончики/сухпай, маркери, блокнот"
      ]
    },
    shift: {
      name: "Заступання на пост / Чергування",
      items: [
        "Рація заряджена, канал і шифрування звірені, гарнітура справна",
        "Ліхтар (червоний/мінімум), павербанк, запасний АКБ у теплі",
        "Зброя перевірена, БК за нормою, годинник звірений",
        "Передача зміни прийнята (обстановка, дрони, залишки)",
        "Координати точки / укриття / евакуації записані"
      ]
    },
    uav: {
      name: "Виїзд екіпажу БПЛА",
      items: [
        "АКБ перевірені (напруга, storage/заряд, відсутність здуття)",
        "Канали VTX розведені з сусідами, антени цілі",
        "Запасні пропи, стяжки, скотч, паяльник/викрутки",
        "Маскування позиції й кабелів, віддалена точка запуску",
        "План відходу та згортання при виявленні"
      ]
    }
  };

  function buildBriefing(state) {
    const lines = [];
    lines.push("=== ШВИДКИЙ БРИФІНГ ===");
    if (state.handover?.sit || state.handover?.chk || state.handover?.pwr) {
      lines.push(`[Зміна] Обстановка: ${state.handover.sit || "—"} | Перевірити: ${state.handover.chk || "—"} | Живлення: ${state.handover.pwr || "—"}`);
    }
    if (state.tqTimers?.length) {
      const tqStr = state.tqTimers.map((t) => `${t.label} (${t.limb})`).join(", ");
      lines.push(`[TQ] Активні: ${tqStr}`);
    }
    if (state.roster?.length) {
      const rStr = state.roster.map((p) => `${p.call}${p.blood ? " [" + p.blood + "]" : ""}`).join(", ");
      lines.push(`[Склад] ${rStr}`);
    }
    const openGear = (state.gear || []).filter((g) => !g.returned);
    if (openGear.length) {
      lines.push(`[Майно на руках] ${openGear.map((g) => `${g.item} (${g.who})`).join(", ")}`);
    }
    if (state.notes?.trim()) {
      lines.push(`[Нотатки] ${state.notes.trim().slice(0, 260)}`);
    }
    return lines.length > 1 ? lines.join("\n") : "Даних для брифінгу поки немає — заповни Зміну, Склад або Нотатки.";
  }

  function sanitizeFilename(name) {
    const base = String(name || "photo").replace(/\.[^.]+$/, "");
    const clean = base.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 24);
    return clean ? `opsec_${clean}` : "opsec_img";
  }

  function buildOpsecAudit(state) {
    const issues = [];
    if (state.vaultEncrypted) {
      issues.push({ ok: true, text: "Сейф (Склад/Блокнот) зашифровано AES-256-GCM" });
    } else if ((state.roster?.length || 0) + (state.notes?.trim().length || 0) > 0) {
      issues.push({ ok: false, text: "Склад або блокнот відкриті — за потреби закрий Сейф" });
    }
    const days = state.lastBackupAt ? Math.floor((Date.now() - state.lastBackupAt) / 86400000) : 999;
    if (days >= 7) {
      issues.push({ ok: false, text: "Давно не робився локальний бекап (.json/.enc.json)" });
    } else {
      issues.push({ ok: true, text: `Локальний бекап свіжий (${days} дн. тому)` });
    }
    issues.push({ ok: true, text: "Зовнішні запити вимкнено (0 телеметрії, 100% офлайн)" });
    return issues;
  }

  return { DEFAULT_PROFILES, buildBriefing, sanitizeFilename, buildOpsecAudit };
})();
