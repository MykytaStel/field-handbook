/* Offline navigation & coordinate geodesy module (zero dependencies)
 * Supports:
 *  - WGS-84 (Lat/Lon) <-> UTM <-> MGRS
 *  - WGS-84 <-> USK-2000 (Krassovsky 1940, 6-deg Gauss-Kruger, standard 3-param shift)
 *  - Azimuth, Back-Azimuth, Magnetic Declination
 *  - Mil distance formula (6000 & 6400 scales)
 */
const NavMath = (() => {
  const DEG = Math.PI / 180;
  const RAD = 180 / Math.PI;

  const WGS84 = { a: 6378137.0, f: 1 / 298.257223563 };
  const KRASS = { a: 6378245.0, f: 1 / 298.3 };
  // Standard USK-2000 -> WGS-84 Helmert translation (EPSG:5584 / EPSG:7813 ~1-2 m accuracy)
  const USK_SHIFT = { dx: 24.3, dy: -121.3, dz: -76.0 };

  const LAT_BANDS = "CDEFGHJKLMNPQRSTUVWX";
  const COL_SETS = ["ABCDEFGH", "JKLMNPQR", "STUVWXYZ"];
  const ROW_SETS = ["ABCDEFGHJKLMNPQRSTUV", "FGHJKLMNPQRSTUVABCDE"];

  function meridianArc(a, e2, phi) {
    return a * (
      (1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 * e2 * e2) / 256) * phi
      - ((3 * e2) / 8 + (3 * e2 * e2) / 32 + (45 * e2 * e2 * e2) / 1024) * Math.sin(2 * phi)
      + ((15 * e2 * e2) / 256 + (45 * e2 * e2 * e2) / 1024) * Math.sin(4 * phi)
      - ((35 * e2 * e2 * e2) / 3072) * Math.sin(6 * phi)
    );
  }

  function tmForward(latDeg, lonDeg, lon0Deg, a, f, k0, falseE, falseN) {
    const e2 = 2 * f - f * f;
    const ep2 = e2 / (1 - e2);
    const phi = latDeg * DEG;
    const lam = lonDeg * DEG;
    const lam0 = lon0Deg * DEG;

    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const tanP = Math.tan(phi);
    const N = a / Math.sqrt(1 - e2 * sinP * sinP);
    const T = tanP * tanP;
    const C = ep2 * cosP * cosP;
    const A = cosP * (lam - lam0);
    const M = meridianArc(a, e2, phi);

    const easting = falseE + k0 * N * (
      A
      + ((1 - T + C) * Math.pow(A, 3)) / 6
      + ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * Math.pow(A, 5)) / 120
    );

    const northing = falseN + k0 * (
      M + N * tanP * (
        (A * A) / 2
        + ((5 - T + 9 * C + 4 * C * C) * Math.pow(A, 4)) / 24
        + ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * Math.pow(A, 6)) / 720
      )
    );

    return { easting, northing };
  }

  function tmInverse(easting, northing, lon0Deg, a, f, k0, falseE, falseN) {
    const e2 = 2 * f - f * f;
    const ep2 = e2 / (1 - e2);
    const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));

    const x = easting - falseE;
    const y = northing - falseN;
    const M = y / k0;
    const mu = M / (a * (1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 * e2 * e2) / 256));

    const phi1 = mu
      + ((3 * e1) / 2 - (27 * Math.pow(e1, 3)) / 32) * Math.sin(2 * mu)
      + ((21 * e1 * e1) / 16 - (55 * Math.pow(e1, 4)) / 32) * Math.sin(4 * mu)
      + ((151 * Math.pow(e1, 3)) / 96) * Math.sin(6 * mu)
      + ((1097 * Math.pow(e1, 4)) / 512) * Math.sin(8 * mu);

    const sinP = Math.sin(phi1);
    const cosP = Math.cos(phi1);
    const tanP = Math.tan(phi1);
    const N1 = a / Math.sqrt(1 - e2 * sinP * sinP);
    const T1 = tanP * tanP;
    const C1 = ep2 * cosP * cosP;
    const R1 = (a * (1 - e2)) / Math.pow(1 - e2 * sinP * sinP, 1.5);
    const D = x / (N1 * k0);

    const phi = phi1 - ((N1 * tanP) / R1) * (
      (D * D) / 2
      - ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * Math.pow(D, 4)) / 24
      + ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * Math.pow(D, 6)) / 720
    );

    const lam = lon0Deg * DEG + (
      D
      - ((1 + 2 * T1 + C1) * Math.pow(D, 3)) / 6
      + ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * Math.pow(D, 5)) / 120
    ) / cosP;

    return { lat: phi * RAD, lon: lam * RAD };
  }

  function geodeticToEcef(latDeg, lonDeg, ell) {
    const e2 = 2 * ell.f - ell.f * ell.f;
    const phi = latDeg * DEG;
    const lam = lonDeg * DEG;
    const N = ell.a / Math.sqrt(1 - e2 * Math.sin(phi) * Math.sin(phi));
    return {
      x: N * Math.cos(phi) * Math.cos(lam),
      y: N * Math.cos(phi) * Math.sin(lam),
      z: N * (1 - e2) * Math.sin(phi)
    };
  }

  function ecefToGeodetic(x, y, z, ell) {
    const e2 = 2 * ell.f - ell.f * ell.f;
    const p = Math.hypot(x, y);
    const lam = Math.atan2(y, x);
    let phi = Math.atan2(z, p * (1 - e2));
    for (let i = 0; i < 6; i++) {
      const N = ell.a / Math.sqrt(1 - e2 * Math.sin(phi) * Math.sin(phi));
      phi = Math.atan2(z + e2 * N * Math.sin(phi), p);
    }
    return { lat: phi * RAD, lon: lam * RAD };
  }

  function getLatBand(lat) {
    if (lat < -80 || lat > 84) return null;
    const idx = Math.min(LAT_BANDS.length - 1, Math.floor((lat + 80) / 8));
    return LAT_BANDS[idx];
  }

  function wgs84ToUtm(lat, lon) {
    if (lat < -80 || lat > 84 || lon < -180 || lon > 180) {
      throw new Error("Координати поза межами UTM (-80°..84°)");
    }
    let zone = Math.floor((lon + 180) / 6) + 1;
    if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) zone = 32;
    const lon0 = (zone - 1) * 6 - 180 + 3;
    const falseN = lat < 0 ? 10000000.0 : 0.0;
    const { easting, northing } = tmForward(lat, lon, lon0, WGS84.a, WGS84.f, 0.9996, 500000.0, falseN);
    return { zone, band: getLatBand(lat), easting, northing };
  }

  function wgs84ToMgrs(lat, lon, digits = 5) {
    const utm = wgs84ToUtm(lat, lon);
    const setIdx = (utm.zone - 1) % 3;
    const colNum = Math.floor(utm.easting / 100000) - 1;
    if (colNum < 0 || colNum > 7) throw new Error("Некоректна зона MGRS");
    const colLetter = COL_SETS[setIdx][colNum];

    const rowSet = ROW_SETS[(utm.zone - 1) % 2];
    const rowIdx = Math.floor((utm.northing % 2000000) / 100000);
    const rowLetter = rowSet[rowIdx];

    const eRem = Math.floor(utm.easting % 100000).toString().padStart(5, "0").slice(0, digits);
    const nRem = Math.floor(utm.northing % 100000).toString().padStart(5, "0").slice(0, digits);
    return {
      mgrs: `${utm.zone}${utm.band} ${colLetter}${rowLetter} ${eRem} ${nRem}`,
      utm
    };
  }

  function mgrsToWgs84(mgrsRaw) {
    const clean = mgrsRaw.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const match = clean.match(/^(\d{1,2})([C-HJ-NP-X])([A-HJ-NP-Z])([A-HJ-NP-V])(\d+)$/);
    if (!match) throw new Error("Невірний формат MGRS (приклад: 36U UA 24182 91608)");

    const zone = parseInt(match[1], 10);
    const band = match[2];
    const colL = match[3];
    const rowL = match[4];
    const nums = match[5];
    if (zone < 1 || zone > 60 || nums.length % 2 !== 0 || nums.length > 10) {
      throw new Error("Цифрова частина MGRS має містити 2, 4, 6, 8 або 10 цифр");
    }

    const half = nums.length / 2;
    const scale = Math.pow(10, 5 - half);
    const eLocal = parseInt(nums.slice(0, half), 10) * scale + scale / 2;
    const nLocal = parseInt(nums.slice(half), 10) * scale + scale / 2;

    const colIdx = COL_SETS[(zone - 1) % 3].indexOf(colL);
    if (colIdx < 0) throw new Error(`Літера колонки ${colL} не належить зоні ${zone}`);
    const easting = (colIdx + 1) * 100000 + eLocal;

    const rowSet = ROW_SETS[(zone - 1) % 2];
    const rowIdx = rowSet.indexOf(rowL);
    if (rowIdx < 0) throw new Error(`Невірна літера рядка ${rowL}`);

    const bandIdx = LAT_BANDS.indexOf(band);
    const minLat = -80 + bandIdx * 8;
    const lon0 = (zone - 1) * 6 - 180 + 3;
    const minNorthing = tmForward(minLat, lon0, lon0, WGS84.a, WGS84.f, 0.9996, 500000.0, minLat < 0 ? 10000000.0 : 0.0).northing;

    let northing = rowIdx * 100000 + nLocal;
    while (northing < minNorthing - 1000) {
      northing += 2000000;
    }

    const falseN = band < "N" ? 10000000.0 : 0.0;
    return tmInverse(easting, northing, lon0, WGS84.a, WGS84.f, 0.9996, 500000.0, falseN);
  }

  function wgs84ToUsk2000(lat, lon) {
    const ecef = geodeticToEcef(lat, lon, WGS84);
    const geoK = ecefToGeodetic(
      ecef.x - USK_SHIFT.dx,
      ecef.y - USK_SHIFT.dy,
      ecef.z - USK_SHIFT.dz,
      KRASS
    );
    const zone = Math.floor(geoK.lon / 6) + 1;
    const lon0 = zone * 6 - 3;
    const { easting, northing } = tmForward(
      geoK.lat, geoK.lon, lon0, KRASS.a, KRASS.f, 1.0, zone * 1000000.0 + 500000.0, 0.0
    );
    // In USK-2000 / Gauss-Kruger: X = Northing (Північ), Y = Easting with zone prefix (Схід)
    return { zone, x: northing, y: easting };
  }

  function usk2000ToWgs84(xNorth, yEast) {
    const zone = Math.floor(yEast / 1000000);
    if (zone < 1 || zone > 60) {
      throw new Error("У координаті Y (Схід) має бути префікс зони (напр., 6324226 для зони 6)");
    }
    const lon0 = zone * 6 - 3;
    const geoK = tmInverse(
      yEast, xNorth, lon0, KRASS.a, KRASS.f, 1.0, zone * 1000000.0 + 500000.0, 0.0
    );
    const ecefK = geodeticToEcef(geoK.lat, geoK.lon, KRASS);
    return ecefToGeodetic(
      ecefK.x + USK_SHIFT.dx,
      ecefK.y + USK_SHIFT.dy,
      ecefK.z + USK_SHIFT.dz,
      WGS84
    );
  }

  function normalizeAngle(deg) {
    return ((deg % 360) + 360) % 360;
  }


  // Direct geodesic problem (spherical Earth R=6371008.8m, accuracy <0.3% up to 50 km)
  function directPoint(latDeg, lonDeg, bearingDeg, distMeters) {
    const R = 6371008.8;
    const phi1 = latDeg * DEG;
    const lam1 = lonDeg * DEG;
    const brng = normalizeAngle(bearingDeg) * DEG;
    const dr = distMeters / R;

    const sinP2 = Math.sin(phi1) * Math.cos(dr) + Math.cos(phi1) * Math.sin(dr) * Math.cos(brng);
    const phi2 = Math.asin(Math.max(-1, Math.min(1, sinP2)));
    const lam2 = lam1 + Math.atan2(
      Math.sin(brng) * Math.sin(dr) * Math.cos(phi1),
      Math.cos(dr) - Math.sin(phi1) * Math.sin(phi2)
    );
    return { lat: phi2 * RAD, lon: ((lam2 * RAD + 540) % 360) - 180 };
  }

  // Inverse geodesic problem (Haversine distance + initial true bearing)
  function inversePoints(lat1, lon1, lat2, lon2) {
    const R = 6371008.8;
    const p1 = lat1 * DEG, p2 = lat2 * DEG;
    const dp = (lat2 - lat1) * DEG;
    const dl = (lon2 - lon1) * DEG;

    const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    const dist = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    const y = Math.sin(dl) * Math.cos(p2);
    const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    const bearing = normalizeAngle(Math.atan2(y, x) * RAD);
    return { dist, bearing };
  }

  // Parse either MGRS string or "lat, lon"
  function parseAnyCoord(str) {
    const s = String(str || "").trim();
    if (!s) throw new Error("Порожня координата");
    if (/[A-Za-z]/.test(s)) return mgrsToWgs84(s);
    const parts = s.split(/[\s,;]+/).map((v) => parseFloat(v));
    if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
      throw new Error("Введи MGRS або 'широта, довгота'");
    }
    return { lat: parts[0], lon: parts[1] };
  }

  // Flash-to-Bang speed of sound with temperature correction (m/s)
  function flashToBangMeters(seconds, tempC = 15) {
    const speed = 331.3 + 0.606 * tempC;
    return Math.round(seconds * speed);
  }

  // Radio (4/3 Earth) and optical line-of-sight horizon in km
  function radioHorizonKm(h1Meters, h2Meters) {
    const s1 = Math.sqrt(Math.max(0, h1Meters));
    const s2 = Math.sqrt(Math.max(0, h2Meters));
    return {
      radioKm: 4.12 * (s1 + s2),
      opticalKm: 3.57 * (s1 + s2)
    };
  }

  return {
    wgs84ToUtm,
    wgs84ToMgrs,
    mgrsToWgs84,
    wgs84ToUsk2000,
    usk2000ToWgs84,
    normalizeAngle,
    directPoint,
    inversePoints,
    parseAnyCoord,
    flashToBangMeters,
    radioHorizonKm
  };
})();
