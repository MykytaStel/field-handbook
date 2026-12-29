/* Field Handbook Main App — Offline-first state, cards, OPSEC, Navigation, Backup */
(() => {
  const STORAGE_KEY = "field_handbook_state_v1";
  const DEFAULT_CHECKLIST = [
    "Встановлено на домашній екран як PWA",
    "Протестовано в авіарежимі після перезавантаження телефону",
    "У камері вимкнено збереження геолокації",
    "Вимкнено автобекап фото/відео у хмару (iCloud / Google Photos)",
    "Встановлено PIN 6+ цифр і приховано прев'ю сповіщень на екрані блокування",
    "Зроблено резервний експорт бази (.json) на другий носій"
  ];

  let baseCards = [];
  let state = loadState();
  let ui = {
    tab: "handbook",
    category: "Усі",
    onlyUnmastered: false,
    search: "",
    viewMode: "list", // list | cards
    cardIndex: 0,
    quizRevealed: false,
    cleanedBatch: [],
    blitz: null,
    vtxBusy: []
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof FieldUI !== 'undefined') return FieldUI.migrateState(parsed);
        return {
          mastered: Array.isArray(parsed.mastered) ? parsed.mastered : [],
          bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
          srs: parsed.srs && typeof parsed.srs === "object" ? parsed.srs : {},
          customCards: Array.isArray(parsed.customCards) ? parsed.customCards : [],
          checklist: parsed.checklist && typeof parsed.checklist === "object" ? parsed.checklist : {},
          batteries: Array.isArray(parsed.batteries) ? parsed.batteries : [],
          tqTimers: Array.isArray(parsed.tqTimers) ? parsed.tqTimers : [],
          roster: Array.isArray(parsed.roster) ? parsed.roster : [],
          gear: Array.isArray(parsed.gear) ? parsed.gear : [],
          handover: parsed.handover && typeof parsed.handover === "object" ? parsed.handover : { sit: "", chk: "", pwr: "" },
          notes: typeof parsed.notes === "string" ? parsed.notes : "",
          vaultEncrypted: parsed.vaultEncrypted || null,
          uavEnabled: parsed.uavEnabled !== undefined ? Boolean(parsed.uavEnabled) : true,
          gloveMode: Boolean(parsed.gloveMode),
          vibrate: Boolean(parsed.vibrate),
          lastBackupAt: parsed.lastBackupAt || null,
          night: Boolean(parsed.night)
        };
      }
    } catch (_) {}
    return { mastered: [], bookmarks: [], srs: {}, customCards: [], checklist: {}, batteries: [], tqTimers: [], roster: [], gear: [], handover: { sit: "", chk: "", pwr: "" }, notes: "", vaultEncrypted: null, uavEnabled: true, gloveMode: false, vibrate: false, lastBackupAt: null, night: false };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      showToast("Не вдалося зберегти в localStorage");
    }
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 2200);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function allCards() {
    return [...state.customCards, ...baseCards];
  }

  function filteredCards() {
    const q = ui.search.trim().toLowerCase();
    return allCards().filter((c) => {
      if (ui.category === "★ Обрані" && !state.bookmarks.includes(c.id)) return false;
      if (ui.category !== "Усі" && ui.category !== "★ Обрані" && c.category !== ui.category) return false;
      if (ui.onlyUnmastered && state.mastered.includes(c.id)) return false;
      if (!q) return true;
      const hay = [
        c.title,
        c.summary || "",
        c.category || "",
        ...(c.steps || []),
        ...(c.tags || [])
      ].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  /* ---------- Handbook Rendering ---------- */
  function renderCategoryChips() {
    const cats = ["Усі", "★ Обрані", ...new Set(allCards().map((c) => c.category))];
    const wrap = document.getElementById("cat-chips");
    wrap.innerHTML = cats.map((cat) => `
      <button class="chip ${ui.category === cat ? "active" : ""}" data-cat="${escapeHtml(cat)}">
        ${escapeHtml(cat)}
      </button>
    `).join("");

    wrap.querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.category = btn.dataset.cat;
        ui.cardIndex = 0;
        ui.quizRevealed = false;
        renderHandbook();
      });
    });
  }

  function renderProgress() {
    const total = allCards().length;
    const done = allCards().filter((c) => state.mastered.includes(c.id)).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    document.getElementById("progress-label").textContent = `Засвоєно: ${done} / ${total}`;
    document.getElementById("progress-pct").textContent = `${pct}%`;
    document.getElementById("progress-fill").style.width = `${pct}%`;
  }

  function buildCardHtml(card, compact) {
    const isMastered = state.mastered.includes(card.id);
    const isCrit = card.priority === "Критично";
    const stepsHtml = (card.steps || [])
      .map((s) => `<li>${escapeHtml(s)}</li>`)
      .join("");

    const quizHtml = card.quiz_q ? `
      <div class="quiz-box">
        <p class="quiz-q">Самоперевірка: ${escapeHtml(card.quiz_q)}</p>
        ${
          compact
            ? `<button class="btn btn-sm" data-action="toggle-quiz" data-id="${escapeHtml(card.id)}">
                 ${ui.quizRevealed ? "Сховати відповідь" : "Показати відповідь"}
               </button>
               ${ui.quizRevealed ? `<p class="quiz-a">${escapeHtml(card.quiz_a || "")}</p>` : ""}`
            : `<details>
                 <summary class="muted" style="cursor:pointer;font-weight:600;">Показати відповідь</summary>
                 <p class="quiz-a">${escapeHtml(card.quiz_a || "")}</p>
               </details>`
        }
      </div>
    ` : "";

    return `
      <article class="kb-card ${isMastered ? "mastered" : ""}">
        <div class="kb-head">
          <div>
            <div class="kb-meta">
              <span class="tag">${escapeHtml(card.category)}</span>
              ${card.priority ? `<span class="tag ${isCrit ? "tag-crit" : ""}">${escapeHtml(card.priority)}</span>` : ""}
              ${card.custom ? `<span class="tag tag-custom">Локальна</span>` : ""}
            </div>
            <h3 class="kb-title">${escapeHtml(card.title)}</h3>
          </div>
          <button class="btn-star ${state.bookmarks.includes(card.id) ? "active" : ""}" type="button" data-action="star" data-id="${escapeHtml(card.id)}" title="В обране">${state.bookmarks.includes(card.id) ? "★" : "☆"}</button>
        </div>
        ${card.summary ? `<p class="kb-summary">${escapeHtml(card.summary)}</p>` : ""}
        ${card.diagram && typeof FieldDiagrams !== "undefined" ? `<div class="diagram-wrap">${FieldDiagrams.get(card.diagram)}</div>` : ""}
        <ul class="kb-steps">${stepsHtml}</ul>
        ${quizHtml}
        <div class="row" style="margin-top:10px;justify-content:space-between;">
          <button class="btn btn-sm ${isMastered ? "btn-ok" : ""}" data-action="master" data-id="${escapeHtml(card.id)}">
            ${isMastered ? "✓ Засвоєно" : "Позначити засвоєною"}
          </button>
          ${card.custom ? `<button class="btn btn-sm btn-danger" data-action="delete" data-id="${escapeHtml(card.id)}">Видалити</button>` : ""}
        </div>
      </article>
    `;
  }

  function renderHandbook() {
    renderCategoryChips();
    renderProgress();

    const list = filteredCards();
    const container = document.getElementById("kb-container");

    if (ui.blitz) {
      renderBlitz(container);
      return;
    }

    if (!list.length) {
      container.innerHTML = `<div class="panel muted">Нічого не знайдено за цим фільтром.</div>`;
      return;
    }

    if (ui.viewMode === "list") {
      container.innerHTML = list.map((c) => buildCardHtml(c, false)).join("");
    } else {
      if (ui.cardIndex >= list.length) ui.cardIndex = 0;
      if (ui.cardIndex < 0) ui.cardIndex = list.length - 1;
      const card = list[ui.cardIndex];
      container.innerHTML = `
        <div class="card-nav-bar">
          <button class="btn btn-sm" id="card-prev">← Попередня</button>
          <span class="mono muted">${ui.cardIndex + 1} / ${list.length}</span>
          <button class="btn btn-sm" id="card-next">Наступна →</button>
        </div>
        <div id="swipe-area">${buildCardHtml(card, true)}</div>
        <p class="muted" style="text-align:center;margin-top:6px;">Свайп вліво/вправо або стрілки клавіатури</p>
      `;

      document.getElementById("card-prev").addEventListener("click", () => stepCard(-1, list.length));
      document.getElementById("card-next").addEventListener("click", () => stepCard(1, list.length));

      let startX = 0;
      const swipe = document.getElementById("swipe-area");
      swipe.addEventListener("touchstart", (e) => { startX = e.changedTouches[0].screenX; }, { passive: true });
      swipe.addEventListener("touchend", (e) => {
        const dx = e.changedTouches[0].screenX - startX;
        if (Math.abs(dx) > 48) stepCard(dx < 0 ? 1 : -1, list.length);
      }, { passive: true });
    }

    container.querySelectorAll("[data-action='star']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        if (state.bookmarks.includes(id)) state.bookmarks = state.bookmarks.filter((x) => x !== id);
        else state.bookmarks.push(id);
        saveState();
        renderHandbook();
      });
    });

    container.querySelectorAll("[data-action='master']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        if (state.mastered.includes(id)) {
          state.mastered = state.mastered.filter((x) => x !== id);
        } else {
          state.mastered.push(id);
        }
        saveState();
        renderHandbook();
      });
    });

    container.querySelectorAll("[data-action='delete']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        state.customCards = state.customCards.filter((x) => x.id !== id);
        state.mastered = state.mastered.filter((x) => x !== id);
        saveState();
        showToast("Картку видалено");
        renderHandbook();
      });
    });

    container.querySelectorAll("[data-action='toggle-quiz']").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.quizRevealed = !ui.quizRevealed;
        renderHandbook();
      });
    });
  }

  function stepCard(delta, total) {
    ui.cardIndex = (ui.cardIndex + delta + total) % total;
    ui.quizRevealed = false;
    renderHandbook();
  }

  /* ---------- Blitz 5-Question Drill ---------- */
  function startBlitz() {
    const pool = allCards().filter((c) => c.quiz_q && c.quiz_a);
    const missed = pool.filter((c) => (state.srs[c.id] || 0) > 0).sort((a, b) => (state.srs[b.id] || 0) - (state.srs[a.id] || 0));
    const missedIds = new Set(missed.map((c) => c.id));
    const unmastered = pool.filter((c) => !missedIds.has(c.id) && !state.mastered.includes(c.id));
    const mastered = pool.filter((c) => !missedIds.has(c.id) && state.mastered.includes(c.id));
    const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
    const picked = [...missed, ...shuffle(unmastered), ...shuffle(mastered)].slice(0, 5);
    if (!picked.length) {
      showToast("Немає карток із питаннями");
      return;
    }
    ui.blitz = { cards: picked, index: 0, score: 0, revealed: false, finished: false };
    document.getElementById("btn-blitz").classList.add("btn-primary");
    renderHandbook();
  }

  function stopBlitz() {
    ui.blitz = null;
    document.getElementById("btn-blitz").classList.remove("btn-primary");
    renderHandbook();
  }

  function renderBlitz(container) {
    const b = ui.blitz;
    if (b.finished) {
      container.innerHTML = `
        <div class="blitz-box">
          <div class="blitz-head"><span>БЛІЦ-ТЕСТ ЗАВЕРШЕНО</span><span>${b.score} / ${b.cards.length}</span></div>
          <h3 class="kb-title">Результат: ${b.score} із ${b.cards.length}</h3>
          <p class="muted">Картки з правильними відповідями позначено як засвоєні.</p>
          <div class="row" style="margin-top:12px;">
            <button class="btn btn-primary btn-sm" id="blitz-retry" type="button">Нові 5 питань</button>
            <button class="btn btn-sm" id="blitz-exit" type="button">Повернутись до довідника</button>
          </div>
        </div>
      `;
      document.getElementById("blitz-retry").addEventListener("click", startBlitz);
      document.getElementById("blitz-exit").addEventListener("click", stopBlitz);
      return;
    }

    const card = b.cards[b.index];
    container.innerHTML = `
      <div class="blitz-box">
        <div class="blitz-head">
          <span>БЛІЦ-ТЕСТ • ${escapeHtml(card.category)}</span>
          <span>Питання ${b.index + 1} / ${b.cards.length}</span>
        </div>
        <h3 class="kb-title">${escapeHtml(card.title)}</h3>
        <div class="quiz-box">
          <p class="quiz-q">${escapeHtml(card.quiz_q)}</p>
          ${b.revealed ? `<p class="quiz-a">${escapeHtml(card.quiz_a)}</p>` : ""}
        </div>
        <div class="row" style="justify-content:space-between;margin-top:12px;">
          ${
            !b.revealed
              ? `<button class="btn btn-primary btn-sm" id="blitz-reveal" type="button">Показати відповідь</button>`
              : `<div class="row" style="gap:8px;">
                   <button class="btn btn-ok btn-sm" id="blitz-yes" type="button">✓ Знав</button>
                   <button class="btn btn-danger btn-sm" id="blitz-no" type="button">↺ Повторити</button>
                 </div>`
          }
          <button class="btn btn-sm" id="blitz-exit" type="button">Вийти</button>
        </div>
      </div>
    `;

    document.getElementById("blitz-exit").addEventListener("click", stopBlitz);
    const revBtn = document.getElementById("blitz-reveal");
    if (revBtn) {
      revBtn.addEventListener("click", () => {
        b.revealed = true;
        renderHandbook();
      });
    }
    const yesBtn = document.getElementById("blitz-yes");
    const noBtn = document.getElementById("blitz-no");
    if (yesBtn && noBtn) {
      yesBtn.addEventListener("click", () => {
        b.score += 1;
        if (state.srs[card.id]) { state.srs[card.id] = Math.max(0, state.srs[card.id] - 1); saveState(); }
        if (!state.mastered.includes(card.id)) {
          state.mastered.push(card.id);
          saveState();
        }
        advanceBlitz();
      });
      noBtn.addEventListener("click", () => {
        state.srs[card.id] = (state.srs[card.id] || 0) + 1;
        state.mastered = state.mastered.filter((x) => x !== card.id);
        saveState();
        advanceBlitz();
      });
    }
  }

  function advanceBlitz() {
    const b = ui.blitz;
    if (b.index + 1 >= b.cards.length) {
      b.finished = true;
    } else {
      b.index += 1;
      b.revealed = false;
    }
    renderHandbook();
  }


  /* ---------- OPSEC Batch Cleaner ---------- */
  function setupOpsec() {
    const input = document.getElementById("exif-input");
    const drop = document.getElementById("exif-drop");
    const qualityEl = document.getElementById("exif-quality");
    const qualityVal = document.getElementById("exif-quality-val");
    const listEl = document.getElementById("exif-results");
    const dlAllBtn = document.getElementById("exif-dl-all");

    qualityEl.addEventListener("input", () => {
      qualityVal.textContent = `${Math.round(Number(qualityEl.value) * 100)}%`;
    });

    drop.addEventListener("click", () => input.click());
    drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.style.borderColor = "var(--accent)"; });
    drop.addEventListener("dragleave", () => { drop.style.borderColor = ""; });
    drop.addEventListener("drop", (e) => {
      e.preventDefault();
      drop.style.borderColor = "";
      if (e.dataTransfer.files.length) processFiles(e.dataTransfer.files);
    });
    input.addEventListener("change", () => {
      if (input.files.length) processFiles(input.files);
      input.value = "";
    });

    async function processFiles(fileList) {
      ui.cleanedBatch = [];
      listEl.innerHTML = `<p class="muted">Очищення локально...</p>`;
      const q = Number(qualityEl.value) || 0.9;
      const results = [];

      for (const file of Array.from(fileList)) {
        try {
          const res = await OpsecExif.cleanImageFile(file, q);
          results.push(res);
        } catch (err) {
          results.push({ originalName: file.name, error: err.message });
        }
      }
      ui.cleanedBatch = results.filter((r) => !r.error);
      dlAllBtn.style.display = ui.cleanedBatch.length > 1 ? "inline-flex" : "none";

      listEl.innerHTML = results.map((r, idx) => {
        if (r.error) {
          return `<div class="file-item"><strong class="mono">${escapeHtml(r.originalName)}</strong><div class="muted">${escapeHtml(r.error)}</div></div>`;
        }
        const pills = r.findings.length
          ? r.findings.map((f) => `<span class="meta-pill">Видалено: ${escapeHtml(f)}</span>`).join("")
          : `<span class="meta-pill clean">Прихованих тегів не виявлено (перекодовано)</span>`;

        return `
          <div class="file-item">
            <div class="row" style="justify-content:space-between;">
              <div>
                <div class="mono" style="font-size:13px;">${escapeHtml(r.originalName)} → <strong>${escapeHtml(r.cleanName)}</strong></div>
                <div class="muted mono">${r.width}×${r.height} • ${(r.originalSize / 1024).toFixed(0)} КБ → ${(r.cleanSize / 1024).toFixed(0)} КБ</div>
              </div>
              <button class="btn btn-sm btn-primary" data-dl-idx="${idx}">Зберегти</button>
            </div>
            <div style="margin-top:6px;">${pills}</div>
          </div>
        `;
      }).join("");

      listEl.querySelectorAll("[data-dl-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const item = results[Number(btn.dataset.dlIdx)];
          if (item && item.blob) downloadBlob(item.blob, item.cleanName);
        });
      });
    }

    dlAllBtn.addEventListener("click", () => {
      ui.cleanedBatch.forEach((item, i) => {
        setTimeout(() => downloadBlob(item.blob, item.cleanName), i * 180);
      });
    });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- Navigation & Coordinates ---------- */
  function setupNavigation() {
    const latEl = document.getElementById("nav-lat");
    const lonEl = document.getElementById("nav-lon");
    const mgrsEl = document.getElementById("nav-mgrs");
    const uskXEl = document.getElementById("nav-usk-x");
    const uskYEl = document.getElementById("nav-usk-y");
    const outEl = document.getElementById("nav-coord-out");

    function renderCoordResult(lat, lon) {
      const m = NavMath.wgs84ToMgrs(lat, lon, 5);
      const usk = NavMath.wgs84ToUsk2000(lat, lon);
      latEl.value = lat.toFixed(6);
      lonEl.value = lon.toFixed(6);
      mgrsEl.value = m.mgrs;
      uskXEl.value = Math.round(usk.x);
      uskYEl.value = Math.round(usk.y);

      const wgsStr = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
      const utmStr = `${m.utm.zone}${m.utm.band} E ${Math.round(m.utm.easting)} N ${Math.round(m.utm.northing)}`;
      const uskStr = `X ${Math.round(usk.x)} Y ${Math.round(usk.y)}`;
      outEl.innerHTML = `
        <div class="result-line"><span>WGS-84</span><strong>${wgsStr}</strong><button class="btn btn-xs" type="button" data-copy="${escapeHtml(wgsStr)}">Коп.</button></div>
        <div class="result-line"><span>MGRS (1м)</span><strong>${m.mgrs}</strong><div class="row" style="gap:4px;"><button class="btn btn-xs" type="button" data-copy="${escapeHtml(m.mgrs)}">Коп.</button><button class="btn btn-xs" type="button" data-qr="${escapeHtml(m.mgrs)}">QR</button></div></div>
        <div class="result-line"><span>UTM</span><span>${utmStr}</span><button class="btn btn-xs" type="button" data-copy="${escapeHtml(utmStr)}">Коп.</button></div>
        <div class="result-line"><span>УСК-2000 (Зона ${usk.zone})</span><strong>${uskStr}</strong><button class="btn btn-xs" type="button" data-copy="${escapeHtml(uskStr)}">Коп.</button></div>
      `;
      outEl.querySelectorAll("[data-copy]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(btn.dataset.copy);
            showToast("Скопійовано");
          } catch (_) {
            showToast(btn.dataset.copy);
          }
        });
      });
      outEl.querySelectorAll("[data-qr]").forEach((btn) => {
        btn.addEventListener("click", () => openQrModal("Координата MGRS", btn.dataset.qr));
      });
    }

    document.getElementById("btn-from-wgs").addEventListener("click", () => {
      try {
        const lat = parseFloat(latEl.value.replace(",", "."));
        const lon = parseFloat(lonEl.value.replace(",", "."));
        if (Number.isNaN(lat) || Number.isNaN(lon)) throw new Error("Введи широту та довготу");
        renderCoordResult(lat, lon);
      } catch (e) {
        outEl.innerHTML = `<span style="color:var(--danger);">${escapeHtml(e.message)}</span>`;
      }
    });

    document.getElementById("btn-from-mgrs").addEventListener("click", () => {
      try {
        const pt = NavMath.mgrsToWgs84(mgrsEl.value);
        renderCoordResult(pt.lat, pt.lon);
      } catch (e) {
        outEl.innerHTML = `<span style="color:var(--danger);">${escapeHtml(e.message)}</span>`;
      }
    });

    document.getElementById("btn-from-usk").addEventListener("click", () => {
      try {
        const x = parseFloat(uskXEl.value);
        const y = parseFloat(uskYEl.value);
        if (Number.isNaN(x) || Number.isNaN(y)) throw new Error("Введи X (Північ) та Y (Схід із префіксом зони)");
        const pt = NavMath.usk2000ToWgs84(x, y);
        renderCoordResult(pt.lat, pt.lon);
      } catch (e) {
        outEl.innerHTML = `<span style="color:var(--danger);">${escapeHtml(e.message)}</span>`;
      }
    });

    // Azimuth & Compass
    const azInput = document.getElementById("az-val");
    const azType = document.getElementById("az-type");
    const declInput = document.getElementById("az-decl");
    const azOut = document.getElementById("az-out");
    const needle = document.getElementById("compass-needle");
    const backNeedle = document.getElementById("compass-back");

    function updateAzimuth() {
      const val = parseFloat(azInput.value);
      const decl = parseFloat(declInput.value) || 0;
      if (Number.isNaN(val)) return;

      let trueAz, magAz;
      if (azType.value === "mag") {
        magAz = NavMath.normalizeAngle(val);
        trueAz = NavMath.normalizeAngle(magAz + decl);
      } else {
        trueAz = NavMath.normalizeAngle(val);
        magAz = NavMath.normalizeAngle(trueAz - decl);
      }
      const backTrue = NavMath.normalizeAngle(trueAz + 180);
      const backMag = NavMath.normalizeAngle(magAz + 180);

      needle.setAttribute("transform", `rotate(${trueAz} 100 100)`);
      backNeedle.setAttribute("transform", `rotate(${backTrue} 100 100)`);

      azOut.innerHTML = `
        <div class="result-line"><span>Істинний (карта)</span><strong>${trueAz.toFixed(1)}°</strong></div>
        <div class="result-line"><span>Магнітний (компас)</span><strong>${magAz.toFixed(1)}°</strong></div>
        <div class="result-line"><span>Зворотний (іст. / магн.)</span><strong>${backTrue.toFixed(1)}° / ${backMag.toFixed(1)}°</strong></div>
      `;
    }

    [azInput, azType, declInput].forEach((el) => el.addEventListener("input", updateAzimuth));
    updateAzimuth();

    // Mil formula calculator
    const milSize = document.getElementById("mil-size");
    const milAngle = document.getElementById("mil-angle");
    const milScale = document.getElementById("mil-scale");
    const milOut = document.getElementById("mil-out");

    function updateMil() {
      const h = parseFloat(milSize.value);
      const y = parseFloat(milAngle.value);
      const scale = parseFloat(milScale.value) || 6000;
      if (!h || !y || y <= 0) {
        milOut.textContent = "Введи розмір цілі (м) та кут у тисячних";
        return;
      }
      // Exact factor: scale / (2*pi) -> ~954.9 for 6000, ~1018.6 for 6400; standard field formula uses 1000
      const distStd = (h * 1000) / y;
      const distExact = (h * (scale / (2 * Math.PI))) / y;
      milOut.innerHTML = `
        <div class="result-line"><span>Польова формула (H×1000/Y)</span><strong>${Math.round(distStd)} м</strong></div>
        <div class="result-line"><span>Точно для шкали ${scale}</span><span>${Math.round(distExact)} м</span></div>
      `;
    }

    [milSize, milAngle, milScale].forEach((el) => el.addEventListener("input", updateMil));
    document.querySelectorAll("#mil-presets [data-h]").forEach((btn) => {
      btn.addEventListener("click", () => {
        milSize.value = btn.dataset.h;
        updateMil();
      });
    });
    updateMil();
  }

  /* ---------- Base / Custom Cards / Checklist / Backup ---------- */
  function renderChecklist() {
    const wrap = document.getElementById("checklist-wrap");
    wrap.innerHTML = DEFAULT_CHECKLIST.map((label, idx) => {
      const checked = Boolean(state.checklist[idx]);
      return `
        <label class="check-item ${checked ? "done" : ""}">
          <input type="checkbox" data-chk="${idx}" ${checked ? "checked" : ""}>
          <span>${escapeHtml(label)}</span>
        </label>
      `;
    }).join("");

    wrap.querySelectorAll("input[type='checkbox']").forEach((box) => {
      box.addEventListener("change", () => {
        state.checklist[box.dataset.chk] = box.checked;
        saveState();
        renderChecklist();
      });
    });
  }

  /* ---------- UAV / Power & VTX Module ---------- */
  function applyUavVisibility() {
    const navBtn = document.getElementById("nav-btn-uav");
    const chk = document.getElementById("toggle-uav-module");
    if (chk) chk.checked = Boolean(state.uavEnabled);
    if (navBtn) navBtn.classList.toggle("hidden", !state.uavEnabled);
    if (!state.uavEnabled && ui.tab === "uav") {
      document.querySelector(".nav-btn[data-tab='handbook']")?.click();
    }
  }

  function renderBatteries() {
    const wrap = document.getElementById("bat-list");
    if (!wrap) return;
    if (!state.batteries.length) {
      wrap.innerHTML = `<p class="muted" style="margin:4px 0;">Поки порожньо. Додай збірку, щоб рахувати цикли локально.</p>`;
      return;
    }
    wrap.innerHTML = state.batteries.map((b) => `
      <div class="bat-row">
        <div>
          <strong class="mono">${escapeHtml(b.name)}</strong>
          <div class="muted mono">Циклів: ${b.cycles} • Статус: ${escapeHtml(b.status)}</div>
        </div>
        <div class="row" style="gap:6px;">
          <button class="btn btn-xs" type="button" data-bat-inc="${b.id}">+1 цикл</button>
          <button class="btn btn-xs" type="button" data-bat-st="${b.id}">Статус</button>
          <button class="btn btn-xs btn-danger" type="button" data-bat-del="${b.id}">×</button>
        </div>
      </div>
    `).join("");

    const statuses = ["OK", "Storage", "Знос"];
    wrap.querySelectorAll("[data-bat-inc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const b = state.batteries.find((x) => x.id === btn.dataset.batInc);
        if (b) { b.cycles += 1; saveState(); renderBatteries(); }
      });
    });
    wrap.querySelectorAll("[data-bat-st]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const b = state.batteries.find((x) => x.id === btn.dataset.batSt);
        if (b) {
          b.status = statuses[(statuses.indexOf(b.status) + 1) % statuses.length];
          saveState();
          renderBatteries();
        }
      });
    });
    wrap.querySelectorAll("[data-bat-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.batteries = state.batteries.filter((x) => x.id !== btn.dataset.batDel);
        saveState();
        renderBatteries();
      });
    });
  }

  function setupUav() {
    if (typeof UavTools === "undefined") return;

    const chemEl = document.getElementById("uav-chem");
    const mahEl = document.getElementById("uav-mah");
    const sEl = document.getElementById("uav-s");
    const pEl = document.getElementById("uav-p");
    const ampEl = document.getElementById("uav-amp");
    const packOut = document.getElementById("uav-pack-out");

    function updatePack() {
      const r = UavTools.calcPack({
        chemKey: chemEl.value,
        s: Number(sEl.value),
        p: Number(pEl.value),
        cellMah: Number(mahEl.value),
        loadAmp: Number(ampEl.value)
      });
      packOut.innerHTML = `
        <div class="result-line"><span>Конфігурація</span><strong>${r.config} (${r.totalMah} мА·год)</strong></div>
        <div class="result-line"><span>Повний / Номінал</span><strong>${r.vFull.toFixed(1)} В / ${r.vNom.toFixed(1)} В</strong></div>
        <div class="result-line"><span>Storage / Поріг під нав.</span><span>${r.vStor.toFixed(1)} В / ${r.vMin.toFixed(1)} В</span></div>
        <div class="result-line"><span>Енергія (робоча / повна)</span><span>${r.whUsable.toFixed(0)} / ${r.whTotal.toFixed(0)} Вт·год</span></div>
        <div class="result-line"><span>Орієнтовний час роботи</span><strong>~${r.minutes.toFixed(1)} хв</strong></div>
      `;
    }
    [chemEl, mahEl, sEl, pEl, ampEl].forEach((el) => el.addEventListener("input", updatePack));
    updatePack();

    // VTX 5.8 GHz Planner
    const bandEl = document.getElementById("vtx-band");
    const gridEl = document.getElementById("vtx-grid");
    const presetsEl = document.getElementById("vtx-presets");

    function renderVtx() {
      const cells = UavTools.findClearChannels(ui.vtxBusy, 35, bandEl.value);
      gridEl.innerHTML = cells.map((c) => `
        <button type="button" class="vtx-cell ${c.status}" data-freq="${c.freq}">
          <div class="vtx-ch">${c.ch}</div>
          <div class="vtx-f">${c.freq}</div>
        </button>
      `).join("");

      gridEl.querySelectorAll("[data-freq]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const f = Number(btn.dataset.freq);
          if (ui.vtxBusy.includes(f)) ui.vtxBusy = ui.vtxBusy.filter((x) => x !== f);
          else ui.vtxBusy.push(f);
          renderVtx();
        });
      });

      presetsEl.innerHTML = `
        <div class="result-line"><span>Зайняті (МГц)</span><span>${ui.vtxBusy.length ? ui.vtxBusy.sort((a,b)=>a-b).join(", ") : "не обрано"}</span></div>
        <div class="result-line"><span>3 екіпажі (IMD-чисті)</span><span>${UavTools.CREW_PRESETS[3].join(" · ")}</span></div>
        <div class="result-line"><span>4 екіпажі (IMD-чисті)</span><span>${UavTools.CREW_PRESETS[4].join(" · ")}</span></div>
      `;
    }

    bandEl.addEventListener("change", renderVtx);
    document.getElementById("vtx-clear").addEventListener("click", () => {
      ui.vtxBusy = [];
      renderVtx();
    });
    renderVtx();

    // Battery tracker form
    document.getElementById("bat-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("bat-name").value.trim();
      const status = document.getElementById("bat-status").value;
      if (!name) return;
      state.batteries.unshift({ id: "bat-" + Date.now(), name, status, cycles: 0 });
      saveState();
      e.target.reset();
      renderBatteries();
      showToast("Збірку додано");
    });

    // Module visibility toggle
    document.getElementById("toggle-uav-module").addEventListener("change", (e) => {
      state.uavEnabled = e.target.checked;
      saveState();
      applyUavVisibility();
      showToast(state.uavEnabled ? "Модуль БПЛА увімкнено" : "Модуль БПЛА приховано");
    });

    applyUavVisibility();
    renderBatteries();
  }

  /* ---------- Field Ops (Subtabs, TQ Timers, 9-Line/SALUTE, Notes, Diagnostics) ---------- */
  function renderTqTimers() {
    const wrap = document.getElementById("tq-list");
    if (!wrap || typeof FieldOps === "undefined") return;
    if (!state.tqTimers.length) {
      wrap.innerHTML = `<p class="muted" style="margin:4px 0;">Активних турнікетів немає.</p>`;
      return;
    }
    wrap.innerHTML = state.tqTimers.map((t) => {
      const mins = Math.floor((Date.now() - t.ts) / 60000);
      const isAlert = mins >= 120;
      return `
        <div class="tq-card ${isAlert ? "alert" : ""}">
          <div>
            <strong>${escapeHtml(t.label)} • ${escapeHtml(t.limb)}</strong>
            <div class="muted mono">Накладено: ${FieldOps.fmt24(t.ts)} ${isAlert ? "• >2 ГОД (ПЕРЕОЦІНКА!)" : ""}</div>
          </div>
          <div class="row" style="gap:8px;">
            <span class="tq-time" data-tq-ts="${t.ts}">${FieldOps.fmtElapsed(t.ts)}</span>
            <button class="btn btn-xs btn-danger" type="button" data-tq-del="${t.id}">×</button>
          </div>
        </div>
      `;
    }).join("");

    wrap.querySelectorAll("[data-tq-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tqTimers = state.tqTimers.filter((x) => x.id !== btn.dataset.tqDel);
        saveState();
        renderTqTimers();
      });
    });
  }

  function setupFieldOps() {
    if (typeof FieldOps === "undefined") return;

    // Sub-tabs inside Field/OPSEC tab
    document.querySelectorAll("[data-subtab]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const target = chip.dataset.subtab;
        document.querySelectorAll("[data-subtab]").forEach((c) => c.classList.toggle("active", c === chip));
        document.querySelectorAll(".sub-panel").forEach((p) => {
          p.style.display = p.id === `sub-${target}` ? "block" : "none";
        });
      });
    });

    // Tourniquet Timers
    document.getElementById("btn-add-tq").addEventListener("click", () => {
      const label = document.getElementById("tq-label").value.trim() || `Поранений #${state.tqTimers.length + 1}`;
      const limb = document.getElementById("tq-limb").value;
      state.tqTimers.unshift({ id: "tq-" + Date.now(), label, limb, ts: Date.now() });
      saveState();
      renderTqTimers();
      showToast(`Час TQ зафіксовано: ${FieldOps.fmt24(Date.now())}`);
    });

    document.getElementById("btn-clear-tq").addEventListener("click", () => {
      if (!state.tqTimers.length) return;
      if (!confirm("Очистити всі записи таймера турнікетів?")) return;
      state.tqTimers = [];
      saveState();
      renderTqTimers();
    });

    renderTqTimers();
    setInterval(() => {
      document.querySelectorAll("[data-tq-ts]").forEach((el) => {
        el.textContent = FieldOps.fmtElapsed(Number(el.dataset.tqTs));
      });
    }, 1000);

    // 9-Line MEDEVAC Builder
    const r9Ids = ["r9-mgrs", "r9-freq", "r9-prio", "r9-litter", "r9-sec", "r9-mark", "r9-mist"];
    const r9Out = document.getElementById("r9-out");
    function updateR9() {
      r9Out.textContent = FieldOps.build9Line({
        mgrs: document.getElementById("r9-mgrs").value.trim(),
        freq: document.getElementById("r9-freq").value.trim(),
        prio: document.getElementById("r9-prio").value,
        litter: document.getElementById("r9-litter").value.trim(),
        sec: document.getElementById("r9-sec").value,
        mark: document.getElementById("r9-mark").value,
        mist: document.getElementById("r9-mist").value.trim()
      });
    }
    r9Ids.forEach((id) => document.getElementById(id).addEventListener("input", updateR9));
    document.getElementById("btn-pull-mgrs").addEventListener("click", () => {
      const m = document.getElementById("nav-mgrs").value.trim();
      if (!m) { showToast("Спочатку розрахуй MGRS у Навігації"); return; }
      document.getElementById("r9-mgrs").value = m;
      document.getElementById("sal-l").value = m;
      updateR9();
      updateSalute();
      showToast("MGRS підтягнуто");
    });
    document.getElementById("btn-copy-r9").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(r9Out.textContent); showToast("9-Line скопійовано"); }
      catch (_) { showToast("Виділи текст вручну"); }
    });
    updateR9();

    // SALUTE Builder
    const salIds = ["sal-s", "sal-a", "sal-l", "sal-e"];
    const salOut = document.getElementById("sal-out");
    function updateSalute() {
      salOut.textContent = FieldOps.buildSalute({
        size: document.getElementById("sal-s").value.trim(),
        activity: document.getElementById("sal-a").value.trim(),
        location: document.getElementById("sal-l").value.trim(),
        equip: document.getElementById("sal-e").value.trim()
      });
    }
    salIds.forEach((id) => document.getElementById(id).addEventListener("input", updateSalute));
    document.getElementById("btn-copy-sal").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(salOut.textContent); showToast("SALUTE скопійовано"); }
      catch (_) { showToast("Виділи текст вручну"); }
    });
    updateSalute();

    // Scratchpad
    const notesEl = document.getElementById("field-notes");
    const notesSt = document.getElementById("notes-status");
    notesEl.value = state.notes || "";
    notesEl.addEventListener("input", () => {
      state.notes = notesEl.value;
      saveState();
      notesSt.textContent = `Збережено о ${FieldOps.fmt24(Date.now())}`;
    });
    document.getElementById("btn-copy-notes").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(notesEl.value); showToast("Нотатки скопійовано"); }
      catch (_) { showToast("Виділи текст вручну"); }
    });

    // Offline Self-Test
    document.getElementById("btn-run-diag").addEventListener("click", async () => {
      const box = document.getElementById("diag-results");
      box.innerHTML = `<p class="muted">Перевірка модулів...</p>`;
      const rows = await FieldOps.runOfflineDiagnostics();
      box.innerHTML = rows.map((r) => `
        <div class="diag-row">
          <div>
            <strong>${escapeHtml(r.name)}</strong>
            <div class="muted mono">${escapeHtml(r.detail)}</div>
          </div>
          <span class="${r.ok ? "diag-ok" : "diag-fail"}">${r.ok ? "OK" : "FAIL"}</span>
        </div>
      `).join("");
    });
  }

  /* ---------- v2.0 Modules: QR, Geodesy+, FTB, Radio Horizon, Squad, Vault, Glove/Vibrate ---------- */
  function buzz(pattern = 40) {
    if (state.vibrate && navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (_) {}
    }
  }

  function openQrModal(title, text) {
    if (typeof OfflineQR === "undefined") return;
    try {
      const svg = OfflineQR.toSvg(text, 220);
      document.getElementById("qr-title").textContent = title;
      document.getElementById("qr-svg-wrap").innerHTML = svg;
      document.getElementById("qr-caption").textContent = text;
      document.getElementById("qr-modal").classList.add("open");
    } catch (e) {
      showToast(e.message);
    }
  }

  function checkBackupReminder() {
    const el = document.getElementById("backup-warn");
    if (!el) return;
    const hasPersonal = state.customCards.length || state.notes.trim() || state.roster.length || state.batteries.length;
    if (!hasPersonal) { el.style.display = "none"; return; }
    const days = state.lastBackupAt ? Math.floor((Date.now() - state.lastBackupAt) / 86400000) : 999;
    if (days >= 7) {
      el.textContent = state.lastBackupAt
        ? `Нагадування: останній бекап був ${days} дн. тому — зроби експорт (.json).`
        : `Нагадування: у тебе є локальні нотатки/склад — зроби резервний експорт (.json).`;
      el.style.display = "block";
    } else {
      el.style.display = "none";
    }
  }

  function applyVaultUI() {
    const locked = Boolean(state.vaultEncrypted);
    const lockBox = document.getElementById("squad-vault-lock");
    const squadBody = document.getElementById("squad-content");
    const notesEl = document.getElementById("field-notes");
    if (lockBox) lockBox.style.display = locked ? "block" : "none";
    if (squadBody) squadBody.style.display = locked ? "none" : "block";
    if (notesEl) {
      notesEl.disabled = locked;
      notesEl.placeholder = locked ? "Сейф заблоковано — відкрий у вкладці Відділення" : "Швидкі нотатки, орієнтири, списки спорядження...";
    }
  }

  function renderRosterAndGear() {
    const rWrap = document.getElementById("roster-list");
    if (rWrap) {
      rWrap.innerHTML = state.roster.length
        ? state.roster.map((p) => `
            <div class="bat-row">
              <div>
                <strong class="mono">${escapeHtml(p.call)}</strong> ${p.blood ? `<span class="tag tag-crit">${escapeHtml(p.blood)}</span>` : ""}
                <div class="muted mono">${escapeHtml([p.gear, p.note].filter(Boolean).join(" • ") || "—")}</div>
              </div>
              <button class="btn btn-xs btn-danger" type="button" data-ros-del="${p.id}">×</button>
            </div>
          `).join("")
        : `<p class="muted" style="margin:4px 0;">Список порожній. Дані зберігаються лише на цьому пристрої.</p>`;

      rWrap.querySelectorAll("[data-ros-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.roster = state.roster.filter((x) => x.id !== btn.dataset.rosDel);
          saveState();
          renderRosterAndGear();
        });
      });
    }

    const gWrap = document.getElementById("gear-list");
    if (gWrap) {
      gWrap.innerHTML = state.gear.length
        ? state.gear.map((g) => `
            <div class="bat-row">
              <div>
                <strong class="mono">${escapeHtml(g.item)}</strong>
                <div class="muted mono">У кого: ${escapeHtml(g.who)} • ${g.returned ? "Повернуто" : "На руках"}</div>
              </div>
              <div class="row" style="gap:6px;">
                <button class="btn btn-xs ${g.returned ? "btn-ok" : ""}" type="button" data-gear-tog="${g.id}">${g.returned ? "✓" : "Повернути"}</button>
                <button class="btn btn-xs btn-danger" type="button" data-gear-del="${g.id}">×</button>
              </div>
            </div>
          `).join("")
        : `<p class="muted" style="margin:4px 0;">Облік спільного майна порожній.</p>`;

      gWrap.querySelectorAll("[data-gear-tog]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const item = state.gear.find((x) => x.id === btn.dataset.gearTog);
          if (item) { item.returned = !item.returned; saveState(); renderRosterAndGear(); }
        });
      });
      gWrap.querySelectorAll("[data-gear-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.gear = state.gear.filter((x) => x.id !== btn.dataset.gearDel);
          saveState();
          renderRosterAndGear();
        });
      });
    }
  }

  function setupV2Modules() {
    // Persistent storage request (protects PWA cache on Android/iOS)
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }

    // Glove mode & vibration toggles
    document.body.classList.toggle("glove", Boolean(state.gloveMode));
    const gloveChk = document.getElementById("toggle-glove-mode");
    const vibChk = document.getElementById("toggle-vibrate");
    if (gloveChk) {
      gloveChk.checked = Boolean(state.gloveMode);
      gloveChk.addEventListener("change", () => {
        state.gloveMode = gloveChk.checked;
        document.body.classList.toggle("glove", state.gloveMode);
        saveState();
      });
    }
    if (vibChk) {
      vibChk.checked = Boolean(state.vibrate);
      vibChk.addEventListener("change", () => {
        state.vibrate = vibChk.checked;
        saveState();
        if (state.vibrate) buzz(50);
      });
    }

    // QR modal close
    const qrModal = document.getElementById("qr-modal");
    document.getElementById("qr-close").addEventListener("click", () => qrModal.classList.remove("open"));
    qrModal.addEventListener("click", (e) => { if (e.target === qrModal) qrModal.classList.remove("open"); });

    // QR triggers on 9-Line & SALUTE
    document.getElementById("btn-qr-r9").addEventListener("click", () => {
      const short = `9L:${document.getElementById("r9-mgrs").value.trim()}|${document.getElementById("r9-prio").value.slice(0,1)}|${document.getElementById("r9-litter").value.trim()}|${document.getElementById("r9-sec").value.slice(0,1)}`;
      openQrModal("9-Line (стислий QR)", short);
    });
    document.getElementById("btn-qr-sal").addEventListener("click", () => {
      const short = `SALUTE:${document.getElementById("sal-s").value.trim()}|${document.getElementById("sal-a").value.trim()}|${document.getElementById("sal-l").value.trim()}`;
      openQrModal("SALUTE (QR)", short);
    });

    // DMR / Password / Callsign Generator
    const kgOut = document.getElementById("keygen-out");
    document.querySelectorAll("[data-gen]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (typeof SquadTools === "undefined") return;
        const mode = btn.dataset.gen;
        let val = "";
        if (mode === "hex10") val = SquadTools.randomHex(10);
        else if (mode === "hex40") val = SquadTools.randomHex(40);
        else if (mode === "hex64") val = SquadTools.randomHex(64);
        else if (mode === "pass") val = SquadTools.randomPassword(16);
        else if (mode === "call") val = SquadTools.randomCallsigns(4).join(", ");
        kgOut.style.display = "block";
        kgOut.innerHTML = `<div class="result-line"><strong>${escapeHtml(val)}</strong><button class="btn btn-xs" type="button" id="kg-copy">Коп.</button></div>`;
        document.getElementById("kg-copy").addEventListener("click", async () => {
          try { await navigator.clipboard.writeText(val); showToast("Скопійовано"); } catch (_) {}
        });
      });
    });

    // TCCC DD-1380 Builder
    const ddIds = ["dd-call", "dd-mech", "dd-zone", "dd-avpu", "dd-meds"];
    const ddOut = document.getElementById("dd-out");
    function updateDD() {
      if (typeof SquadTools === "undefined") return;
      ddOut.textContent = SquadTools.buildDD1380({
        callsign: document.getElementById("dd-call").value.trim(),
        time: FieldOps.fmt24(Date.now()),
        mech: document.getElementById("dd-mech").value,
        zone: document.getElementById("dd-zone").value.trim(),
        tq: state.tqTimers.length ? state.tqTimers.map((t) => `${t.limb} ${FieldOps.fmt24(t.ts)}`).join(", ") : "Не накладався",
        avpu: document.getElementById("dd-avpu").value,
        meds: document.getElementById("dd-meds").value.trim()
      });
    }
    ddIds.forEach((id) => document.getElementById(id).addEventListener("input", updateDD));
    updateDD();
    document.getElementById("btn-copy-dd").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(ddOut.textContent); showToast("DD-1380 скопійовано"); } catch (_) {}
    });
    document.getElementById("btn-qr-dd").addEventListener("click", () => {
      const compact = `TCCC:${document.getElementById("dd-call").value.trim()}|${document.getElementById("dd-zone").value.trim()}|${document.getElementById("dd-avpu").value.slice(0,1)}|${document.getElementById("dd-meds").value.trim()}`;
      openQrModal("DD-1380 (QR)", compact.slice(0, 120));
    });

    // Shift Schedule Generator
    const shPre = document.getElementById("sh-pre");
    const shOut = document.getElementById("sh-out");
    function runShifts(totalH) {
      try {
        const raw = document.getElementById("sh-members").value.trim() || state.roster.map((p) => p.call).join(", ");
        const rows = SquadTools.generateShifts({
          members: raw.split(","),
          startHour: Number(document.getElementById("sh-start").value) || 0,
          shiftHours: Number(document.getElementById("sh-step").value) || 2,
          totalHours: totalH
        });
        shPre.textContent = rows.map((r) => `${r.span}  →  ${r.who}`).join("\n");
        shOut.style.display = "block";
      } catch (e) {
        showToast(e.message);
      }
    }
    document.getElementById("btn-gen-shifts24").addEventListener("click", () => runShifts(24));
    document.getElementById("btn-gen-shifts48").addEventListener("click", () => runShifts(48));
    document.getElementById("btn-copy-shifts").addEventListener("click", async () => {
      if (!shPre.textContent) return;
      try { await navigator.clipboard.writeText(shPre.textContent); showToast("Графік скопійовано"); } catch (_) {}
    });
    document.getElementById("btn-qr-shifts").addEventListener("click", () => {
      if (!shPre.textContent) { showToast("Спочатку згенеруй графік"); return; }
      openQrModal("Графік (перші зміни)", shPre.textContent.slice(0, 120));
    });

    // Roster & Gear forms
    document.getElementById("roster-form").addEventListener("submit", (e) => {
      e.preventDefault();
      state.roster.push({
        id: "ros-" + Date.now(),
        call: document.getElementById("ros-call").value.trim(),
        blood: document.getElementById("ros-blood").value.trim(),
        gear: document.getElementById("ros-gear").value.trim(),
        note: document.getElementById("ros-note").value.trim()
      });
      saveState();
      e.target.reset();
      renderRosterAndGear();
      renderOpsecAudit();
      showToast("Додано у відділення");
    });
    document.getElementById("gear-form").addEventListener("submit", (e) => {
      e.preventDefault();
      state.gear.unshift({
        id: "gr-" + Date.now(),
        item: document.getElementById("gear-item").value.trim(),
        who: document.getElementById("gear-who").value.trim(),
        returned: false
      });
      saveState();
      e.target.reset();
      renderFilteredGear();
    });

    // Handover persistence
    const hoSit = document.getElementById("ho-sit");
    const hoChk = document.getElementById("ho-chk");
    const hoPwr = document.getElementById("ho-pwr");
    hoSit.value = state.handover.sit || "";
    hoChk.value = state.handover.chk || "";
    hoPwr.value = state.handover.pwr || "";
    [hoSit, hoChk, hoPwr].forEach((el) => el.addEventListener("input", () => {
      state.handover = { sit: hoSit.value, chk: hoChk.value, pwr: hoPwr.value };
      saveState();
    }));
    document.getElementById("btn-copy-ho").addEventListener("click", async () => {
      const txt = `=== ПЕРЕДАЧА ЗМІНИ ===\nОбстановка: ${hoSit.value || "—"}\nПеревірити: ${hoChk.value || "—"}\nЖивлення/зв'язок: ${hoPwr.value || "—"}`;
      try { await navigator.clipboard.writeText(txt); showToast("Передачу зміни скопійовано"); } catch (_) {}
    });

    // Local Vault (AES-256-GCM lock/unlock for notes + squad)
    document.getElementById("btn-vault-lock").addEventListener("click", async () => {
      const pass = prompt("Встанови пароль для блокування Сейфа (Блокнот + Відділення):");
      if (!pass || !pass.trim()) return;
      try {
        const secret = { notes: state.notes, roster: state.roster, gear: state.gear, handover: state.handover };
        state.vaultEncrypted = await BackupCrypto.encryptJson(secret, pass.trim());
        state.notes = "";
        state.roster = [];
        state.gear = [];
        state.handover = { sit: "", chk: "", pwr: "" };
        saveState();
        document.getElementById("field-notes").value = "";
        renderRosterAndGear();
        applyVaultUI();
        showToast("Сейф заблоковано (AES-256-GCM)");
      } catch (e) {
        showToast(e.message);
      }
    });

    document.getElementById("btn-vault-unlock").addEventListener("click", async () => {
      const pass = document.getElementById("vault-unlock-pass").value.trim();
      if (!pass || !state.vaultEncrypted) return;
      try {
        const secret = await BackupCrypto.decryptJson(state.vaultEncrypted, pass);
        state.notes = secret.notes || "";
        state.roster = Array.isArray(secret.roster) ? secret.roster : [];
        state.gear = Array.isArray(secret.gear) ? secret.gear : [];
        state.handover = secret.handover || { sit: "", chk: "", pwr: "" };
        state.vaultEncrypted = null;
        saveState();
        document.getElementById("vault-unlock-pass").value = "";
        document.getElementById("field-notes").value = state.notes;
        hoSit.value = state.handover.sit || "";
        hoChk.value = state.handover.chk || "";
        hoPwr.value = state.handover.pwr || "";
        renderRosterAndGear();
        applyVaultUI();
        showToast("Сейф відкрито");
      } catch (_) {
        showToast("Невірний пароль сейфа");
      }
    });

    // Direct Geodesy
    document.getElementById("btn-calc-dir").addEventListener("click", () => {
      const out = document.getElementById("dir-out");
      try {
        const p1 = NavMath.parseAnyCoord(document.getElementById("dir-start").value);
        const az = parseFloat(document.getElementById("dir-az").value);
        const d = parseFloat(document.getElementById("dir-dist").value);
        const p2 = NavMath.directPoint(p1.lat, p1.lon, az, d);
        const m2 = NavMath.wgs84ToMgrs(p2.lat, p2.lon, 5);
        out.innerHTML = `
          <div class="result-line"><span>Ціль WGS-84</span><strong>${p2.lat.toFixed(6)}, ${p2.lon.toFixed(6)}</strong></div>
          <div class="result-line"><span>Ціль MGRS</span><strong>${m2.mgrs}</strong><button class="btn btn-xs" type="button" id="dir-qr">QR</button></div>
        `;
        document.getElementById("dir-qr").addEventListener("click", () => openQrModal("Ціль MGRS", m2.mgrs));
      } catch (e) {
        out.innerHTML = `<span style="color:var(--danger);">${escapeHtml(e.message)}</span>`;
      }
    });

    // Inverse Geodesy
    document.getElementById("btn-calc-inv").addEventListener("click", () => {
      const out = document.getElementById("inv-out");
      try {
        const a = NavMath.parseAnyCoord(document.getElementById("inv-a").value);
        const b = NavMath.parseAnyCoord(document.getElementById("inv-b").value);
        const r = NavMath.inversePoints(a.lat, a.lon, b.lat, b.lon);
        const decl = parseFloat(document.getElementById("az-decl").value) || 0;
        const mag = NavMath.normalizeAngle(r.bearing - decl);
        out.innerHTML = `
          <div class="result-line"><span>Відстань</span><strong>${r.dist >= 1000 ? (r.dist / 1000).toFixed(2) + " км" : Math.round(r.dist) + " м"} (${Math.round(r.dist)} м)</strong></div>
          <div class="result-line"><span>Істинний азимут</span><strong>${r.bearing.toFixed(1)}°</strong></div>
          <div class="result-line"><span>Магнітний (з попр. ${decl}°)</span><strong>${mag.toFixed(1)}°</strong></div>
        `;
      } catch (e) {
        out.innerHTML = `<span style="color:var(--danger);">${escapeHtml(e.message)}</span>`;
      }
    });

    // Flash-to-Bang Timer
    let ftbStart = null;
    const ftbBtn = document.getElementById("btn-ftb");
    const ftbOut = document.getElementById("ftb-out");
    ftbBtn.addEventListener("click", () => {
      if (ftbStart === null) {
        ftbStart = performance.now();
        ftbBtn.textContent = "СТОП (ЗВУК!)";
        ftbBtn.classList.add("running");
        ftbOut.textContent = "Відлік іде...";
        buzz(30);
      } else {
        const sec = (performance.now() - ftbStart) / 1000;
        ftbStart = null;
        ftbBtn.textContent = "СТАРТ (СПАЛАХ)";
        ftbBtn.classList.remove("running");
        const temp = parseFloat(document.getElementById("ftb-temp").value) || 15;
        const meters = NavMath.flashToBangMeters(sec, temp);
        ftbOut.innerHTML = `
          <div class="result-line"><span>Час затримки</span><strong>${sec.toFixed(2)} с</strong></div>
          <div class="result-line"><span>Орієнтовна відстань</span><strong>~${meters} м (${(meters / 1000).toFixed(2)} км)</strong></div>
        `;
        buzz([40, 40, 40]);
      }
    });

    // Radio Horizon Calculator
    const rh1 = document.getElementById("rh-h1");
    const rh2 = document.getElementById("rh-h2");
    const rhOut = document.getElementById("rh-out");
    function updateRH() {
      const r = NavMath.radioHorizonKm(parseFloat(rh1.value) || 0, parseFloat(rh2.value) || 0);
      rhOut.innerHTML = `
        <div class="result-line"><span>Радіогоризонт (УКХ / БПЛА)</span><strong>~${r.radioKm.toFixed(1)} км</strong></div>
        <div class="result-line"><span>Оптична пряма видимість</span><span>~${r.opticalKm.toFixed(1)} км</span></div>
      `;
    }
    [rh1, rh2].forEach((el) => el.addEventListener("input", updateRH));
    updateRH();

    renderRosterAndGear();
    applyVaultUI();
    checkBackupReminder();
  }


  function applyUiPrefs() {
    document.body.classList.remove("font-sm", "font-md", "font-lg", "font-xl");
    document.body.classList.add("font-" + (state.fontScale || "md"));
    document.body.classList.toggle("night-contrast", state.nightProfile === "contrast");
    document.body.classList.toggle("compact", Boolean(state.compactList));
  }

  function updateTqBar() {
    const bar = document.getElementById("tq-live-bar");
    if (!bar || typeof FieldOps === "undefined") return;
    if (!state.tqTimers || !state.tqTimers.length) {
      bar.classList.remove("show");
      return;
    }
    const first = state.tqTimers[0];
    bar.textContent = `TQ: ${first.label} (${first.limb}) • ${FieldOps.fmtElapsed(first.ts)} — натисни для деталей`;
    bar.classList.add("show");
    bar.onclick = () => {
      document.querySelector(".nav-btn[data-tab='opsec']")?.click();
      document.querySelector("[data-subtab='tq']")?.click();
    };
  }

  function renderSettingsAndStats() {
    const srsBox = document.getElementById("srs-stats");
    if (srsBox && typeof SrsEngine !== "undefined") {
      const stats = SrsEngine.categoryStats(allCards(), state.mastered, state.srs || {});
      srsBox.innerHTML = stats.map((s) => {
        const pct = s.total ? Math.round((s.mastered / s.total) * 100) : 0;
        return `<div class="result-line"><span>${escapeHtml(s.category)}</span><span>${s.mastered}/${s.total} (${pct}%) ${s.lapses ? "• помилок: " + s.lapses : ""}</span></div>`;
      }).join("");
    }
    const stInfo = document.getElementById("storage-info");
    if (stInfo && typeof FieldUI !== "undefined") {
      const kb = (FieldUI.storageEstimateBytes() / 1024).toFixed(1);
      stInfo.textContent = `localStorage: ~${kb} КБ • Схема v${state.schemaVersion || 2} • Карток: ${allCards().length}`;
    }
    const logBox = document.getElementById("sec-log");
    if (logBox) {
      const logs = state.securityLog && state.securityLog.length ? state.securityLog : ["Подій ще немає"];
      logBox.innerHTML = logs.slice().reverse().map((l) => `<div class="result-line"><span>${escapeHtml(l)}</span></div>`).join("");
    }
  }

  function setupV24Modules() {
    applyUiPrefs();
    updateTqBar();
    setInterval(updateTqBar, 1000);

    const fontEl = document.getElementById("set-font");
    const npEl = document.getElementById("set-night-prof");
    const compEl = document.getElementById("set-compact");
    const roEl = document.getElementById("set-readonly");
    const alEl = document.getElementById("set-autolock");

    if (fontEl) {
      fontEl.value = state.fontScale || "md";
      fontEl.addEventListener("change", () => { state.fontScale = fontEl.value; saveState(); applyUiPrefs(); });
    }
    if (npEl) {
      npEl.value = state.nightProfile || "soft";
      npEl.addEventListener("change", () => { state.nightProfile = npEl.value; saveState(); applyUiPrefs(); });
    }
    if (compEl) {
      compEl.checked = Boolean(state.compactList);
      compEl.addEventListener("change", () => { state.compactList = compEl.checked; saveState(); applyUiPrefs(); });
    }
    if (roEl) {
      roEl.checked = Boolean(state.readOnly);
      roEl.addEventListener("change", () => { state.readOnly = roEl.checked; saveState(); showToast(state.readOnly ? "Режим Тільки читання" : "Редагування увімкнено"); });
    }
    if (alEl) {
      alEl.value = String(state.vaultAutoLockMin || 0);
      alEl.addEventListener("change", () => { state.vaultAutoLockMin = Number(alEl.value) || 0; saveState(); });
    }

    // v2.2 Geodesy+
    document.getElementById("btn-dd-dms")?.addEventListener("click", () => {
      const lat = parseFloat(document.getElementById("nav-lat").value) || 50.4501;
      const lon = parseFloat(document.getElementById("nav-lon").value) || 30.5234;
      const out = document.getElementById("v22-conv-out");
      out.style.display = "block";
      out.innerHTML = `<div class="result-line"><span>DMS</span><strong>${NavPlus.degToDms(lat, true)} ${NavPlus.degToDms(lon, false)}</strong></div>`;
    });
    document.getElementById("btn-az-mils")?.addEventListener("click", () => {
      const az = parseFloat(document.getElementById("az-val").value) || 0;
      const out = document.getElementById("v22-conv-out");
      out.style.display = "block";
      out.innerHTML = `<div class="result-line"><span>6000 / 6400</span><strong>${NavPlus.degToMils(az, 6000).toFixed(0)} / ${NavPlus.degToMils(az, 6400).toFixed(0)}</strong></div>`;
    });
    document.getElementById("btn-calc-mid")?.addEventListener("click", () => {
      try {
        const a = NavMath.parseAnyCoord(document.getElementById("mid-a").value);
        const b = NavMath.parseAnyCoord(document.getElementById("mid-b").value);
        const m = NavPlus.midpoint(a.lat, a.lon, b.lat, b.lon);
        const mg = NavMath.wgs84ToMgrs(m.lat, m.lon, 4);
        document.getElementById("v22-shift-out").innerHTML = `<div class="result-line"><span>Середина</span><strong>${mg.mgrs}</strong></div>`;
      } catch (e) { showToast(e.message); }
    });
    document.getElementById("btn-calc-shift")?.addEventListener("click", () => {
      try {
        const a = NavMath.parseAnyCoord(document.getElementById("mid-a").value);
        const br = parseFloat(document.getElementById("az-val").value) || 0;
        const r = parseFloat(document.getElementById("sh-right").value) || 0;
        const add = parseFloat(document.getElementById("sh-add").value) || 0;
        const pt = NavPlus.fireShift(a.lat, a.lon, br, r, add);
        const mg = NavMath.wgs84ToMgrs(pt.lat, pt.lon, 4);
        document.getElementById("v22-shift-out").innerHTML = `<div class="result-line"><span>Нова точка</span><strong>${mg.mgrs}</strong></div>`;
      } catch (e) { showToast(e.message); }
    });
    document.getElementById("btn-calc-march")?.addEventListener("click", () => {
      const sl = NavPlus.slopeCalc(document.getElementById("sl-dist").value, document.getElementById("sl-elev").value);
      const mh = NavPlus.marchTimeHours(parseFloat(document.getElementById("march-km").value) || 0, Math.max(0, parseFloat(document.getElementById("sl-elev").value) || 0), parseFloat(document.getElementById("march-kg").value) || 12);
      document.getElementById("v22-march-out").innerHTML = `<div class="result-line"><span>Похил</span><strong>${sl.angleDeg.toFixed(1)}° (${sl.pct.toFixed(1)}%)</strong></div><div class="result-line"><span>Час маршу</span><strong>~${mh.toFixed(1)} год</strong></div>`;
    });
    document.getElementById("btn-mgrs-drill")?.addEventListener("click", () => {
      const q = NavPlus.randomMgrsDrill();
      document.getElementById("v22-march-out").innerHTML = `<div class="result-line"><span>Тренажер MGRS</span><strong>${q}</strong></div>`;
    });

    // v2.3 CSV export for gear
    document.getElementById("btn-csv-gear")?.addEventListener("click", () => {
      const csv = SquadPlus.gearToCsv(state.gear);
      downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), "squad-gear.csv");
      showToast("CSV майна збережено");
    });

    // Keyboard shortcuts (/ search, n night)
    window.addEventListener("keydown", (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      if (e.key === "/") { e.preventDefault(); document.getElementById("kb-search")?.focus(); }
      if (e.key.toLowerCase() === "n") { state.night = !state.night; saveState(); applyNightMode(); }
    });

    // Refresh settings/stats when switching to tab-settings
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.lastTab = btn.dataset.tab;
        saveState();
        if (btn.dataset.tab === "settings") renderSettingsAndStats();
      });
    });

    renderSettingsAndStats();
  }


  let gearFilter = "all";

  function renderExitChecklist() {
    const wrap = document.getElementById("exit-checklist-wrap");
    const sel = document.getElementById("exit-profile");
    if (!wrap || !sel || typeof FieldReady === "undefined") return;
    const profKey = sel.value || state.exitProfile || "bzvp";
    state.exitProfile = profKey;
    const prof = FieldReady.DEFAULT_PROFILES[profKey] || FieldReady.DEFAULT_PROFILES.bzvp;
    const map = state.exitChecks?.[profKey] || {};
    wrap.innerHTML = prof.items.map((txt, i) => {
      const done = Boolean(map[i]);
      return `<label class="check-item ${done ? "done" : ""}"><input type="checkbox" data-exi="${i}" ${done ? "checked" : ""}><span>${escapeHtml(txt)}</span></label>`;
    }).join("");
    wrap.querySelectorAll("[data-exi]").forEach((cb) => {
      cb.addEventListener("change", () => {
        if (!state.exitChecks) state.exitChecks = {};
        if (!state.exitChecks[profKey]) state.exitChecks[profKey] = {};
        state.exitChecks[profKey][cb.dataset.exi] = cb.checked;
        saveState();
        renderExitChecklist();
      });
    });
  }

  function renderOpsecAudit() {
    const wrap = document.getElementById("opsec-audit-list");
    if (!wrap || typeof FieldReady === "undefined") return;
    const rows = FieldReady.buildOpsecAudit(state);
    wrap.innerHTML = rows.map((r) => `<div class="diag-row"><span>${escapeHtml(r.text)}</span><span class="${r.ok ? "diag-ok" : "diag-fail"}">${r.ok ? "OK" : "УВАГА"}</span></div>`).join("");
  }

  function setupFieldReady() {
    if (typeof FieldReady === "undefined") return;

    // Briefing
    const briefPre = document.getElementById("brief-pre");
    const briefOut = document.getElementById("brief-out");
    document.getElementById("btn-gen-brief")?.addEventListener("click", () => {
      briefPre.textContent = FieldReady.buildBriefing(state);
      briefOut.style.display = "block";
      renderOpsecAudit();
    });
    document.getElementById("btn-copy-brief")?.addEventListener("click", async () => {
      const txt = briefPre.textContent || FieldReady.buildBriefing(state);
      try { await navigator.clipboard.writeText(txt); showToast("Брифінг скопійовано"); } catch (_) {}
    });
    document.getElementById("btn-qr-brief")?.addEventListener("click", () => {
      const txt = (briefPre.textContent || FieldReady.buildBriefing(state)).slice(0, 125);
      openQrModal("Брифінг (QR)", txt);
    });

    // Gear filter pills
    document.querySelectorAll("#gear-filters [data-gfilter]").forEach((chip) => {
      chip.addEventListener("click", () => {
        gearFilter = chip.dataset.gfilter;
        document.querySelectorAll("#gear-filters [data-gfilter]").forEach((c) => c.classList.toggle("active", c === chip));
        renderFilteredGear();
      });
    });

    // Exit checklist
    const profSel = document.getElementById("exit-profile");
    if (profSel) {
      profSel.value = state.exitProfile || "bzvp";
      profSel.addEventListener("change", () => { saveState(); renderExitChecklist(); });
    }
    document.getElementById("btn-reset-exit")?.addEventListener("click", () => {
      const k = profSel?.value || "bzvp";
      if (state.exitChecks) delete state.exitChecks[k];
      saveState();
      renderExitChecklist();
      showToast("Чеклист скинуто");
    });

    renderExitChecklist();
    renderOpsecAudit();
    renderFilteredGear();
  }

  function renderFilteredGear() {
    const gWrap = document.getElementById("gear-list");
    if (!gWrap) return;
    const items = (state.gear || []).filter((g) => {
      if (gearFilter === "active") return !g.returned && !g.defect;
      if (gearFilter === "returned") return Boolean(g.returned);
      if (gearFilter === "defect") return Boolean(g.defect);
      return true;
    });
    if (!items.length) {
      gWrap.innerHTML = `<p class="muted" style="margin:4px 0;">Записів за цим фільтром немає.</p>`;
      return;
    }
    gWrap.innerHTML = items.map((g) => {
      const st = g.defect ? "ДЕФЕКТ" : g.returned ? "Повернуто" : "На руках";
      return `
        <div class="bat-row">
          <div>
            <strong class="mono">${escapeHtml(g.item)}</strong>
            <div class="muted mono">У кого: ${escapeHtml(g.who)} • <span class="${g.defect ? "diag-fail" : ""}">${st}</span></div>
          </div>
          <div class="row" style="gap:5px;">
            <button class="btn btn-xs ${g.returned ? "btn-ok" : ""}" type="button" data-gf-ret="${g.id}">${g.returned ? "✓" : "Повернути"}</button>
            <button class="btn btn-xs ${g.defect ? "btn-danger" : ""}" type="button" data-gf-def="${g.id}">Дефект</button>
            <button class="btn btn-xs btn-danger" type="button" data-gf-del="${g.id}">×</button>
          </div>
        </div>
      `;
    }).join("");

    gWrap.querySelectorAll("[data-gf-ret]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.readOnly) { showToast("Режим Тільки читання"); return; }
        const g = state.gear.find((x) => x.id === btn.dataset.gfRet);
        if (g) { g.returned = !g.returned; if (g.returned) g.defect = false; saveState(); renderFilteredGear(); }
      });
    });
    gWrap.querySelectorAll("[data-gf-def]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.readOnly) { showToast("Режим Тільки читання"); return; }
        const g = state.gear.find((x) => x.id === btn.dataset.gfDef);
        if (g) { g.defect = !g.defect; saveState(); renderFilteredGear(); }
      });
    });
    gWrap.querySelectorAll("[data-gf-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.readOnly) { showToast("Режим Тільки читання"); return; }
        state.gear = state.gear.filter((x) => x.id !== btn.dataset.gfDel);
        saveState();
        renderFilteredGear();
      });
    });
  }

  function setupBaseTools() {
    // Add custom card
    document.getElementById("custom-card-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const title = document.getElementById("cc-title").value.trim();
      const category = document.getElementById("cc-cat").value;
      const stepsRaw = document.getElementById("cc-steps").value.trim();
      if (!title || !stepsRaw) return;

      const steps = stepsRaw.split("\n").map((s) => s.trim()).filter(Boolean);
      state.customCards.unshift({
        id: "custom-" + Date.now(),
        category,
        priority: "Особиста",
        title,
        summary: "Додано локально на цьому пристрої",
        steps,
        tags: ["локальна"],
        custom: true
      });
      saveState();
      e.target.reset();
      showToast("Локальну картку додано");
      renderHandbook();
    });

    // Export backup (plain or encrypted)
    document.getElementById("btn-export").addEventListener("click", async () => {
      const pass = document.getElementById("backup-pass").value;
      const payload = {
        exportedAt: new Date().toISOString(),
        version: 1,
        state
      };
      try {
        let outObj = payload;
        let suffix = "backup.json";
        if (pass.trim()) {
          outObj = await BackupCrypto.encryptJson(payload, pass.trim());
          suffix = "backup.enc.json";
        }
        const blob = new Blob([JSON.stringify(outObj, null, 2)], { type: "application/json" });
        const date = new Date().toISOString().slice(0, 10);
        state.lastBackupAt = Date.now();
        saveState();
        checkBackupReminder();
        downloadBlob(blob, `field-handbook-${date}.${suffix}`);
        showToast(pass.trim() ? "Шифрований бекап збережено" : "Бекап збережено");
      } catch (err) {
        showToast(err.message);
      }
    });

    // Import backup
    const importInput = document.getElementById("import-file");
    document.getElementById("btn-import").addEventListener("click", () => importInput.click());
    importInput.addEventListener("change", async () => {
      const file = importInput.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        let data = parsed;
        if (parsed.format === "field-handbook-encrypted-v1") {
          const pass = document.getElementById("backup-pass").value.trim() || prompt("Введи пароль для розшифрування бекапу:");
          if (!pass) return;
          data = await BackupCrypto.decryptJson(parsed, pass);
        }
        if (!data || !data.state) throw new Error("Невідомий формат файлу бекапу");
        state = {
          mastered: Array.isArray(data.state.mastered) ? data.state.mastered : [],
          customCards: Array.isArray(data.state.customCards) ? data.state.customCards : [],
          checklist: data.state.checklist || {},
          batteries: Array.isArray(data.state.batteries) ? data.state.batteries : [],
          tqTimers: Array.isArray(data.state.tqTimers) ? data.state.tqTimers : [],
          notes: typeof data.state.notes === "string" ? data.state.notes : "",
          uavEnabled: data.state.uavEnabled !== undefined ? Boolean(data.state.uavEnabled) : true,
          night: Boolean(data.state.night)
        };
        saveState();
        applyNightMode();
        renderHandbook();
        renderChecklist();
        applyUavVisibility();
        renderBatteries();
        renderTqTimers();
        document.getElementById("field-notes").value = state.notes || "";
        showToast("Базу відновлено з бекапу");
      } catch (err) {
        showToast("Помилка імпорту або невірний пароль");
      } finally {
        importInput.value = "";
      }
    });

    // Emergency wipe
    document.getElementById("btn-wipe").addEventListener("click", () => {
      if (!confirm("Очистити всі локальні картки, прогрес і чеклист на цьому пристрої?")) return;
      localStorage.removeItem(STORAGE_KEY);
      state = { mastered: [], customCards: [], checklist: {}, batteries: [], tqTimers: [], notes: "", uavEnabled: true, night: false };
      applyNightMode();
      renderHandbook();
      renderChecklist();
      applyUavVisibility();
      renderBatteries();
      renderTqTimers();
      document.getElementById("field-notes").value = "";
      showToast("Локальні дані стерто");
    });
  }

  /* ---------- Night Mode, Tabs & Service Worker ---------- */
  function applyNightMode() {
    document.body.classList.toggle("night", state.night);
    const btn = document.getElementById("btn-night");
    btn.classList.toggle("active", state.night);
    btn.textContent = state.night ? "День" : "Ніч";
  }

  function updateNetworkBadge() {
    const badge = document.getElementById("net-badge");
    if (navigator.onLine) {
      badge.textContent = "ONLINE";
      badge.classList.remove("offline");
    } else {
      badge.textContent = "OFFLINE";
      badge.classList.add("offline");
    }
  }

  async function initServiceWorker() {
    const banner = document.getElementById("sw-status");
    const buildVer = document.documentElement.dataset.build || "portable";

    if (window.__INLINE_DATA__) {
      banner.textContent = `Портативна автономна збірка (${buildVer}) — усі дані вбудовано у файл`;
      banner.classList.add("ok");
      return;
    }

    if (!("serviceWorker" in navigator)) {
      banner.textContent = "Service Worker не підтримується цим браузером";
      return;
    }

    try {
      const reg = await navigator.serviceWorker.register("./sw.js");
      await navigator.serviceWorker.ready;
      banner.textContent = `Офлайн-кеш активний • збірка ${buildVer}`;
      banner.classList.add("ok");

      document.getElementById("btn-sw-update").addEventListener("click", async () => {
        try {
          await reg.update();
          showToast("Перевірено оновлення кешу");
        } catch (_) {
          showToast("Немає мережі — працюємо з кешу");
        }
      });
    } catch (err) {
      banner.textContent = `Кеш не активовано (потрібен HTTPS або localhost)`;
    }
  }

  async function loadCardsData() {
    if (Array.isArray(window.__INLINE_DATA__)) {
      baseCards = window.__INLINE_DATA__;
      return;
    }
    const resp = await fetch("./data.json");
    if (!resp.ok) throw new Error("Не вдалося завантажити data.json");
    baseCards = await resp.json();
  }

  async function bootstrap() {
    applyNightMode();
    updateNetworkBadge();
    window.addEventListener("online", updateNetworkBadge);
    window.addEventListener("offline", updateNetworkBadge);

    document.getElementById("btn-night").addEventListener("click", () => {
      state.night = !state.night;
      saveState();
      applyNightMode();
    });

    // Tabs
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.tab = btn.dataset.tab;
        document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b === btn));
        document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${ui.tab}`));
        window.scrollTo({ top: 0, behavior: "instant" });
      });
    });

    // Handbook controls
    document.getElementById("kb-search").addEventListener("input", (e) => {
      ui.search = e.target.value;
      ui.cardIndex = 0;
      renderHandbook();
    });

    document.getElementById("btn-view-mode").addEventListener("click", (e) => {
      ui.viewMode = ui.viewMode === "list" ? "cards" : "list";
      ui.quizRevealed = false;
      e.target.textContent = ui.viewMode === "list" ? "Режим: Картки" : "Режим: Список";
      renderHandbook();
    });

    document.getElementById("btn-blitz").addEventListener("click", () => {
      if (ui.blitz) stopBlitz();
      else startBlitz();
    });

    document.getElementById("btn-unmastered").addEventListener("click", (e) => {
      ui.onlyUnmastered = !ui.onlyUnmastered;
      ui.cardIndex = 0;
      e.target.classList.toggle("btn-primary", ui.onlyUnmastered);
      renderHandbook();
    });

    window.addEventListener("keydown", (e) => {
      if (ui.tab !== "handbook" || ui.viewMode !== "cards") return;
      const len = filteredCards().length;
      if (!len) return;
      if (e.key === "ArrowRight") stepCard(1, len);
      if (e.key === "ArrowLeft") stepCard(-1, len);
    });

    try {
      await loadCardsData();
    } catch (err) {
      document.getElementById("kb-container").innerHTML = `<div class="panel">${escapeHtml(err.message)}</div>`;
    }

    renderHandbook();
    renderChecklist();
    setupOpsec();
    setupNavigation();
    setupUav();
    setupFieldOps();
    setupV2Modules();
    setupV24Modules();
    setupFieldReady();
    setupBaseTools();
    initServiceWorker();
  }

  document.addEventListener("DOMContentLoaded", bootstrap);
})();
