/* v2.2 Geodesy & Ballistics Extensions */
const NavPlus = (() => {
  function degToDms(deg, isLat) {
    const hemi = isLat ? (deg >= 0 ? "N" : "S") : (deg >= 0 ? "E" : "W");
    const abs = Math.abs(deg);
    const d = Math.floor(abs);
    const mFloat = (abs - d) * 60;
    const m = Math.floor(mFloat);
    const s = (mFloat - m) * 60;
    return `${d}°${String(m).padStart(2, "0")}'${s.toFixed(1)}"${hemi}`;
  }

  function midpoint(lat1, lon1, lat2, lon2) {
    return { lat: (lat1 + lat2) / 2, lon: (lon1 + lon2) / 2 };
  }

  function fireShift(lat, lon, bearingDeg, rightMeters, addMeters) {
    let cur = { lat, lon };
    if (rightMeters) cur = NavMath.directPoint(cur.lat, cur.lon, bearingDeg + 90, rightMeters);
    if (addMeters) cur = NavMath.directPoint(cur.lat, cur.lon, bearingDeg, addMeters);
    return cur;
  }

  function degToMils(deg, scale = 6000) {
    return (NavMath.normalizeAngle(deg) / 360) * scale;
  }

  function slopeCalc(distMeters, elevDeltaMeters) {
    const d = Math.max(1, Number(distMeters) || 1);
    const h = Number(elevDeltaMeters) || 0;
    const angleDeg = (Math.atan(h / d) * 180) / Math.PI;
    const pct = (h / d) * 100;
    return { angleDeg, pct, per100m: (h / d) * 100 };
  }

  function marchTimeHours(km, elevGainM, packKg, terrainFactor = 1.0) {
    // Naismith + pack load penalty
    const baseH = km / 4.2 + elevGainM / 600;
    const loadMult = 1 + Math.max(0, (packKg - 12)) * 0.012;
    return baseH * loadMult * terrainFactor;
  }

  function randomMgrsDrill() {
    const zones = ["36U", "37U", "35U"];
    const sq = ["UA", "UB", "VA", "VB", "WU", "XT"];
    const z = zones[Math.floor(Math.random() * zones.length)];
    const s = sq[Math.floor(Math.random() * sq.length)];
    const e = String(Math.floor(Math.random() * 9000) + 1000);
    const n = String(Math.floor(Math.random() * 9000) + 1000);
    return `${z} ${s} ${e} ${n}`;
  }

  return { degToDms, midpoint, fireShift, degToMils, slopeCalc, marchTimeHours, randomMgrsDrill };
})();
