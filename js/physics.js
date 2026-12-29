(function (global) {
  "use strict";

  const {
    OILS,
    ELECTRODES,
    MOISTURE_LEVELS,
    PARTICLE_LEVELS,
    AGING_LEVELS,
    ELECTRODE_FINISH,
    DETERMINISTIC_VARIATION
  } = global.BDVLab.data;

  /**
   * Compute descriptive statistics for a numeric array.
   */
  function calcStats(vals) {
    const n = vals.length;
    if (!n) return null;
    const sorted = [...vals].sort((a, b) => a - b);
    const sum = vals.reduce((a, b) => a + b, 0);
    const mean = sum / n;
    const median = n % 2 === 1
      ? sorted[(n - 1) / 2]
      : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
    const min = sorted[0];
    const max = sorted[n - 1];
    const range = max - min;
    const variance = n > 1
      ? vals.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (n - 1)
      : 0;
    const sd = Math.sqrt(variance);
    const cv = mean > 0 ? (sd / mean) * 100 : 0;
    return { n, mean, median, min, max, range, sd, cv };
  }

  /**
   * Fit a 2-parameter Weibull distribution via median-rank linear regression.
   * Returns null if fewer than 3 distinct positive values exist.
   * Educational visualization only (small n has wide confidence bounds).
   */
  function fitWeibull(vals) {
    const clean = vals.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
    const n = clean.length;
    if (n < 3) return null;

    // Bernard's median rank approximation: F_i = (i - 0.3) / (n + 0.4)
    const points = clean.map((v, idx) => {
      const i = idx + 1;
      const F = (i - 0.3) / (n + 0.4);
      const x = Math.log(v);
      const y = Math.log(-Math.log(1 - F));
      return { v, F, x, y };
    });

    const meanX = points.reduce((s, p) => s + p.x, 0) / n;
    const meanY = points.reduce((s, p) => s + p.y, 0) / n;
    let num = 0;
    let den = 0;
    for (const p of points) {
      num += (p.x - meanX) * (p.y - meanY);
      den += (p.x - meanX) * (p.x - meanX);
    }
    if (den < 1e-9 || num <= 0) return null;

    const beta = Math.max(0.5, Math.min(60, num / den)); // shape
    const intercept = meanY - beta * meanX;
    const eta = Math.exp(-intercept / beta); // scale (B63.2)

    // R² goodness-of-fit
    let ssRes = 0;
    let ssTot = 0;
    for (const p of points) {
      const pred = beta * p.x + intercept;
      ssRes += Math.pow(p.y - pred, 2);
      ssTot += Math.pow(p.y - meanY, 2);
    }
    const r2 = ssTot > 1e-9 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 1;

    const quantile = (prob) => eta * Math.pow(-Math.log(1 - prob), 1 / beta);
    return {
      points,
      beta,
      eta,
      r2,
      b10: quantile(0.10),
      b50: quantile(0.50),
      b63: eta,
      intercept
    };
  }

  /**
   * Compute illustrative target breakdown voltage (kV RMS) from teaching parameters.
   * Explicitly pedagogical — NOT an empirical IEC/ASTM model or acceptance limit.
   */
  function computeTargetKV(params) {
    const {
      gapMm = 2.5,
      sampleId = "mineral",
      electrodeId = "mushroom",
      moistureId = "dry",
      particleId = "clean",
      agingId = "fresh",
      finishId = "polished",
      tempC = 25,
      shotIndex = 0,
      randomScatter = false
    } = params;

    const oil = OILS[sampleId] || OILS.mineral;
    const elec = ELECTRODES[electrodeId] || ELECTRODES.mushroom;
    const moist = MOISTURE_LEVELS[moistureId] || MOISTURE_LEVELS.dry;
    const part = PARTICLE_LEVELS[particleId] || PARTICLE_LEVELS.clean;
    const aging = AGING_LEVELS[agingId] || AGING_LEVELS.fresh;
    const finish = ELECTRODE_FINISH[finishId] || ELECTRODE_FINISH.polished;

    // Subtle illustrative temperature modifier (peaks gently around 50-60 °C for slightly moist oil,
    // minor downward drift at very cold/hot extremes — strictly qualitative classroom illustration)
    const tempOffset = (tempC - 25) * (moistureId === "dry" ? 0.0005 : 0.0022);
    const tempFactor = Math.max(0.88, Math.min(1.12, 1 + tempOffset));

    let offset;
    if (randomScatter) {
      // Box-Muller normal-ish scatter (std ≈ 3.2 kV) for realistic shot dispersion
      const u1 = Math.max(1e-6, Math.random());
      const u2 = Math.random();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      offset = z * 3.4;
    } else {
      offset = DETERMINISTIC_VARIATION[shotIndex % DETERMINISTIC_VARIATION.length];
    }

    const raw = (oil.baseKV + offset)
      * (gapMm / 2.5)
      * elec.factor
      * moist.factor
      * part.factor
      * aging.factor
      * finish.factor
      * tempFactor;

    return Math.max(6.0, Math.min(96.0, Number(raw.toFixed(1))));
  }

  /**
   * Peak field estimate using illustrative electrode enhancement factor.
   */
  function estimateFields(vRms, gapMm, electrodeId) {
    const d = Math.max(0.25, gapMm || 2.5);
    const enh = ELECTRODES[electrodeId]?.enhancement || 1.06;
    const eAvg = vRms / d;
    const vPeak = vRms * Math.SQRT2;
    const ePeak = (vPeak / d) * enh;
    return { eAvg, vPeak, ePeak, enhancement: enh };
  }

  global.BDVLab = global.BDVLab || {};
  global.BDVLab.physics = { calcStats, fitWeibull, computeTargetKV, estimateFields };
})(window);
