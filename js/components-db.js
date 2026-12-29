/* =====================================================================
   EEE Virtual Lab Suite v4.0 — Complete Components Database (48 items)
   Works identically in Browser (window.EEELab.components) and Node.js
   ===================================================================== */
(function (root) {
  "use strict";

  const CATEGORIES = [
    { id: "all", label: "All Components" },
    { id: "sources", label: "Sources & Power" },
    { id: "passive", label: "Passive (R, L, C)" },
    { id: "semiconductor", label: "Diodes, LEDs & Transistors" },
    { id: "ic", label: "ICs & Analog" },
    { id: "switch", label: "Switches, Loads & Safety" },
    { id: "logic", label: "Digital Logic" },
    { id: "meter", label: "Meters & Probes" }
  ];

  // Crisp 64x40 IEEE/IEC style SVG symbols for palette, library cards, and canvas
  const SYMBOLS = {
    vdc: '<line x1="6" y1="20" x2="26" y2="20"/><line x1="26" y1="9" x2="26" y2="31" stroke-width="2.4"/><line x1="34" y1="14" x2="34" y2="26" stroke-width="3.2"/><line x1="34" y1="20" x2="58" y2="20"/><text x="19" y="13" font-size="9" font-weight="800" fill="currentColor" stroke="none">+</text><text x="41" y="13" font-size="9" font-weight="800" fill="currentColor" stroke="none">−</text>',
    vac: '<line x1="6" y1="20" x2="18" y2="20"/><circle cx="32" cy="20" r="13"/><path d="M24 20 Q28 11 32 20 T40 20"/><line x1="45" y1="20" x2="58" y2="20"/>',
    idc: '<line x1="6" y1="20" x2="18" y2="20"/><circle cx="32" cy="20" r="13"/><line x1="24" y1="20" x2="38" y2="20"/><path d="M34 15 L40 20 L34 25"/><line x1="45" y1="20" x2="58" y2="20"/>',
    gnd: '<line x1="32" y1="4" x2="32" y2="20"/><line x1="18" y1="20" x2="46" y2="20" stroke-width="2.6"/><line x1="23" y1="26" x2="41" y2="26" stroke-width="2.2"/><line x1="28" y1="32" x2="36" y2="32" stroke-width="1.8"/>',
    funcgen: '<line x1="6" y1="20" x2="16" y2="20"/><rect x="16" y="7" width="32" height="26" rx="4"/><path d="M21 20 L25 13 L29 20 L33 27 L37 20"/><path d="M38 14 V26 H43 V14"/><line x1="48" y1="20" x2="58" y2="20"/>',
    solar: '<line x1="6" y1="20" x2="20" y2="20"/><rect x="20" y="9" width="24" height="22" rx="2"/><line x1="20" y1="20" x2="44" y2="20"/><line x1="32" y1="9" x2="32" y2="31"/><path d="M21 3 L26 8 M28 3 L33 8"/><line x1="44" y1="20" x2="58" y2="20"/>',
    resistor: '<line x1="4" y1="20" x2="14" y2="20"/><path d="M14 20 L18 11 L24 29 L30 11 L36 29 L42 11 L46 20"/><line x1="46" y1="20" x2="60" y2="20"/>',
    pot: '<line x1="4" y1="24" x2="14" y2="24"/><path d="M14 24 L18 15 L24 33 L30 15 L36 33 L42 15 L46 24"/><line x1="46" y1="24" x2="60" y2="24"/><path d="M32 4 V14 M28 10 L32 14 L36 10"/>',
    ldr: '<line x1="4" y1="22" x2="16" y2="22"/><rect x="16" y="14" width="32" height="16" rx="2"/><line x1="48" y1="22" x2="60" y2="22"/><path d="M22 4 L28 11 M25 11 H28 V8 M31 4 L37 11 M34 11 H37 V8"/>',
    thermistor: '<line x1="4" y1="22" x2="16" y2="22"/><rect x="16" y="14" width="32" height="16" rx="2"/><line x1="48" y1="22" x2="60" y2="22"/><path d="M18 35 L23 35 L42 8"/>',
    capacitor: '<line x1="4" y1="20" x2="27" y2="20"/><line x1="27" y1="7" x2="27" y2="33" stroke-width="2.6"/><line x1="37" y1="7" x2="37" y2="33" stroke-width="2.6"/><line x1="37" y1="20" x2="60" y2="20"/>',
    ecap: '<line x1="4" y1="20" x2="27" y2="20"/><line x1="27" y1="7" x2="27" y2="33" stroke-width="2.6"/><path d="M39 7 Q33 20 39 33" stroke-width="2.4"/><line x1="36" y1="20" x2="60" y2="20"/><text x="18" y="13" font-size="9" font-weight="800" fill="currentColor" stroke="none">+</text>',
    inductor: '<line x1="4" y1="22" x2="14" y2="22"/><path d="M14 22 A6 8 0 0 1 23 22 A6 8 0 0 1 32 22 A6 8 0 0 1 41 22 A6 8 0 0 1 50 22"/><line x1="50" y1="22" x2="60" y2="22"/>',
    transformer: '<path d="M12 6 V34 M12 10 A5 5 0 0 1 12 20 A5 5 0 0 1 12 30"/><line x1="28" y1="6" x2="28" y2="34"/><line x1="36" y1="6" x2="36" y2="34"/><path d="M52 6 V34 M52 10 A5 5 0 0 0 52 20 A5 5 0 0 0 52 30"/>',
    diode: '<line x1="4" y1="20" x2="23" y2="20"/><polygon points="23,10 23,30 41,20" fill="currentColor" fill-opacity="0.16"/><line x1="41" y1="10" x2="41" y2="30" stroke-width="2.4"/><line x1="41" y1="20" x2="60" y2="20"/>',
    schottky: '<line x1="4" y1="20" x2="23" y2="20"/><polygon points="23,10 23,30 40,20" fill="currentColor" fill-opacity="0.16"/><path d="M36 12 V10 H40 V30 H44 V28" stroke-width="2.2"/><line x1="40" y1="20" x2="60" y2="20"/>',
    zener: '<line x1="4" y1="20" x2="23" y2="20"/><polygon points="23,10 23,30 40,20" fill="currentColor" fill-opacity="0.16"/><path d="M36 10 H40 V30 H44" stroke-width="2.4"/><line x1="40" y1="20" x2="60" y2="20"/>',
    led: '<line x1="4" y1="22" x2="22" y2="22"/><polygon points="22,13 22,31 39,22" fill="currentColor" fill-opacity="0.28"/><line x1="39" y1="13" x2="39" y2="31" stroke-width="2.4"/><line x1="39" y1="22" x2="60" y2="22"/><path d="M34 10 L41 3 M38 3 H41 V6 M42 12 L49 5 M46 5 H49 V8"/>',
    npn: '<line x1="6" y1="20" x2="26" y2="20"/><line x1="26" y1="8" x2="26" y2="32" stroke-width="2.6"/><line x1="26" y1="14" x2="46" y2="4"/><line x1="46" y1="4" x2="46" y2="0"/><line x1="26" y1="26" x2="46" y2="36"/><path d="M39 30 L45 35 L37 36"/><line x1="46" y1="36" x2="46" y2="40"/>',
    pnp: '<line x1="6" y1="20" x2="26" y2="20"/><line x1="26" y1="8" x2="26" y2="32" stroke-width="2.6"/><line x1="26" y1="14" x2="46" y2="4"/><path d="M33 8 L28 13 L35 14"/><line x1="26" y1="26" x2="46" y2="36"/>',
    mosfet: '<line x1="6" y1="28" x2="22" y2="28"/><line x1="22" y1="8" x2="22" y2="32"/><line x1="27" y1="7" x2="27" y2="14"/><line x1="27" y1="17" x2="27" y2="23"/><line x1="27" y1="26" x2="27" y2="33"/><line x1="27" y1="10" x2="46" y2="10"/><line x1="46" y1="2" x2="46" y2="10"/><line x1="27" y1="20" x2="46" y2="20"/><line x1="46" y1="20" x2="46" y2="38"/><line x1="27" y1="30" x2="46" y2="30"/>',
    bridge: '<polygon points="32,4 50,20 32,36 14,20" fill="none"/><line x1="4" y1="20" x2="14" y2="20"/><line x1="50" y1="20" x2="60" y2="20"/><text x="32" y="23" font-size="8.5" text-anchor="middle" font-weight="800" fill="currentColor" stroke="none">AC/DC</text>',
    opamp: '<polygon points="16,5 16,35 48,20" fill="currentColor" fill-opacity="0.08"/><line x1="4" y1="13" x2="16" y2="13"/><line x1="4" y1="27" x2="16" y2="27"/><line x1="48" y1="20" x2="60" y2="20"/><text x="20" y="16" font-size="9" font-weight="800" fill="currentColor" stroke="none">−</text><text x="20" y="30" font-size="9" font-weight="800" fill="currentColor" stroke="none">+</text>',
    ic: '<rect x="16" y="7" width="32" height="26" rx="3" fill="currentColor" fill-opacity="0.08"/><line x1="6" y1="13" x2="16" y2="13"/><line x1="6" y1="20" x2="16" y2="20"/><line x1="6" y1="27" x2="16" y2="27"/><line x1="48" y1="13" x2="58" y2="13"/><line x1="48" y1="20" x2="58" y2="20"/><line x1="48" y1="27" x2="58" y2="27"/><text x="32" y="23" font-size="9" text-anchor="middle" font-weight="800" fill="currentColor" stroke="none">IC</text>',
    relay: '<rect x="12" y="9" width="16" height="22" rx="2"/><line x1="34" y1="14" x2="52" y2="14"/><line x1="34" y1="28" x2="48" y2="20"/><circle cx="34" cy="28" r="2"/>',
    switch: '<line x1="4" y1="24" x2="20" y2="24"/><circle cx="20" cy="24" r="2.8"/><circle cx="44" cy="24" r="2.8"/><line x1="22" y1="22" x2="41" y2="11" stroke-width="2.4"/><line x1="44" y1="24" x2="60" y2="24"/>',
    pushbutton: '<line x1="4" y1="26" x2="20" y2="26"/><circle cx="20" cy="26" r="2.6"/><circle cx="44" cy="26" r="2.6"/><line x1="18" y1="17" x2="46" y2="17" stroke-width="2.4"/><line x1="32" y1="8" x2="32" y2="17"/><line x1="44" y1="26" x2="60" y2="26"/>',
    fuse: '<line x1="4" y1="20" x2="18" y2="20"/><rect x="18" y="13" width="28" height="14" rx="2"/><path d="M18 20 Q25 13 32 20 T46 20"/><line x1="46" y1="20" x2="60" y2="20"/>',
    lamp: '<line x1="4" y1="20" x2="19" y2="20"/><circle cx="32" cy="20" r="13"/><line x1="23" y1="11" x2="41" y2="29"/><line x1="41" y1="11" x2="23" y2="29"/><line x1="45" y1="20" x2="60" y2="20"/>',
    motor: '<line x1="4" y1="20" x2="19" y2="20"/><circle cx="32" cy="20" r="13"/><text x="32" y="24" font-size="13" text-anchor="middle" font-weight="800" fill="currentColor" stroke="none">M</text><line x1="45" y1="20" x2="60" y2="20"/>',
    buzzer: '<line x1="4" y1="20" x2="20" y2="20"/><path d="M20 12 A12 12 0 0 1 20 28 Z" fill="currentColor" fill-opacity="0.16"/><path d="M38 14 Q43 20 38 26 M44 10 Q52 20 44 30"/><line x1="48" y1="20" x2="60" y2="20"/>',
    logic_in: '<rect x="10" y="9" width="32" height="22" rx="4" fill="currentColor" fill-opacity="0.1"/><text x="26" y="24" font-size="11" text-anchor="middle" font-weight="800" fill="currentColor" stroke="none">0/1</text><line x1="42" y1="20" x2="60" y2="20"/>',
    logic_out: '<line x1="4" y1="20" x2="22" y2="20"/><circle cx="35" cy="20" r="12" fill="currentColor" fill-opacity="0.16"/><text x="35" y="24" font-size="10" text-anchor="middle" font-weight="800" fill="currentColor" stroke="none">Q</text>',
    and: '<line x1="4" y1="13" x2="18" y2="13"/><line x1="4" y1="27" x2="18" y2="27"/><path d="M18 7 H31 A13 13 0 0 1 31 33 H18 Z" fill="currentColor" fill-opacity="0.08"/><line x1="44" y1="20" x2="60" y2="20"/>',
    or: '<line x1="4" y1="13" x2="19" y2="13"/><line x1="4" y1="27" x2="19" y2="27"/><path d="M16 7 Q28 7 44 20 Q28 33 16 33 Q24 20 16 7 Z" fill="currentColor" fill-opacity="0.08"/><line x1="44" y1="20" x2="60" y2="20"/>',
    not: '<line x1="4" y1="20" x2="18" y2="20"/><polygon points="18,8 18,32 40,20" fill="currentColor" fill-opacity="0.08"/><circle cx="44" cy="20" r="4"/><line x1="48" y1="20" x2="60" y2="20"/>',
    nand: '<line x1="4" y1="13" x2="16" y2="13"/><line x1="4" y1="27" x2="16" y2="27"/><path d="M16 7 H28 A13 13 0 0 1 28 33 H16 Z" fill="currentColor" fill-opacity="0.08"/><circle cx="45" cy="20" r="4"/><line x1="49" y1="20" x2="60" y2="20"/>',
    nor: '<line x1="4" y1="13" x2="18" y2="13"/><line x1="4" y1="27" x2="18" y2="27"/><path d="M15 7 Q26 7 41 20 Q26 33 15 33 Q22 20 15 7 Z" fill="currentColor" fill-opacity="0.08"/><circle cx="45" cy="20" r="4"/><line x1="49" y1="20" x2="60" y2="20"/>',
    xor: '<line x1="4" y1="13" x2="16" y2="13"/><line x1="4" y1="27" x2="16" y2="27"/><path d="M13 7 Q21 20 13 33"/><path d="M18 7 Q30 7 45 20 Q30 33 18 33 Q26 20 18 7 Z" fill="currentColor" fill-opacity="0.08"/><line x1="45" y1="20" x2="60" y2="20"/>',
    voltmeter: '<line x1="4" y1="20" x2="18" y2="20"/><circle cx="32" cy="20" r="13"/><text x="32" y="25" font-size="13" text-anchor="middle" font-weight="800" fill="currentColor" stroke="none">V</text><line x1="45" y1="20" x2="60" y2="20"/>',
    ammeter: '<line x1="4" y1="20" x2="18" y2="20"/><circle cx="32" cy="20" r="13"/><text x="32" y="25" font-size="13" text-anchor="middle" font-weight="800" fill="currentColor" stroke="none">A</text><line x1="45" y1="20" x2="60" y2="20"/>',
    ohmmeter: '<line x1="4" y1="20" x2="18" y2="20"/><circle cx="32" cy="20" r="13"/><text x="32" y="25" font-size="13" text-anchor="middle" font-weight="800" fill="currentColor" stroke="none">Ω</text><line x1="45" y1="20" x2="60" y2="20"/>',
    wattmeter: '<line x1="4" y1="20" x2="18" y2="20"/><circle cx="32" cy="20" r="13"/><text x="32" y="25" font-size="13" text-anchor="middle" font-weight="800" fill="currentColor" stroke="none">W</text><line x1="45" y1="20" x2="60" y2="20"/>',
    scope: '<line x1="4" y1="20" x2="16" y2="20"/><rect x="16" y="7" width="32" height="26" rx="4"/><path d="M20 22 Q24 11 28 22 T36 22 T44 16"/><line x1="48" y1="20" x2="60" y2="20"/>'
  };

  // All 48 EEE Lab Components
  const COMPONENTS = [
    // --- Sources & Power (6) ---
    { id: "vdc", name: "DC Voltage Source", short: "DC Supply", category: "sources", symbol: "vdc", simulatable: true, defaultValue: 9, unit: "V", min: 0.5, max: 100, step: 0.5, pins: ["+", "−"], formula: "V_out = constant", typical: "0–30 V bench PSU, 9 V battery", use: "Energizes DC circuits for Ohm's law, theorems, LEDs, and bias tests.", safety: "Never short-circuit the terminals; limit current on bench PSUs." },
    { id: "vac", name: "AC Voltage Source", short: "AC Source", category: "sources", symbol: "vac", simulatable: true, defaultValue: 12, unit: "Vrms", min: 1, max: 240, step: 1, extra: { freq: 50 }, pins: ["L", "N"], formula: "v(t) = √2·Vrms·sin(2πft)", typical: "12 Vrms @ 50/60 Hz", use: "Powers rectifiers, RLC resonance, transformers, and AC phasor labs.", safety: "Treat AC > 30 Vrms as shock hazard; use isolation transformers." },
    { id: "idc", name: "DC Current Source", short: "Current Src", category: "sources", symbol: "idc", simulatable: true, defaultValue: 0.02, unit: "A", min: 0.001, max: 5, step: 0.001, pins: ["in", "out"], formula: "I = constant", typical: "10 mA – 1 A", use: "Norton equivalent verification and diode/sensor biasing.", safety: "Never leave an ideal high-voltage current source open-circuited." },
    { id: "gnd", name: "Ground (0 V Ref)", short: "GND", category: "sources", symbol: "gnd", simulatable: true, defaultValue: 0, unit: "V", pins: ["0V"], formula: "V_ref = 0 V", typical: "Reference node", use: "Defines the 0 V reference potential required for nodal circuit analysis.", safety: "Distinguish signal ground from protective earth (PE)." },
    { id: "funcgen", name: "Function Generator", short: "Func Gen", category: "sources", symbol: "funcgen", simulatable: true, defaultValue: 5, unit: "Vrms", min: 0.5, max: 20, step: 0.5, extra: { freq: 1000 }, pins: ["OUT", "GND"], formula: "Sine / Square / Triangle", typical: "1 Hz – 1 MHz, 50 Ω", use: "Provides variable-frequency waveforms for filter and Bode testing.", safety: "Match output impedance and never feed power rails back into OUT." },
    { id: "solar", name: "Solar / PV Cell", short: "PV Cell", category: "sources", symbol: "solar", simulatable: true, defaultValue: 5, unit: "V", min: 0.5, max: 24, step: 0.5, pins: ["+", "−"], formula: "P = V_oc·I_sc·FF", typical: "0.5 V per silicon cell", use: "Renewable energy lab demonstrations and MPPT basics.", safety: "Panels generate voltage whenever illuminated — cover before rewiring." },

    // --- Passive Components (8) ---
    { id: "resistor", name: "Resistor (Fixed)", short: "Resistor", category: "passive", symbol: "resistor", simulatable: true, defaultValue: 330, unit: "Ω", min: 1, max: 100000, step: 1, pins: ["1", "2"], formula: "V = I·R,  P = I²R", typical: "10 Ω – 100 kΩ, ¼ W / ½ W", use: "Current limiting, voltage division, biasing, and pull-up/down loads.", safety: "Check power rating (P = I²R) so resistors do not overheat." },
    { id: "pot", name: "Potentiometer", short: "Pot", category: "passive", symbol: "pot", simulatable: true, defaultValue: 1000, unit: "Ω", min: 10, max: 50000, step: 10, extra: { wiper: 50 }, pins: ["1", "2"], formula: "R_eff = R·(wiper%)", typical: "1 kΩ, 10 kΩ, 100 kΩ", use: "Adjustable resistance for bridge balancing, volume, and dimmer labs.", safety: "Do not overload the wiper track with high load current." },
    { id: "ldr", name: "LDR (Photoresistor)", short: "LDR", category: "passive", symbol: "ldr", simulatable: true, defaultValue: 500, unit: "lux", min: 10, max: 2000, step: 10, pins: ["1", "2"], formula: "R decreases as Lux rises", typical: "~200 Ω bright / ~100 kΩ dark", use: "Automatic street-light sensors and optical detection circuits.", safety: "Low-voltage signal sensor only." },
    { id: "thermistor", name: "NTC Thermistor", short: "Thermistor", category: "passive", symbol: "thermistor", simulatable: true, defaultValue: 25, unit: "°C", min: 0, max: 100, step: 1, pins: ["1", "2"], formula: "R(T) = R₀·e^(B(1/T−1/T₀))", typical: "10 kΩ @ 25 °C", use: "Temperature sensing, compensation, and thermal bridge labs.", safety: "Limit self-heating current for accurate temperature reading." },
    { id: "capacitor", name: "Capacitor (Non-Polar)", short: "Capacitor", category: "passive", symbol: "capacitor", simulatable: true, defaultValue: 10, unit: "µF", min: 0.01, max: 10000, step: 0.1, pins: ["1", "2"], formula: "i = C·dv/dt,  Xc = 1/(2πfC)", typical: "10 pF – 100 µF", use: "RC transients, AC coupling, filtering, decoupling, and power factor correction.", safety: "Discharge capacitors through a bleed resistor before touching." },
    { id: "ecap", name: "Electrolytic Capacitor", short: "El. Cap", category: "passive", symbol: "ecap", simulatable: true, defaultValue: 100, unit: "µF", min: 1, max: 10000, step: 1, pins: ["+", "−"], formula: "i = C·dv/dt (polarized)", typical: "1 µF – 4700 µF, 16–50 V", use: "Power supply ripple smoothing, bulk storage, and timing circuits.", safety: "Strictly observe polarity (+) / (−) — reverse voltage can rupture." },
    { id: "inductor", name: "Inductor / Coil", short: "Inductor", category: "passive", symbol: "inductor", simulatable: true, defaultValue: 100, unit: "mH", min: 1, max: 5000, step: 1, pins: ["1", "2"], formula: "v = L·di/dt,  XL = 2πfL", typical: "10 µH – 1 H", use: "RL transients, RLC resonance, chokes, and switching converters.", safety: "Opening current abruptly creates high inductive kickback voltage." },
    { id: "transformer", name: "Single-Phase Transformer", short: "Transformer", category: "passive", symbol: "transformer", simulatable: false, defaultValue: 2, unit: "ratio", pins: ["P1", "P2", "S1", "S2"], formula: "Vs/Vp = Ns/Np = Ip/Is", typical: "230 V / 12 V, 50 Hz", use: "Voltage step-up/down, isolation, and impedance matching.", safety: "Check primary/secondary ratings and always ground the frame." },

    // --- Semiconductors & Optoelectronics (11) ---
    { id: "diode", name: "PN Junction Diode", short: "Diode (Si)", category: "semiconductor", symbol: "diode", simulatable: true, defaultValue: 0.7, unit: "Vf", min: 0.2, max: 1.2, step: 0.05, pins: ["A", "K"], formula: "I = Is·(e^(Vd/nVt) − 1)", typical: "1N4007 (0.7 V Si, 1 A)", use: "Rectification, clamping, polarity protection, and flyback paths.", safety: "Verify peak inverse voltage (PIV) exceeds source peak." },
    { id: "schottky", name: "Schottky Diode", short: "Schottky", category: "semiconductor", symbol: "schottky", simulatable: true, defaultValue: 0.3, unit: "Vf", min: 0.15, max: 0.5, step: 0.05, pins: ["A", "K"], formula: "Low Vf ≈ 0.2–0.35 V", typical: "1N5819 (0.3 V, fast)", use: "High-efficiency SMPS, solar blocking, and fast switching.", safety: "Higher reverse leakage current than standard silicon diodes." },
    { id: "zener", name: "Zener Diode", short: "Zener", category: "semiconductor", symbol: "zener", simulatable: true, defaultValue: 5.1, unit: "Vz", min: 2.4, max: 24, step: 0.1, pins: ["A", "K"], formula: "Reverse clamp at Vz", typical: "3.3 V – 15 V, 0.5–1 W", use: "Shunt voltage regulation, clipping, and over-voltage protection.", safety: "Always include a series resistor to limit Zener current Iz." },
    { id: "led_red", name: "LED (Red)", short: "Red LED", category: "semiconductor", symbol: "led", color: "#ef4444", simulatable: true, defaultValue: 1.9, unit: "Vf", min: 1.6, max: 2.4, step: 0.1, pins: ["A", "K"], formula: "R = (Vs − Vf) / If", typical: "Vf ≈ 1.9 V, If = 10–20 mA", use: "Status indicators, optical signaling, and current-limit experiments.", safety: "Always wire in series with a resistor — never connect raw to PSU." },
    { id: "led_green", name: "LED (Green)", short: "Green LED", category: "semiconductor", symbol: "led", color: "#22c55e", simulatable: true, defaultValue: 2.1, unit: "Vf", min: 1.8, max: 2.6, step: 0.1, pins: ["A", "K"], formula: "R = (Vs − Vf) / If", typical: "Vf ≈ 2.1 V, If = 10–20 mA", use: "Logic HIGH indicators and circuit lab displays.", safety: "Reverse polarity blocks current; check flat cathode side." },
    { id: "led_blue", name: "LED (Blue)", short: "Blue LED", category: "semiconductor", symbol: "led", color: "#3b82f6", simulatable: true, defaultValue: 3.0, unit: "Vf", min: 2.6, max: 3.5, step: 0.1, pins: ["A", "K"], formula: "R = (Vs − Vf) / If", typical: "Vf ≈ 3.0 V, If = 10–20 mA", use: "High-brightness indicators and photon energy labs.", safety: "Needs > 3.0 V supply to turn on brightly." },
    { id: "led_yellow", name: "LED (Yellow)", short: "Yellow LED", category: "semiconductor", symbol: "led", color: "#eab308", simulatable: true, defaultValue: 2.0, unit: "Vf", min: 1.8, max: 2.4, step: 0.1, pins: ["A", "K"], formula: "R = (Vs − Vf) / If", typical: "Vf ≈ 2.0 V, If = 10–20 mA", use: "Warning lights and comparator output indicators.", safety: "Limit continuous current to ≤ 20 mA for 5 mm LEDs." },
    { id: "npn", name: "NPN BJT Transistor", short: "NPN BJT", category: "semiconductor", symbol: "npn", simulatable: false, defaultValue: 100, unit: "β (hFE)", pins: ["C", "B", "E"], formula: "Ic = β·Ib,  Vbe ≈ 0.7 V", typical: "BC547, 2N2222", use: "Common-emitter amplification and low-side electronic switching.", safety: "Use a base resistor to limit Ib and prevent thermal runaway." },
    { id: "pnp", name: "PNP BJT Transistor", short: "PNP BJT", category: "semiconductor", symbol: "pnp", simulatable: false, defaultValue: 100, unit: "β (hFE)", pins: ["C", "B", "E"], formula: "Ic = β·Ib (current out B)", typical: "BC557, 2N2907", use: "High-side switching and push-pull complementary stages.", safety: "Mind opposite Vbe / Vce polarity compared to NPN." },
    { id: "mosfet", name: "N-Ch MOSFET", short: "MOSFET", category: "semiconductor", symbol: "mosfet", simulatable: false, defaultValue: 2.5, unit: "Vgs(th)", pins: ["D", "G", "S"], formula: "Id = k(Vgs − Vth)²", typical: "IRF540, IRLZ44N", use: "Power switching, PWM motor drives, and DC-DC converters.", safety: "Static-sensitive gate; use a gate pull-down resistor." },
    { id: "bridge", name: "Bridge Rectifier", short: "Bridge", category: "semiconductor", symbol: "bridge", simulatable: false, defaultValue: 1.4, unit: "2·Vf", pins: ["AC1", "AC2", "+", "−"], formula: "Vdc ≈ 0.636·Vpk − 1.4 V", typical: "4 × 1N4007 / W10 module", use: "Full-wave AC to pulsating DC conversion in power supplies.", safety: "Ensure PIV and surge current ratings fit transformer secondary." },

    // --- ICs & Analog (4) ---
    { id: "opamp", name: "Operational Amplifier", short: "Op-Amp 741", category: "ic", symbol: "opamp", simulatable: false, defaultValue: 100000, unit: "A_OL", pins: ["−", "+", "OUT"], formula: "Av(inv) = −Rf/Rin", typical: "LM741, TL081, LM358", use: "Inverting/non-inverting amps, integrators, filters, and comparators.", safety: "Respect dual/single supply rails and max differential input." },
    { id: "timer555", name: "555 Timer IC", short: "555 IC", category: "ic", symbol: "ic", simulatable: false, defaultValue: 1000, unit: "Hz", pins: ["GND", "TRG", "OUT", "RST", "CV", "THR", "DIS", "VCC"], formula: "f = 1.44 / ((R1+2R2)·C)", typical: "NE555 (4.5–16 V)", use: "Square-wave oscillators, PWM generators, and monostable delays.", safety: "Check pin 1 orientation notch before powering up." },
    { id: "reg7805", name: "7805 Voltage Regulator", short: "7805 (+5V)", category: "ic", symbol: "ic", simulatable: false, defaultValue: 5, unit: "V", pins: ["IN", "GND", "OUT"], formula: "V_out = +5.0 V (Vin ≥ 7 V)", typical: "LM7805, max 1 A", use: "Fixed +5 V regulated rail for logic and microcontroller labs.", safety: "Add a heatsink if (Vin − 5 V) × I_load > 1 W." },
    { id: "relay", name: "SPDT Relay", short: "Relay", category: "ic", symbol: "relay", simulatable: false, defaultValue: 5, unit: "V coil", pins: ["Coil+", "Coil−", "COM", "NO", "NC"], formula: "Magnetic coil → switch", typical: "5 V / 12 V coil, 10 A contact", use: "Isolates low-power control logic from high-power AC/DC loads.", safety: "Always add a flyback diode across the relay coil." },

    // --- Switches, Loads & Protection (6) ---
    { id: "switch", name: "SPST Toggle Switch", short: "Switch", category: "switch", symbol: "switch", simulatable: true, defaultValue: 1, unit: "state", extra: { closed: true }, pins: ["1", "2"], formula: "Closed ≈ 0.01 Ω / Open = ∞", typical: "Manual toggle ON/OFF", use: "Open/close current paths cleanly during live experiments.", safety: "Switch off power before changing wiring connections." },
    { id: "pushbutton", name: "Pushbutton (NO)", short: "Pushbtn", category: "switch", symbol: "pushbutton", simulatable: true, defaultValue: 0, unit: "state", extra: { closed: false }, pins: ["1", "2"], formula: "Normally open contact", typical: "Momentary tactile switch", use: "Triggering, pulse generation, and testing starter circuits.", safety: "Keep ratings within low-voltage lab limits." },
    { id: "fuse", name: "Fuse (Overcurrent)", short: "Fuse", category: "switch", symbol: "fuse", simulatable: true, defaultValue: 0.5, unit: "A max", min: 0.05, max: 10, step: 0.05, pins: ["1", "2"], formula: "Blows when |I| > I_rated", typical: "0.25 A – 5 A glass fuse", use: "Overcurrent & short-circuit protection (visually blows on fault!).", safety: "Never bypass a blown fuse with wire — locate the fault first." },
    { id: "lamp", name: "Incandescent Lamp", short: "Lamp", category: "switch", symbol: "lamp", simulatable: true, defaultValue: 100, unit: "Ω", min: 5, max: 2000, step: 5, pins: ["1", "2"], formula: "Brightness ∝ P = I²R", typical: "6 V / 12 V test bulb", use: "Visual power load for Ohm's law, switches, and bridge tests.", safety: "Filament bulbs get warm under continuous power." },
    { id: "motor", name: "DC Motor", short: "DC Motor", category: "switch", symbol: "motor", simulatable: true, defaultValue: 40, unit: "Ω", min: 5, max: 500, step: 5, pins: ["+", "−"], formula: "T = k·I,  E_b = k·ω", typical: "6 V – 12 V brushed DC", use: "Electromechanical energy conversion and speed control demos.", safety: "Secure the shaft and use flyback protection with PWM/relays." },
    { id: "buzzer", name: "Piezo Buzzer", short: "Buzzer", category: "switch", symbol: "buzzer", simulatable: true, defaultValue: 150, unit: "Ω", min: 20, max: 1000, step: 10, pins: ["+", "−"], formula: "Acoustic alert when energized", typical: "5 V – 12 V active buzzer", use: "Continuity testers, alarm demos, and fault indicators.", safety: "Observe DC polarity on active piezo buzzers." },

    // --- Digital Logic Gates (8) ---
    { id: "logic_in", name: "Logic Input (0 / 1)", short: "Logic In", category: "logic", symbol: "logic_in", simulatable: true, defaultValue: 1, unit: "bit", extra: { closed: true }, pins: ["OUT"], formula: "0 = 0 V,  1 = +5 V", typical: "TTL / CMOS toggle", use: "Drives digital logic gate inputs HIGH (1) or LOW (0).", safety: "Match logic family voltage (3.3 V vs 5 V)." },
    { id: "logic_out", name: "Logic Output LED", short: "Logic Out", category: "logic", symbol: "logic_out", simulatable: true, defaultValue: 0, unit: "bit", pins: ["IN"], formula: "ON when V > 2.5 V", typical: "Probe indicator", use: "Reads digital output state (1 = HIGH, 0 = LOW).", safety: "Indicators show steady/low-speed logic states." },
    { id: "and", name: "AND Gate", short: "AND", category: "logic", symbol: "and", simulatable: true, defaultValue: 0, unit: "gate", pins: ["A", "B", "Y"], formula: "Y = A · B", typical: "7408 Quad 2-in AND", use: "Outputs 1 only when BOTH inputs are 1.", safety: "Never leave CMOS inputs floating." },
    { id: "or", name: "OR Gate", short: "OR", category: "logic", symbol: "or", simulatable: true, defaultValue: 0, unit: "gate", pins: ["A", "B", "Y"], formula: "Y = A + B", typical: "7432 Quad 2-in OR", use: "Outputs 1 if EITHER input is 1.", safety: "Use decoupling caps across IC Vcc/GND." },
    { id: "not", name: "NOT Gate (Inverter)", short: "NOT", category: "logic", symbol: "not", simulatable: true, defaultValue: 0, unit: "gate", pins: ["A", "Y"], formula: "Y = Ā", typical: "7404 Hex Inverter", use: "Complements / inverts the input logic state.", safety: "Check fan-out limit when driving loads." },
    { id: "nand", name: "NAND Gate", short: "NAND", category: "logic", symbol: "nand", simulatable: true, defaultValue: 0, unit: "gate", pins: ["A", "B", "Y"], formula: "Y = ¬(A · B)", typical: "7400 Universal Gate", use: "Universal gate — any Boolean function can be built with NAND.", safety: "Tie unused inputs HIGH or LOW." },
    { id: "nor", name: "NOR Gate", short: "NOR", category: "logic", symbol: "nor", simulatable: true, defaultValue: 0, unit: "gate", pins: ["A", "B", "Y"], formula: "Y = ¬(A + B)", typical: "7402 Universal Gate", use: "Universal gate — forms SR latches and combinational logic.", safety: "Verify IC pinout before energizing." },
    { id: "xor", name: "XOR Gate", short: "XOR", category: "logic", symbol: "xor", simulatable: true, defaultValue: 0, unit: "gate", pins: ["A", "B", "Y"], formula: "Y = A ⊕ B", typical: "7486 Quad 2-in XOR", use: "Half-adders, parity checkers, and equality detectors.", safety: "Check propagation delay at high frequencies." },

    // --- Meters & Probes (5) ---
    { id: "voltmeter", name: "Voltmeter (Parallel)", short: "Voltmeter", category: "meter", symbol: "voltmeter", simulatable: true, defaultValue: 0, unit: "V", pins: ["+", "−"], formula: "Measures ΔV = V+ − V−", typical: "High Z (≥ 10 MΩ)", use: "Connect in PARALLEL across any component to read voltage drop.", safety: "Never set to Amps range when measuring across a voltage source." },
    { id: "ammeter", name: "Ammeter (Series)", short: "Ammeter", category: "meter", symbol: "ammeter", simulatable: true, defaultValue: 0, unit: "A", pins: ["+", "−"], formula: "Measures branch current I", typical: "Very low Z (< 0.1 Ω)", use: "Connect in SERIES inside a branch to measure current.", safety: "Never connect in parallel directly across a voltage source!" },
    { id: "ohmmeter", name: "Ohmmeter (Resistance)", short: "Ohmmeter", category: "meter", symbol: "ohmmeter", simulatable: true, defaultValue: 0, unit: "Ω", pins: ["1", "2"], formula: "R_eq = V_test / I_test", typical: "De-energized measurement", use: "Checks resistor values and continuity.", safety: "Always disconnect power before measuring resistance." },
    { id: "wattmeter", name: "Wattmeter (Power)", short: "Wattmeter", category: "meter", symbol: "wattmeter", simulatable: true, defaultValue: 0, unit: "W", pins: ["+", "−"], formula: "P = V · I", typical: "Real power measurement", use: "Displays instantaneous electrical power dissipated in a branch.", safety: "Check both voltage and current coil ratings." },
    { id: "scope", name: "Oscilloscope Probe", short: "Scope Probe", category: "meter", symbol: "scope", simulatable: true, defaultValue: 0, unit: "V(t)", pins: ["TIP", "GND"], formula: "Plots real-time v(t)", typical: "1× / 10× probe", use: "Displays AC waveforms, RC/RL transients, and rectifier ripple.", safety: "Probe ground clip is tied to earth on bench oscilloscopes." }
  ];

  const COMPONENT_MAP = Object.fromEntries(COMPONENTS.map((c) => [c.id, c]));

  function formatSI(value, unit) {
    if (!Number.isFinite(value)) return "—";
    const abs = Math.abs(value);
    if (unit === "Ω") {
      if (abs >= 1e6) return (value / 1e6).toFixed(2) + " MΩ";
      if (abs >= 1e3) return (value / 1e3).toFixed(2) + " kΩ";
      return value.toFixed(1) + " Ω";
    }
    if (unit === "A") {
      if (abs === 0) return "0.00 mA";
      if (abs < 0.001) return (value * 1e6).toFixed(1) + " µA";
      if (abs < 1) return (value * 1e3).toFixed(2) + " mA";
      return value.toFixed(3) + " A";
    }
    if (unit === "W") {
      if (abs === 0) return "0.0 mW";
      if (abs < 1) return (value * 1e3).toFixed(1) + " mW";
      return value.toFixed(3) + " W";
    }
    if (unit === "V" || unit === "Vrms") {
      if (abs < 0.001 && abs > 0) return (value * 1e3).toFixed(2) + " mV";
      return value.toFixed(2) + " " + unit;
    }
    if (unit === "µF") {
      if (abs >= 1000) return (value / 1000).toFixed(2) + " mF";
      if (abs < 1) return (value * 1000).toFixed(0) + " nF";
      return value.toFixed(1) + " µF";
    }
    if (unit === "mH") {
      if (abs >= 1000) return (value / 1000).toFixed(2) + " H";
      return value.toFixed(0) + " mH";
    }
    return `${value} ${unit || ""}`.trim();
  }

  // Standard 4-band resistor color code helper
  const BAND_COLORS = ["#111827", "#78350f", "#dc2626", "#f97316", "#eab308", "#16a34a", "#2563eb", "#7c3aed", "#6b7280", "#f8fafc"];
  function resistorColorBands(ohms) {
    if (!Number.isFinite(ohms) || ohms < 1) return ["#78350f", "#111827", "#111827", "#ca8a04"];
    const exp = Math.floor(Math.log10(ohms));
    const norm = Math.round(ohms / Math.pow(10, exp - 1));
    const d1 = Math.floor(norm / 10) % 10;
    const d2 = norm % 10;
    const mult = Math.max(0, Math.min(9, exp - 1));
    return [BAND_COLORS[d1], BAND_COLORS[d2], BAND_COLORS[mult], "#ca8a04"];
  }

  const exported = { CATEGORIES, SYMBOLS, COMPONENTS, COMPONENT_MAP, formatSI, resistorColorBands };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  if (root) {
    root.EEELab = root.EEELab || {};
    root.EEELab.components = exported;
  }
})(typeof window !== "undefined" ? window : globalThis);
