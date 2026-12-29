(function (global) {
  "use strict";

  const OILS = {
    mineral: {
      id: "mineral",
      name: "Mineral insulating oil",
      shortName: "Mineral oil",
      baseKV: 62,
      exploratory: false,
      palette: {
        top: "#fffef0",
        bottom: "#efe0a3",
        line: "#d7c272",
        label: "#665520",
        bar: "#0284c7",
        opacity: 0.84
      },
      appearance: "water-white to very pale straw yellow",
      note: "Conventional mineral insulating-oil category. Simulated values are arbitrary teaching examples and not measured properties."
    },
    ester: {
      id: "ester",
      name: "Synthetic ester oil",
      shortName: "Synthetic ester",
      baseKV: 58,
      exploratory: false,
      palette: {
        top: "#fffefb",
        bottom: "#f3ebd0",
        line: "#dfd2a6",
        label: "#655936",
        bar: "#0d9488",
        opacity: 0.80
      },
      appearance: "crystal clear to very pale yellow",
      note: "Synthetic ester insulating-liquid category. Verify the specific product datasheet and applicable standard before any real test."
    },
    coconut: {
      id: "coconut",
      name: "Coconut oil (exploratory sample)",
      shortName: "Coconut · exploratory",
      baseKV: 38,
      exploratory: true,
      palette: {
        top: "#fffefa",
        bottom: "#f7efda",
        line: "#e2d4b0",
        label: "#66593b",
        bar: "#d97706",
        opacity: 0.78
      },
      appearance: "colorless to ultra-light yellow when liquid above ~25 °C",
      note: "Exploratory nonstandard comparison sample only. This simulation does not establish suitability for transformer service."
    },
    neem: {
      id: "neem",
      name: "Neem oil (exploratory sample)",
      shortName: "Neem · exploratory",
      baseKV: 32,
      exploratory: true,
      palette: {
        top: "#f6e39b",
        bottom: "#ce9d41",
        line: "#b5822b",
        label: "#5d3f0e",
        bar: "#9333ea",
        opacity: 0.88
      },
      appearance: "pale yellow to golden amber",
      note: "Exploratory nonstandard comparison sample only. This simulation does not establish suitability for transformer service."
    }
  };

  const STANDARDS = {
    custom: {
      id: "custom",
      label: "Custom exploration",
      badge: "Free parameters",
      gap: 2.5,
      ramp: 5.0,
      repeats: 5,
      electrode: "mushroom",
      description: "Free classroom configuration with faster ramp rate for smooth live demonstrations."
    },
    iec60156: {
      id: "iec60156",
      label: "IEC 60156 / IS 6792 (ref.)",
      badge: "2.50 mm · 2.0 kV/s · 6 shots",
      gap: 2.5,
      ramp: 2.0,
      repeats: 6,
      electrode: "mushroom",
      description: "Educational reference preset: 2.5 mm gap, 2 kV/s AC ramp, 6 shots, spherical/VDE mushroom electrodes. Verify rest/stirring intervals in the official standard."
    },
    astmd877: {
      id: "astmd877",
      label: "ASTM D877 (ref.)",
      badge: "2.50 mm · 3.0 kV/s · 5 shots",
      gap: 2.5,
      ramp: 3.0,
      repeats: 5,
      electrode: "disk",
      description: "Educational approximation of flat-disk testing (nominal 2.54 mm / 0.1 in. represented as 2.50 mm on slider, 3 kV/s, 5 shots). Verify exact standard details."
    },
    astmd1816: {
      id: "astmd1816",
      label: "ASTM D1816 (ref.)",
      badge: "2.00 mm · 0.5 kV/s · 5 shots",
      gap: 2.0,
      ramp: 0.5,
      repeats: 5,
      electrode: "mushroom",
      description: "Educational reference preset using VDE mushroom electrodes, 2.0 mm gap (1.0 or 2.0 mm common), 0.5 kV/s ramp, 5 shots. Always verify full procedure."
    }
  };

  const ELECTRODES = {
    mushroom: {
      id: "mushroom",
      label: "Mushroom (VDE)",
      factor: 1.0,
      enhancement: 1.06,
      note: "Quasi-uniform field profile used in IEC 60156 / ASTM D1816 style cells."
    },
    spherical: {
      id: "spherical",
      label: "Spherical",
      factor: 1.04,
      enhancement: 1.12,
      note: "Curved spherical electrodes; surface cleanliness strongly influences breakdown."
    },
    disk: {
      id: "disk",
      label: "Flat disk",
      factor: 0.92,
      enhancement: 1.24,
      note: "Cylindrical flat-faced disk pair (edge stress increases peak local field)."
    }
  };

  const MOISTURE_LEVELS = {
    dry: { id: "dry", label: "Dry (low)", factor: 1.0, haze: 0 },
    moderate: { id: "moderate", label: "Moderate", factor: 0.78, haze: 0.14 },
    elevated: { id: "elevated", label: "Elevated (wet)", factor: 0.58, haze: 0.30 }
  };

  const PARTICLE_LEVELS = {
    clean: { id: "clean", label: "Clean (filtered)", factor: 1.0, count: 0 },
    trace: { id: "trace", label: "Trace particles", factor: 0.85, count: 18 },
    elevated: { id: "elevated", label: "Elevated fibres / dust", factor: 0.68, count: 44 }
  };

  const AGING_LEVELS = {
    fresh: { id: "fresh", label: "Fresh / new", factor: 1.0, tint: 0 },
    service: { id: "service", label: "Service-aged", factor: 0.88, tint: 0.24 },
    degraded: { id: "degraded", label: "Severely oxidized", factor: 0.72, tint: 0.48 }
  };

  const ELECTRODE_FINISH = {
    polished: { id: "polished", label: "Polished", factor: 1.0 },
    pitted: { id: "pitted", label: "Lightly pitted", factor: 0.89 },
    fouled: { id: "fouled", label: "Carbon-fouled", factor: 0.76 }
  };

  const DETERMINISTIC_VARIATION = [-5.2, 2.4, -1.8, 4.1, -3.1, 1.2];

  // Illustrative 4-oil benchmark series for instant comparison chart exploration
  const DEMO_BENCHMARK = [
    { id: "demo-mineral", sample: "mineral", samplesLabel: "Mineral oil (demo)", color: "#0284c7", n: 6, gapLabel: "2.50", mean: 61.5, median: 61.3, range: 9.3, sd: 3.4, values: [56.8, 64.4, 60.2, 66.1, 58.9, 62.6], savedAt: "Benchmark Demo" },
    { id: "demo-ester", sample: "ester", samplesLabel: "Synthetic ester (demo)", color: "#0d9488", n: 6, gapLabel: "2.50", mean: 57.5, median: 57.4, range: 9.1, sd: 3.3, values: [52.9, 60.3, 56.1, 62.0, 54.8, 58.9], savedAt: "Benchmark Demo" },
    { id: "demo-coconut", sample: "coconut", samplesLabel: "Coconut · exploratory (demo)", color: "#d97706", n: 6, gapLabel: "2.50", mean: 37.6, median: 37.5, range: 8.8, sd: 3.2, values: [33.1, 40.3, 36.2, 41.9, 34.9, 39.2], savedAt: "Benchmark Demo" },
    { id: "demo-neem", sample: "neem", samplesLabel: "Neem · exploratory (demo)", color: "#9333ea", n: 6, gapLabel: "2.50", mean: 31.6, median: 31.4, range: 8.9, sd: 3.2, values: [27.0, 34.3, 30.1, 35.9, 28.9, 33.4], savedAt: "Benchmark Demo" }
  ];

  const QUIZ_QUESTIONS = [
    {
      id: "q1",
      question: "What does a transformer oil BDV test determine?",
      options: [
        { value: "a", text: "Oil kinematic viscosity" },
        { value: "b", text: "AC voltage at which electrical breakdown occurs under specified test conditions" },
        { value: "c", text: "Flash point and fire point of the oil" }
      ],
      answer: "b",
      explanation: "BDV measures the dielectric breakdown voltage between two electrodes immersed in oil under defined gap, electrode shape, ramp rate, and conditioning rules."
    },
    {
      id: "q2",
      question: "Why are multiple repeated test shots performed on a single oil sample?",
      options: [
        { value: "a", text: "To observe shot-to-shot variation and compute a representative mean and spread" },
        { value: "b", text: "To deliberately boil the oil inside the vessel" },
        { value: "c", text: "To avoid recording any individual reading" }
      ],
      answer: "a",
      explanation: "Breakdown in liquid dielectrics is statistical. Repeated shots reveal scatter caused by micro-bubbles, particles, or moisture and allow calculating mean, range, SD, and probability plots."
    },
    {
      id: "q3",
      question: "Which factors can significantly reduce the measured BDV of insulating oil?",
      options: [
        { value: "a", text: "Dissolved/free moisture, suspended particles, fibres, and air bubbles" },
        { value: "b", text: "The paint color of the test-set enclosure" },
        { value: "c", text: "The font size on the lab report sheet" }
      ],
      answer: "a",
      explanation: "Water droplets, fibres, particles, and gas bubbles distort the local electric field and form conductive or weak bridges that initiate breakdown at lower voltages."
    },
    {
      id: "q4",
      question: "What should govern the electrode gap, shape, ramp rate, and settling time in a real lab?",
      options: [
        { value: "a", text: "Visual guesswork based on the oil's color" },
        { value: "b", text: "The applicable test standard (e.g., IEC 60156 / IS 6792 / ASTM) and manufacturer instructions" },
        { value: "c", text: "Always choosing the highest ramp rate and largest gap available" }
      ],
      answer: "b",
      explanation: "BDV values depend heavily on test geometry and procedure, so results are meaningful only when obtained under a recognized standard and equipment manual."
    },
    {
      id: "q5",
      question: "Why is the protective enclosure interlock closed before switching HT ON?",
      options: [
        { value: "a", text: "To prevent accidental operator contact with lethal high voltage during testing" },
        { value: "b", text: "To make the oil look brighter inside the vessel" },
        { value: "c", text: "To stop the digital display from dimming" }
      ],
      answer: "a",
      explanation: "Test sets produce tens of kilovolts. Enclosures and interlocks prevent exposure to energized electrodes and must never be bypassed."
    },
    {
      id: "q6",
      question: "What is the safest procedure before opening a real test cell after a test?",
      options: [
        { value: "a", text: "Lift the lid immediately while the HT lamp is glowing" },
        { value: "b", text: "Follow the approved isolation, de-energization, and discharge procedure and verify safe state" },
        { value: "c", text: "Defeat the interlock switch with tape so it opens faster" }
      ],
      answer: "b",
      explanation: "Always confirm LT/HT are isolated, the circuit is fully discharged/earthed as required by the SOP, and the safe state is verified before touching the vessel."
    },
    {
      id: "q7",
      question: "For an AC RMS voltage V applied across gap d, how is the peak voltage V_pk related to V_rms?",
      options: [
        { value: "a", text: "V_pk ≈ √2 × V_rms (about 1.414 × V_rms)" },
        { value: "b", text: "V_pk = V_rms / 2" },
        { value: "c", text: "V_pk = V_rms × π" }
      ],
      answer: "a",
      explanation: "For a pure sinusoidal AC waveform, peak crest voltage is √2 × RMS. Insulating oil experiences this higher peak stress twice every cycle (100 times/s at 50 Hz)."
    },
    {
      id: "q8",
      question: "What does a 2-parameter Weibull characteristic value η (B63.2) represent in insulation testing?",
      options: [
        { value: "a", text: "The voltage at which approximately 63.2% of breakdowns are expected to have occurred" },
        { value: "b", text: "The exact flash point temperature of the oil" },
        { value: "c", text: "The transformer winding turns ratio" }
      ],
      answer: "a",
      explanation: "In Weibull reliability analysis, the scale parameter η corresponds to a cumulative failure probability F(η) = 1 − e⁻¹ ≈ 63.2%, while shape β indicates dispersion consistency."
    }
  ];

  const RUBRIC = [
    { criterion: "Principle & apparatus", marks: 4, evidence: "Explains dielectric breakdown, AC peak stress, electrode geometry, and HV test-set components." },
    { criterion: "Test procedure & interlocks", marks: 4, evidence: "Follows filling, enclosure closure, LT→HT sequence, stirring/settling, and standard preset." },
    { criterion: "Data recording & analytics", marks: 4, evidence: "Records repeated shots accurately; calculates mean, median, SD, range, V/d, and discusses scatter." },
    { criterion: "Interpretation & critical thinking", marks: 4, evidence: "Explains moisture, particles, aging, and temperature effects without unsupported pass/fail claims." },
    { criterion: "High-voltage safety", marks: 4, evidence: "Identifies lethal HV hazards, interlock discipline, isolation/discharge, and oil disposal." }
  ];

  global.BDVLab = global.BDVLab || {};
  global.BDVLab.data = {
    OILS,
    STANDARDS,
    ELECTRODES,
    MOISTURE_LEVELS,
    PARTICLE_LEVELS,
    AGING_LEVELS,
    ELECTRODE_FINISH,
    DETERMINISTIC_VARIATION,
    DEMO_BENCHMARK,
    QUIZ_QUESTIONS,
    RUBRIC
  };
})(window);
