/* Zero-dependency flat editorial SVG diagrams (Night-mode compatible via CSS vars) */
const FieldDiagrams = (() => {
  const SVGS = {
    "tourniquet-zones": `
      <svg viewBox="0 0 340 165" class="diagram-svg" role="img" aria-label="Схема зон турнікета і тампонади">
        <rect x="1" y="1" width="338" height="163" rx="8" fill="var(--surface-2)" stroke="var(--border)"/>
        <!-- Silhouette left -->
        <g transform="translate(26,12)">
          <circle cx="48" cy="18" r="11" fill="none" stroke="var(--muted)" stroke-width="2"/>
          <path d="M24 38 L72 38 L66 86 L30 86 Z" fill="none" stroke="var(--muted)" stroke-width="2"/>
          <!-- Arms -->
          <line x1="24" y1="40" x2="10" y2="86" stroke="var(--accent)" stroke-width="6" stroke-linecap="round"/>
          <line x1="72" y1="40" x2="86" y2="86" stroke="var(--accent)" stroke-width="6" stroke-linecap="round"/>
          <!-- Legs -->
          <line x1="38" y1="86" x2="32" y2="140" stroke="var(--accent)" stroke-width="7" stroke-linecap="round"/>
          <line x1="58" y1="86" x2="64" y2="140" stroke="var(--accent)" stroke-width="7" stroke-linecap="round"/>
          <!-- Junctional zones -->
          <circle cx="48" cy="34" r="6" fill="var(--danger)"/>
          <circle cx="25" cy="43" r="6" fill="var(--danger)"/>
          <circle cx="71" cy="43" r="6" fill="var(--danger)"/>
          <circle cx="40" cy="86" r="6" fill="var(--danger)"/>
          <circle cx="56" cy="86" r="6" fill="var(--danger)"/>
        </g>
        <!-- Legend right -->
        <g font-family="ui-monospace, monospace" font-size="11">
          <rect x="148" y="24" width="14" height="6" rx="2" fill="var(--accent)"/>
          <text x="168" y="31" fill="var(--text)" font-weight="700">ТУРНІКЕТ (кінцівки)</text>
          <text x="168" y="47" fill="var(--muted)">• Під вогнем: високо й туго</text>
          <text x="168" y="62" fill="var(--muted)">• В укритті: 5–7 см вище рани</text>
          <text x="168" y="77" fill="var(--muted)">• Не накладати на суглоб</text>

          <circle cx="155" cy="105" r="5.5" fill="var(--danger)"/>
          <text x="168" y="109" fill="var(--text)" font-weight="700">ТАМПОНАДА (вузлові)</text>
          <text x="168" y="125" fill="var(--muted)">• Шия, пахви, пах</text>
          <text x="168" y="140" fill="var(--muted)">• Тиск 3 хв (гемост.) / 10 хв</text>
        </g>
      </svg>
    `,
    "mgrs-grid": `
      <svg viewBox="0 0 340 165" class="diagram-svg" role="img" aria-label="Правило читання сітки MGRS Вправо-Вгору">
        <rect x="1" y="1" width="338" height="163" rx="8" fill="var(--surface-2)" stroke="var(--border)"/>
        <!-- Grid -->
        <g transform="translate(36,20)">
          <rect x="0" y="0" width="110" height="110" fill="none" stroke="var(--border)" stroke-width="1.5"/>
          <line x1="27.5" y1="0" x2="27.5" y2="110" stroke="var(--border)" stroke-dasharray="3 3"/>
          <line x1="55" y1="0" x2="55" y2="110" stroke="var(--border)" stroke-dasharray="3 3"/>
          <line x1="82.5" y1="0" x2="82.5" y2="110" stroke="var(--border)" stroke-dasharray="3 3"/>
          <line x1="0" y1="27.5" x2="110" y2="27.5" stroke="var(--border)" stroke-dasharray="3 3"/>
          <line x1="0" y1="55" x2="110" y2="55" stroke="var(--border)" stroke-dasharray="3 3"/>
          <line x1="0" y1="82.5" x2="110" y2="82.5" stroke="var(--border)" stroke-dasharray="3 3"/>
          <!-- Right arrow -->
          <line x1="0" y1="110" x2="66" y2="110" stroke="var(--accent)" stroke-width="3"/>
          <polygon points="66,105 74,110 66,115" fill="var(--accent)"/>
          <!-- Up arrow -->
          <line x1="74" y1="110" x2="74" y2="38" stroke="var(--ok)" stroke-width="3"/>
          <polygon points="69,38 74,30 79,38" fill="var(--ok)"/>
          <!-- Target point -->
          <circle cx="74" cy="28" r="5" fill="var(--text)"/>
          <text x="20" y="126" fill="var(--accent)" font-family="monospace" font-size="11" font-weight="700">1. ВПРАВО →</text>
          <text x="-28" y="64" fill="var(--ok)" font-family="monospace" font-size="11" font-weight="700" transform="rotate(-90 -20 64)">2. ВГОРУ →</text>
        </g>
        <g font-family="ui-monospace, monospace" font-size="11">
          <text x="168" y="34" fill="var(--text)" font-weight="700">36U UA 2418 9160</text>
          <text x="168" y="56" fill="var(--accent)">• 2418 — Схід (Easting)</text>
          <text x="168" y="72" fill="var(--ok)">• 9160 — Північ (Northing)</text>
          <line x1="168" y1="84" x2="322" y2="84" stroke="var(--border)"/>
          <text x="168" y="102" fill="var(--muted)">4 цифри  → 1000 м</text>
          <text x="168" y="118" fill="var(--muted)">6 цифр   → 100 м</text>
          <text x="168" y="134" fill="var(--text)" font-weight="700">8 цифр   → 10 м (стандарт)</text>
          <text x="168" y="150" fill="var(--muted)">10 цифр  → 1 м</text>
        </g>
      </svg>
    `,
    "azimuth-back": `
      <svg viewBox="0 0 340 160" class="diagram-svg" role="img" aria-label="Схема прямого і зворотного азимута">
        <rect x="1" y="1" width="338" height="158" rx="8" fill="var(--surface-2)" stroke="var(--border)"/>
        <g transform="translate(82,80)">
          <circle cx="0" cy="0" r="56" fill="none" stroke="var(--border)" stroke-width="1.5"/>
          <line x1="0" y1="-62" x2="0" y2="62" stroke="var(--border)" stroke-dasharray="2 4"/>
          <line x1="-62" y1="0" x2="62" y2="0" stroke="var(--border)" stroke-dasharray="2 4"/>
          <text x="0" y="-62" text-anchor="middle" fill="var(--muted)" font-family="monospace" font-size="10">0° N</text>
          <!-- Forward 60 deg -->
          <line x1="0" y1="0" x2="43" y2="-25" stroke="var(--accent)" stroke-width="3"/>
          <circle cx="43" cy="-25" r="4" fill="var(--accent)"/>
          <!-- Back 240 deg -->
          <line x1="0" y1="0" x2="-43" y2="25" stroke="var(--text)" stroke-width="2" stroke-dasharray="4 3"/>
          <circle cx="-43" cy="25" r="3.5" fill="var(--text)"/>
          <circle cx="0" cy="0" r="3.5" fill="var(--bg)" stroke="var(--text)" stroke-width="1.5"/>
        </g>
        <g font-family="ui-monospace, monospace" font-size="11">
          <text x="166" y="34" fill="var(--accent)" font-weight="700">Прямий: 60° (до цілі)</text>
          <text x="166" y="54" fill="var(--text)" font-weight="700">Зворотний: 240° (назад)</text>
          <line x1="166" y1="68" x2="322" y2="68" stroke="var(--border)"/>
          <text x="166" y="88" fill="var(--muted)">Якщо А &lt; 180° → А + 180°</text>
          <text x="166" y="105" fill="var(--muted)">Якщо А ≥ 180° → А − 180°</text>
          <line x1="166" y1="118" x2="322" y2="118" stroke="var(--border)"/>
          <text x="166" y="138" fill="var(--accent)">Іст. = Магн. + Схилення</text>
        </g>
      </svg>
    `,
    "trench-profile": `
      <svg viewBox="0 0 340 165" class="diagram-svg" role="img" aria-label="Поперечний переріз одиночного окопу">
        <rect x="1" y="1" width="338" height="163" rx="8" fill="var(--surface-2)" stroke="var(--border)"/>
        <!-- Ground level & trench cut -->
        <path d="M12 86 L46 86 Q82 48 118 86 L154 86 L154 142 L244 142 L244 86 L328 86" fill="none" stroke="var(--text)" stroke-width="2.5"/>
        <!-- Parapet fill hatch -->
        <path d="M46 86 Q82 48 118 86 Z" fill="var(--accent-dim)" stroke="var(--accent)" stroke-width="2"/>
        <!-- Under-parapet niche ("nora") -->
        <path d="M154 102 L106 102 L106 142 L154 142" fill="var(--ok-dim)" stroke="var(--ok)" stroke-width="1.8" stroke-dasharray="4 3"/>
        <!-- Overhead camouflage net -->
        <line x1="116" y1="66" x2="262" y2="66" stroke="var(--accent)" stroke-width="2" stroke-dasharray="6 4"/>
        <!-- Drainage sump -->
        <rect x="224" y="142" width="18" height="10" fill="none" stroke="var(--muted)" stroke-width="1.5"/>
        <!-- Labels -->
        <g font-family="ui-monospace, monospace" font-size="10.5">
          <text x="82" y="42" text-anchor="middle" fill="var(--accent)" font-weight="700">Бруствер + дерн</text>
          <text x="192" y="58" text-anchor="middle" fill="var(--accent)">Масксітка зверху</text>
          <text x="136" y="79" text-anchor="middle" fill="var(--text)">Берма</text>
          <text x="130" y="126" text-anchor="middle" fill="var(--ok)" font-weight="700">Ніша</text>
          <text x="199" y="122" text-anchor="middle" fill="var(--muted)">110–150 см</text>
          <text x="278" y="152" fill="var(--muted)">Дренаж</text>
          <text x="32" y="106" fill="var(--danger)" font-weight="700">← Фронт</text>
        </g>
      </svg>
    `
  };

  function get(name) {
    return name && SVGS[name] ? SVGS[name] : "";
  }

  return { get };
})();
