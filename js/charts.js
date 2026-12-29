(function (global) {
  "use strict";

  function cssVar(name, fallback) {
    try {
      const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return val || fallback;
    } catch (_) {
      return fallback;
    }
  }

  function prepareCanvas(canvas, fallbackH) {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(240, Math.round(rect.width || canvas.clientWidth || 680));
    const cssH = Math.max(160, Math.round(rect.height || canvas.clientHeight || fallbackH || 250));
    const dpr = Math.min(2.5, global.devicePixelRatio || 1);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: cssW, h: cssH };
  }

  function chooseTickStep(maxVal) {
    const niceSteps = [0.5, 1, 2, 5, 10, 15, 20, 30, 60];
    const ideal = maxVal / 6;
    for (const s of niceSteps) {
      if (s >= ideal) return s;
    }
    return Math.ceil(ideal / 10) * 10;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function roundRectTop(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  }

  /* -------------------- 1. Live Voltage-Time Ramp Plot -------------------- */
  function drawRampPlot(canvas, opts) {
    if (!canvas) return null;
    const {
      points = [],
      prevPoints = [],
      rampRate = 2.0,
      targetKV = 0,
      breakdownKV = null,
      hoverX = null
    } = opts || {};

    const { ctx, w, h } = prepareCanvas(canvas, 245);
    ctx.clearRect(0, 0, w, h);

    const gridColor = cssVar("--chart-grid", "#e2e8f0");
    const axisText = cssVar("--muted", "#64748b");
    const labelText = cssVar("--ink", "#1e293b");
    const traceColor = cssVar("--accent", "#0284c7");
    const prevColor = cssVar("--chart-prev", "#94a3b8");
    const bgCard = cssVar("--surface", "#ffffff");
    const danger = cssVar("--danger", "#dc2626");

    const L = 52, R = 18, T = 26, B = 40;
    const pw = w - L - R;
    const ph = h - T - B;

    const lastT = points.length ? points[points.length - 1].t : 0;
    const prevLastT = prevPoints.length ? prevPoints[prevPoints.length - 1].t : 0;
    const estT = targetKV > 0 ? targetKV / Math.max(0.5, rampRate) : 10;
    const rawMaxT = Math.max(estT * 1.12, lastT * 1.08, prevLastT * 1.05, 5);
    const stepT = chooseTickStep(rawMaxT);
    const maxTime = Math.ceil(rawMaxT / stepT) * stepT;
    const maxKV = 100;

    ctx.fillStyle = cssVar("--chart-bg", "rgba(148,163,184,0.04)");
    ctx.fillRect(L, T, pw, ph);

    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.font = "600 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let kv = 0; kv <= maxKV; kv += 20) {
      const y = T + ph * (1 - kv / maxKV);
      ctx.beginPath();
      ctx.moveTo(L, y);
      ctx.lineTo(w - R, y);
      ctx.stroke();
      ctx.fillStyle = axisText;
      ctx.fillText(String(kv), L - 8, y);
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let t = 0; t <= maxTime + 0.0001; t += stepT) {
      const x = L + pw * (t / maxTime);
      ctx.beginPath();
      ctx.moveTo(x, T);
      ctx.lineTo(x, T + ph);
      ctx.stroke();
      ctx.fillStyle = axisText;
      ctx.fillText(Number.isInteger(stepT) ? t.toFixed(0) : t.toFixed(1), x, T + ph + 8);
    }

    ctx.strokeStyle = cssVar("--line-strong", "#cbd5e1");
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(L, T);
    ctx.lineTo(L, T + ph);
    ctx.lineTo(w - R, T + ph);
    ctx.stroke();

    ctx.fillStyle = labelText;
    ctx.font = "700 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("Voltage (kV RMS)", L, 7);
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText("Elapsed Time (s)", L + pw / 2, h - 4);

    if (prevPoints.length > 1) {
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.font = "600 10.5px Inter, system-ui, sans-serif";
      ctx.fillStyle = prevColor;
      ctx.fillText("— — Previous shot", w - R, 8);

      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = prevColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      prevPoints.forEach((p, idx) => {
        const x = L + pw * (p.t / maxTime);
        const y = T + ph * (1 - p.v / maxKV);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }

    if (!points.length) {
      ctx.fillStyle = axisText;
      ctx.font = "500 12.5px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Complete interlock steps, then raise voltage or run Full Sequence", L + pw / 2, T + ph / 2);
      return { L, R, T, B, pw, ph, maxTime, maxKV };
    }

    // Area gradient
    const grad = ctx.createLinearGradient(0, T, 0, T + ph);
    grad.addColorStop(0, "rgba(14, 165, 233, 0.28)");
    grad.addColorStop(1, "rgba(14, 165, 233, 0.01)");
    ctx.beginPath();
    points.forEach((p, idx) => {
      const x = L + pw * (p.t / maxTime);
      const y = T + ph * (1 - p.v / maxKV);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    const endP = points[points.length - 1];
    ctx.lineTo(L + pw * (endP.t / maxTime), T + ph);
    ctx.lineTo(L + pw * (points[0].t / maxTime), T + ph);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Curve
    ctx.beginPath();
    points.forEach((p, idx) => {
      const x = L + pw * (p.t / maxTime);
      const y = T + ph * (1 - p.v / maxKV);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = traceColor;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    // Endpoint
    const ex = L + pw * (endP.t / maxTime);
    const ey = T + ph * (1 - endP.v / maxKV);
    if (breakdownKV !== null) {
      ctx.beginPath();
      ctx.arc(ex, ey, 12, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(220, 38, 38, 0.22)";
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(ex, ey, 5, 0, Math.PI * 2);
    ctx.fillStyle = breakdownKV !== null ? danger : traceColor;
    ctx.fill();
    ctx.strokeStyle = bgCard;
    ctx.lineWidth = 2;
    ctx.stroke();

    if (breakdownKV !== null) {
      const txt = `BDV ${breakdownKV.toFixed(1)} kV @ ${endP.t.toFixed(1)} s`;
      ctx.font = "700 11px Inter, system-ui, sans-serif";
      const tw = ctx.measureText(txt).width + 14;
      const th = 22;
      let bx = Math.max(L + 4, Math.min(w - R - tw - 4, ex - tw / 2));
      let by = ey - th - 14;
      if (by < T + 4) by = ey + 14;
      ctx.fillStyle = danger;
      roundRect(ctx, bx, by, tw, th, 6);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(txt, bx + tw / 2, by + th / 2 + 0.5);
    }

    if (hoverX !== null && hoverX >= L && hoverX <= L + pw && points.length > 1) {
      const targetT = ((hoverX - L) / pw) * maxTime;
      let nearest = points[0];
      let bestDist = Infinity;
      for (const p of points) {
        const d = Math.abs(p.t - targetT);
        if (d < bestDist) { bestDist = d; nearest = p; }
      }
      const hx = L + pw * (nearest.t / maxTime);
      const hy = T + ph * (1 - nearest.v / maxKV);

      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = axisText;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, T);
      ctx.lineTo(hx, T + ph);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(hx, hy, 4, 0, Math.PI * 2);
      ctx.fillStyle = labelText;
      ctx.fill();

      const htxt = `${nearest.v.toFixed(1)} kV · ${nearest.t.toFixed(2)} s`;
      ctx.font = "600 10.5px Inter, system-ui, sans-serif";
      const hw = ctx.measureText(htxt).width + 12;
      const hbx = Math.max(L + 4, Math.min(w - R - hw - 4, hx + 10 > w - R - hw ? hx - hw - 10 : hx + 10));
      const hby = Math.max(T + 4, Math.min(T + ph - 24, hy - 10));
      ctx.fillStyle = cssVar("--ink", "#0f172a");
      roundRect(ctx, hbx, hby, hw, 20, 5);
      ctx.fill();
      ctx.fillStyle = bgCard;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(htxt, hbx + hw / 2, hby + 10.5);
    }

    return { L, R, T, B, pw, ph, maxTime, maxKV };
  }

  /* -------------------- 2. Real-Time Phosphor AC HV Oscilloscope -------------------- */
  function drawOscilloscope(canvas, opts) {
    if (!canvas) return;
    const {
      vRms = 0,
      targetKV = 60,
      freqHz = 50,
      phase = 0,
      running = false,
      flashIntensity = 0
    } = opts || {};

    const { ctx, w, h } = prepareCanvas(canvas, 185);

    // Deep CRT phosphor screen background
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#04121d");
    bg.addColorStop(1, "#020b12");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Graticule grid
    const cols = 10, rows = 6;
    ctx.strokeStyle = "rgba(56, 189, 248, 0.13)";
    ctx.lineWidth = 1;
    for (let c = 1; c < cols; c++) {
      const x = (w / cols) * c;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      const y = (h / rows) * r;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Center zero axis
    const midY = h / 2;
    ctx.strokeStyle = "rgba(56, 189, 248, 0.34)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    // Scale: full ±142 kV peak (~100 kV RMS) fits cleanly inside ±42% of canvas height
    const maxPeakDisplay = 142;
    const ampPx = (Math.min(maxPeakDisplay, vRms * Math.SQRT2) / maxPeakDisplay) * (h * 0.42);
    const stressRatio = (running && targetKV > 0) ? Math.min(1, vRms / targetKV) : 0;
    const cycles = freqHz === 60 ? 3.6 : 3.0;

    // Optional peak-envelope rails when energized
    if (vRms > 1) {
      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = "rgba(250, 204, 21, 0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY - ampPx);
      ctx.lineTo(w, midY - ampPx);
      ctx.moveTo(0, midY + ampPx);
      ctx.lineTo(w, midY + ampPx);
      ctx.stroke();
      ctx.restore();
    }

    // Phosphor AC waveform (glow pass + crisp core pass)
    const drawWave = (stroke, width, blur) => {
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.shadowColor = stroke;
      ctx.shadowBlur = blur;
      ctx.beginPath();
      const samples = Math.max(180, Math.round(w * 0.8));
      for (let i = 0; i <= samples; i++) {
        const f = i / samples;
        const x = f * w;
        const theta = f * Math.PI * 2 * cycles - phase;
        let yVal = Math.sin(theta) * ampPx;

        // Pre-breakdown partial-discharge (PD) burst near crests
        if (stressRatio > 0.6 && Math.abs(Math.sin(theta)) > 0.78) {
          const pdStrength = (stressRatio - 0.6) / 0.4;
          const burst = Math.sin(i * 1.9 + phase * 17) * Math.cos(i * 0.7 + phase * 9);
          yVal += burst * pdStrength * 9.5;
        }

        // Flashover collapse transient
        if (flashIntensity > 0.05) {
          yVal = yVal * (1 - flashIntensity * 0.88) + (Math.random() - 0.5) * flashIntensity * 46;
        }

        const y = midY - yVal;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    };

    const mainColor = flashIntensity > 0.1
      ? "#fde047"
      : stressRatio > 0.82
        ? "#fb923c"
        : "#22d3ee";

    drawWave(flashIntensity > 0.1 ? "rgba(250,204,21,0.45)" : "rgba(34,211,238,0.35)", 5.5, 10);
    drawWave(mainColor, 2.1, 4);

    // Subtle oscilloscope HUD overlays
    ctx.font = "700 10px ui-monospace, Consolas, monospace";
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(186, 230, 253, 0.82)";
    ctx.fillText(`CH1: AC HV  ${freqHz} Hz  |  50 kV/div`, 10, 8);
    ctx.fillText(
      flashIntensity > 0.1
        ? "TRIG: ARC FLASHOVER COLLAPSE"
        : stressRatio > 0.6
          ? "PD ACTIVITY: DETECTED ON CRESTS"
          : vRms > 0.5 ? "TRIG: AUTO · LOCKED" : "STANDBY · 0.0 kV",
      10,
      h - 19
    );
    ctx.textAlign = "right";
    ctx.fillStyle = mainColor;
    ctx.fillText(`Vpk: ±${(vRms * Math.SQRT2).toFixed(1)} kV`, w - 10, 8);
  }

  /* -------------------- 3. Shot-by-Shot Distribution Bar Chart -------------------- */
  function drawDistributionChart(canvas, readings, oilMap) {
    if (!canvas) return;
    const { ctx, w, h } = prepareCanvas(canvas, 255);
    ctx.clearRect(0, 0, w, h);

    const gridColor = cssVar("--chart-grid", "#e2e8f0");
    const axisText = cssVar("--muted", "#64748b");
    const labelText = cssVar("--ink", "#1e293b");
    const meanColor = cssVar("--danger", "#dc2626");

    const L = 52, R = 18, T = 30, B = 40;
    const pw = w - L - R;
    const ph = h - T - B;

    if (!readings || !readings.length) {
      ctx.fillStyle = cssVar("--chart-bg", "rgba(148,163,184,0.04)");
      ctx.fillRect(L, T, pw, ph);
      ctx.strokeStyle = gridColor;
      ctx.strokeRect(L, T, pw, ph);
      ctx.fillStyle = axisText;
      ctx.font = "500 12.5px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Run simulated shots to view breakdown voltage distribution", L + pw / 2, T + ph / 2);
      return;
    }

    const maxKV = 100;
    const vals = readings.map((r) => r.kv);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const sd = vals.length > 1
      ? Math.sqrt(vals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / (vals.length - 1))
      : 0;

    ctx.fillStyle = cssVar("--chart-bg", "rgba(148,163,184,0.04)");
    ctx.fillRect(L, T, pw, ph);

    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.font = "600 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let kv = 0; kv <= maxKV; kv += 20) {
      const y = T + ph * (1 - kv / maxKV);
      ctx.beginPath();
      ctx.moveTo(L, y);
      ctx.lineTo(w - R, y);
      ctx.stroke();
      ctx.fillStyle = axisText;
      ctx.fillText(String(kv), L - 8, y);
    }

    if (readings.length > 1 && sd > 0) {
      const yTop = T + ph * (1 - Math.min(maxKV, mean + sd) / maxKV);
      const yBot = T + ph * (1 - Math.max(0, mean - sd) / maxKV);
      ctx.fillStyle = "rgba(220, 38, 38, 0.08)";
      ctx.fillRect(L, yTop, pw, yBot - yTop);
    }

    const slotW = pw / readings.length;
    const barW = Math.min(54, Math.max(18, slotW * 0.56));
    readings.forEach((r, i) => {
      const cx = L + slotW * i + slotW / 2;
      const bh = Math.max(2, ph * (r.kv / maxKV));
      const x = cx - barW / 2;
      const y = T + ph - bh;
      const oil = oilMap[r.sample];
      ctx.fillStyle = oil ? oil.palette.bar : "#0284c7";
      roundRectTop(ctx, x, y, barW, bh, 5);
      ctx.fill();

      ctx.fillStyle = labelText;
      ctx.font = "700 11px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(r.kv.toFixed(1), cx, Math.max(T + 12, y - 4));

      ctx.fillStyle = axisText;
      ctx.font = "600 11px Inter, system-ui, sans-serif";
      ctx.textBaseline = "top";
      ctx.fillText(`#${i + 1}`, cx, T + ph + 8);
    });

    const meanY = T + ph * (1 - mean / maxKV);
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = meanColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(L, meanY);
    ctx.lineTo(w - R, meanY);
    ctx.stroke();
    ctx.restore();

    ctx.font = "700 10.5px Inter, system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillStyle = meanColor;
    ctx.fillText(`Mean ${mean.toFixed(1)} kV${readings.length > 1 ? ` (±${sd.toFixed(1)} SD)` : ""}`, w - R, 8);

    ctx.fillStyle = labelText;
    ctx.font = "700 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Breakdown Voltage (kV)", L, 8);
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText("Test Shot", L + pw / 2, h - 4);
  }

  /* -------------------- 4. 2-Parameter Weibull Probability Curve -------------------- */
  function drawWeibullPlot(canvas, weibull) {
    if (!canvas) return;
    const { ctx, w, h } = prepareCanvas(canvas, 255);
    ctx.clearRect(0, 0, w, h);

    const gridColor = cssVar("--chart-grid", "#e2e8f0");
    const axisText = cssVar("--muted", "#64748b");
    const labelText = cssVar("--ink", "#1e293b");
    const curveColor = cssVar("--accent", "#0284c7");

    const L = 52, R = 18, T = 30, B = 40;
    const pw = w - L - R;
    const ph = h - T - B;

    ctx.fillStyle = cssVar("--chart-bg", "rgba(148,163,184,0.04)");
    ctx.fillRect(L, T, pw, ph);

    if (!weibull) {
      ctx.strokeStyle = gridColor;
      ctx.strokeRect(L, T, pw, ph);
      ctx.fillStyle = axisText;
      ctx.font = "500 12.5px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Complete at least 3 shots to fit the Weibull CDF curve", L + pw / 2, T + ph / 2);
      return;
    }

    const minV = Math.max(0, Math.floor((weibull.b10 * 0.72) / 5) * 5);
    const maxV = Math.min(100, Math.max(minV + 15, Math.ceil((weibull.points[weibull.points.length - 1].v * 1.15) / 5) * 5));

    // Gridlines
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.font = "600 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let pct = 0; pct <= 100; pct += 20) {
      const y = T + ph * (1 - pct / 100);
      ctx.beginPath();
      ctx.moveTo(L, y);
      ctx.lineTo(w - R, y);
      ctx.stroke();
      ctx.fillStyle = axisText;
      ctx.fillText(`${pct}%`, L - 8, y);
    }

    const vStep = (maxV - minV) <= 25 ? 5 : 10;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let v = minV; v <= maxV; v += vStep) {
      const x = L + pw * ((v - minV) / (maxV - minV));
      ctx.beginPath();
      ctx.moveTo(x, T);
      ctx.lineTo(x, T + ph);
      ctx.stroke();
      ctx.fillStyle = axisText;
      ctx.fillText(String(v), x, T + ph + 8);
    }

    // B63.2 reference line
    const y63 = T + ph * (1 - 0.632);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "rgba(217, 119, 6, 0.7)";
    ctx.beginPath();
    ctx.moveTo(L, y63);
    ctx.lineTo(w - R, y63);
    ctx.stroke();
    ctx.restore();

    // Smooth Weibull CDF curve
    ctx.beginPath();
    const steps = 100;
    for (let i = 0; i <= steps; i++) {
      const v = minV + ((maxV - minV) * i) / steps;
      const F = v > 0 ? 1 - Math.exp(-Math.pow(v / weibull.eta, weibull.beta)) : 0;
      const x = L + pw * ((v - minV) / (maxV - minV));
      const y = T + ph * (1 - F);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = curveColor;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Empirical median-rank points
    weibull.points.forEach((p) => {
      const x = L + pw * ((p.v - minV) / (maxV - minV));
      const y = T + ph * (1 - p.F);
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#dc2626";
      ctx.fill();
      ctx.strokeStyle = cssVar("--surface", "#fff");
      ctx.lineWidth = 1.8;
      ctx.stroke();
    });

    // Annotations
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = "700 11px Inter, system-ui, sans-serif";
    ctx.fillStyle = labelText;
    ctx.fillText("Cumulative Probability F(V)", L, 8);
    ctx.textAlign = "right";
    ctx.fillStyle = curveColor;
    ctx.fillText(`β=${weibull.beta.toFixed(1)}  η=${weibull.eta.toFixed(1)} kV  R²=${weibull.r2.toFixed(2)}`, w - R, 8);
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = labelText;
    ctx.fillText("Breakdown Voltage (kV)", L + pw / 2, h - 4);
  }

  /* -------------------- 5. Multi-Series History Comparison Chart -------------------- */
  function drawComparisonChart(canvas, history) {
    if (!canvas) return;
    const { ctx, w, h } = prepareCanvas(canvas, 240);
    ctx.clearRect(0, 0, w, h);

    const gridColor = cssVar("--chart-grid", "#e2e8f0");
    const axisText = cssVar("--muted", "#64748b");
    const labelText = cssVar("--ink", "#1e293b");

    const L = 52, R = 18, T = 26, B = 48;
    const pw = w - L - R;
    const ph = h - T - B;

    ctx.fillStyle = cssVar("--chart-bg", "rgba(148,163,184,0.04)");
    ctx.fillRect(L, T, pw, ph);

    if (!history || !history.length) {
      ctx.strokeStyle = gridColor;
      ctx.strokeRect(L, T, pw, ph);
      ctx.fillStyle = axisText;
      ctx.font = "500 12.5px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Save oil runs or click 'Load 4-Oil Benchmark' to compare series", L + pw / 2, T + ph / 2);
      return;
    }

    const subset = history.slice(0, 6);
    const maxKV = 100;
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.font = "600 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let kv = 0; kv <= maxKV; kv += 20) {
      const y = T + ph * (1 - kv / maxKV);
      ctx.beginPath();
      ctx.moveTo(L, y);
      ctx.lineTo(w - R, y);
      ctx.stroke();
      ctx.fillStyle = axisText;
      ctx.fillText(String(kv), L - 8, y);
    }

    const slotW = pw / subset.length;
    const barW = Math.min(62, Math.max(22, slotW * 0.5));
    const fallbackPalette = ["#0284c7", "#0d9488", "#d97706", "#9333ea", "#e11d48", "#2563eb"];

    subset.forEach((item, i) => {
      const cx = L + slotW * i + slotW / 2;
      const bh = Math.max(2, ph * (item.mean / maxKV));
      const x = cx - barW / 2;
      const y = T + ph - bh;
      const color = item.color || fallbackPalette[i % fallbackPalette.length];

      ctx.fillStyle = color;
      roundRectTop(ctx, x, y, barW, bh, 6);
      ctx.fill();

      // Error bar (±1 SD)
      if (item.n > 1 && item.sd > 0) {
        const yTop = T + ph * (1 - Math.min(maxKV, item.mean + item.sd) / maxKV);
        const yBot = T + ph * (1 - Math.max(0, item.mean - item.sd) / maxKV);
        ctx.strokeStyle = labelText;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx, yTop);
        ctx.lineTo(cx, yBot);
        ctx.moveTo(cx - 6, yTop);
        ctx.lineTo(cx + 6, yTop);
        ctx.moveTo(cx - 6, yBot);
        ctx.lineTo(cx + 6, yBot);
        ctx.stroke();
      }

      // Mean value
      ctx.fillStyle = labelText;
      ctx.font = "700 11px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(`${item.mean.toFixed(1)}`, cx, Math.max(T + 12, Math.min(y - 4, T + ph * (1 - (item.mean + (item.sd || 0)) / maxKV) - 4)));

      // Short label wrapped safely
      ctx.fillStyle = axisText;
      ctx.font = "600 10.5px Inter, system-ui, sans-serif";
      ctx.textBaseline = "top";
      const lbl = item.samplesLabel.length > 16 ? item.samplesLabel.slice(0, 15) + "…" : item.samplesLabel;
      ctx.fillText(lbl, cx, T + ph + 8);
      ctx.font = "500 9.5px Inter, system-ui, sans-serif";
      ctx.fillText(`n=${item.n}, ${item.gapLabel} mm`, cx, T + ph + 23);
    });

    ctx.fillStyle = labelText;
    ctx.font = "700 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("Mean BDV ± 1 SD (kV) across Saved Series", L, 7);
  }

  global.BDVLab = global.BDVLab || {};
  global.BDVLab.charts = {
    drawRampPlot,
    drawOscilloscope,
    drawDistributionChart,
    drawWeibullPlot,
    drawComparisonChart
  };
})(window);
