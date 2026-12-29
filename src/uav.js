/* Offline UAV Engineering Module: Li-Ion/LiPo Pack Calculator, Battery Log, 5.8GHz VTX Frequency Matrix */
const UavTools = (() => {
  const CHEM = {
    liion: { label: "Li-Ion (18650/21700)", nom: 3.6, full: 4.2, storage: 3.7, minLoad: 3.0, usableRatio: 0.85 },
    lipo:  { label: "LiPo (стандарт)",      nom: 3.7, full: 4.2, storage: 3.8, minLoad: 3.3, usableRatio: 0.80 },
    lihv:  { label: "LiHV (4.35 В)",        nom: 3.8, full: 4.35, storage: 3.85, minLoad: 3.4, usableRatio: 0.80 }
  };

  // Standard 5.8 GHz FPV VTX frequency table (MHz)
  const VTX_BANDS = {
    A: [5865, 5845, 5825, 5805, 5785, 5765, 5745, 5725],
    B: [5733, 5752, 5771, 5790, 5809, 5828, 5847, 5866],
    E: [5705, 5685, 5665, 5645, 5885, 5905, 5925, 5945],
    F: [5740, 5760, 5780, 5800, 5820, 5840, 5860, 5880],
    R: [5658, 5695, 5732, 5769, 5806, 5843, 5880, 5917],
    L: [5362, 5399, 5436, 5473, 5510, 5547, 5584, 5621]
  };

  // Proven low-IMD simultaneous multi-crew sets (minimizing 3rd-order intermodulation)
  const CREW_PRESETS = {
    3: ["R1 (5658)", "R4 (5769)", "R8 (5917)"],
    4: ["R1 (5658)", "R3 (5732)", "R6 (5843)", "R8 (5917)"],
    6: ["R1 (5658)", "R2 (5695)", "F2 (5760)", "F4 (5800)", "R7 (5880)", "R8 (5917)"]
  };

  function calcPack({ chemKey, s, p, cellMah, loadAmp }) {
    const c = CHEM[chemKey] || CHEM.liion;
    const series = Math.max(1, Math.min(14, Math.round(s || 6)));
    const parallel = Math.max(1, Math.min(8, Math.round(p || 2)));
    const mahCell = Math.max(100, Number(cellMah) || 4000);
    const amp = Math.max(0.5, Number(loadAmp) || 15);

    const totalMah = mahCell * parallel;
    const totalAh = totalMah / 1000;
    const vNom = series * c.nom;
    const vFull = series * c.full;
    const vStor = series * c.storage;
    const vMin = series * c.minLoad;
    const whTotal = vNom * totalAh;
    const whUsable = whTotal * c.usableRatio;
    const minutes = ((totalAh * c.usableRatio) / amp) * 60;

    return {
      config: `${series}S${parallel}P`,
      chemLabel: c.label,
      vNom,
      vFull,
      vStor,
      vMin,
      totalMah,
      whTotal,
      whUsable,
      minutes
    };
  }

  function findClearChannels(busyFreqs, minGapMhz = 35, bandKey = "R") {
    const freqs = VTX_BANDS[bandKey] || VTX_BANDS.R;
    return freqs.map((f, idx) => {
      let minDist = Infinity;
      for (const b of busyFreqs) {
        const d = Math.abs(f - b);
        if (d < minDist) minDist = d;
      }
      const status = minDist === 0 ? "busy" : minDist < minGapMhz ? "warn" : "ok";
      return { ch: `${bandKey}${idx + 1}`, freq: f, minDist, status };
    });
  }

  return { CHEM, VTX_BANDS, CREW_PRESETS, calcPack, findClearChannels };
})();
