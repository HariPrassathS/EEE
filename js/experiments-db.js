/* =====================================================================
   EEE Virtual Lab Suite v4.0 — 22 Structured Experiments Catalog
   Starts from Ohm's Law through KVL/KCL, Theorems, Diodes, LEDs, Zener,
   Rectifiers, RC/RL/RLC, Sensors, Protection, Logic, Machines & HV BDV!
   Works identically in Browser (window.EEELab.experiments) and Node.js.
   ===================================================================== */
(function (root) {
  "use strict";

  const EXP_CATEGORIES = [
    { id: "all", label: "All Experiments (22)" },
    { id: "basics", label: "Basic Electrical" },
    { id: "theorems", label: "Network Theorems" },
    { id: "electronics", label: "Diodes, LEDs & Zener" },
    { id: "ac", label: "Transients & AC / RLC" },
    { id: "sensors", label: "Sensors & Protection" },
    { id: "digital", label: "Digital Logic & Machines" },
    { id: "hv", label: "High Voltage (BDV)" }
  ];

  // Compact helper for defining clean grid-aligned circuits
  const C = (id, type, x, y, value, rot = 0, extra = undefined, label = undefined) => ({
    id, type, x, y, value, rot, ...(extra ? { extra } : {}), ...(label ? { label } : {})
  });
  // Wire connects component A pin index (0,1,2) to component B pin index (0,1,2)
  const W = (a, ap, b, bp) => [a, ap, b, bp];

  const EXPERIMENTS = [
    {
      id: "exp01_ohms_law",
      number: "01",
      title: "Ohm's Law Verification",
      category: "basics",
      difficulty: "Beginner",
      aim: "Verify the linear relationship V = I × R across a fixed resistor using a series ammeter and parallel voltmeter.",
      formula: "I = V / R   |   P = V × I",
      theory: "At constant temperature, the current flowing through an ohmic resistor is directly proportional to the applied voltage across it and inversely proportional to its resistance.",
      steps: [
        "Click Run Simulation and read the ammeter (A) and voltmeter (V).",
        "At V = 12 V and R = 100 Ω, expected current is 120.00 mA.",
        "Select the resistor or DC supply and vary values to confirm I = V / R."
      ],
      expectedNote: "With V = 12 V and R = 100 Ω → I = 120.00 mA, V_R = 12.00 V, P = 1.44 W.",
      schematic: {
        components: [
          C("V1", "vdc", 140, 220, 12, 90),
          C("A1", "ammeter", 300, 120, 0, 0),
          C("R1", "resistor", 480, 220, 100, 90),
          C("VM1", "voltmeter", 620, 220, 0, 90),
          C("G1", "gnd", 140, 340, 0, 0)
        ],
        wires: [
          W("V1", 0, "A1", 0),
          W("A1", 1, "R1", 0),
          W("R1", 1, "V1", 1),
          W("R1", 0, "VM1", 0),
          W("R1", 1, "VM1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp02_series_kvl",
      number: "02",
      title: "Resistors in Series & KVL",
      category: "basics",
      difficulty: "Beginner",
      aim: "Verify total resistance R_eq = R1 + R2 and Kirchhoff's Voltage Law (V_s = V1 + V2).",
      formula: "R_eq = R1 + R2   |   V_s = V1 + V2",
      theory: "In a series loop the same current flows through every resistor. The algebraic sum of voltage drops around the closed loop equals the source voltage.",
      steps: [
        "Run with V = 12 V, R1 = 100 Ω, R2 = 200 Ω.",
        "Confirm I = 40.00 mA everywhere in the loop.",
        "Verify V1 (4.00 V) + V2 (8.00 V) = 12.00 V."
      ],
      expectedNote: "R_eq = 300 Ω → I = 40.00 mA, V1 = 4.00 V, V2 = 8.00 V.",
      schematic: {
        components: [
          C("V1", "vdc", 140, 220, 12, 90),
          C("A1", "ammeter", 270, 120, 0, 0),
          C("R1", "resistor", 420, 120, 100, 0),
          C("R2", "resistor", 560, 220, 200, 90),
          C("VM1", "voltmeter", 420, 240, 0, 0),
          C("G1", "gnd", 140, 340, 0, 0)
        ],
        wires: [
          W("V1", 0, "A1", 0),
          W("A1", 1, "R1", 0),
          W("R1", 1, "R2", 0),
          W("R2", 1, "V1", 1),
          W("R1", 0, "VM1", 0),
          W("R1", 1, "VM1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp03_parallel_kcl",
      number: "03",
      title: "Resistors in Parallel & KCL",
      category: "basics",
      difficulty: "Beginner",
      aim: "Verify reciprocal equivalent resistance and Kirchhoff's Current Law (I_total = I1 + I2).",
      formula: "1/R_eq = 1/R1 + 1/R2   |   I_T = I1 + I2",
      theory: "Parallel branches share identical voltage across their terminals. Total supply current splits inversely proportional to each branch resistance.",
      steps: [
        "Run with V = 12 V, R1 = 200 Ω, R2 = 400 Ω.",
        "Check I1 = 60.00 mA and I2 = 30.00 mA.",
        "Verify I_total = 90.00 mA (R_eq = 133.3 Ω)."
      ],
      expectedNote: "I1 = 60.00 mA, I2 = 30.00 mA, I_T = 90.00 mA.",
      schematic: {
        components: [
          C("V1", "vdc", 130, 230, 12, 90),
          C("A0", "ammeter", 250, 120, 0, 0),
          C("A1", "ammeter", 380, 180, 0, 90),
          C("R1", "resistor", 380, 280, 200, 90),
          C("A2", "ammeter", 540, 180, 0, 90),
          C("R2", "resistor", 540, 280, 400, 90),
          C("G1", "gnd", 130, 355, 0, 0)
        ],
        wires: [
          W("V1", 0, "A0", 0),
          W("A0", 1, "A1", 0),
          W("A1", 1, "R1", 0),
          W("A0", 1, "A2", 0),
          W("A2", 1, "R2", 0),
          W("R1", 1, "V1", 1),
          W("R2", 1, "V1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp04_voltage_divider",
      number: "04",
      title: "Voltage Divider Network",
      category: "basics",
      difficulty: "Beginner",
      aim: "Verify output voltage V_out = V_in × R2 / (R1 + R2) and explore loading effects.",
      formula: "V_out = V_in · R2 / (R1 + R2)",
      theory: "Two series resistors divide an input voltage proportionally. Adding a load resistor in parallel with R2 reduces the effective lower resistance and sags V_out.",
      steps: [
        "Start with V_in = 10 V, R1 = 1000 Ω, R2 = 1000 Ω.",
        "Read voltmeter V_out = 5.00 V (exact 50% division).",
        "Change R2 to 3000 Ω and confirm V_out rises to 7.50 V."
      ],
      expectedNote: "At R1 = R2 = 1 kΩ, V_in = 10 V → V_out = 5.00 V, I = 5.00 mA.",
      schematic: {
        components: [
          C("V1", "vdc", 160, 230, 10, 90),
          C("R1", "resistor", 360, 150, 1000, 90),
          C("R2", "resistor", 360, 280, 1000, 90),
          C("VM1", "voltmeter", 540, 280, 0, 90),
          C("G1", "gnd", 160, 355, 0, 0)
        ],
        wires: [
          W("V1", 0, "R1", 0),
          W("R1", 1, "R2", 0),
          W("R2", 1, "V1", 1),
          W("R2", 0, "VM1", 0),
          W("R2", 1, "VM1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp05_wheatstone_bridge",
      number: "05",
      title: "Wheatstone Bridge (Null Balance)",
      category: "basics",
      difficulty: "Intermediate",
      aim: "Verify the bridge balance condition R1/R2 = R3/R4 where bridge current and voltage drop to zero.",
      formula: "Balanced when R1·R4 = R2·R3  →  ΔV = 0 V",
      theory: "A Wheatstone bridge measures unknown resistance precisely by adjusting a variable arm until the potential difference between the two mid-nodes equals exactly zero.",
      steps: [
        "Run with all arms equal to 1000 Ω (balanced) → VM = 0.00 V.",
        "Change R4 to 1500 Ω and observe bridge unbalance voltage.",
        "Adjust R3 to 1500 Ω to restore exact null balance."
      ],
      expectedNote: "Balanced (all 1 kΩ): ΔV = 0.00 V. Unbalanced (R4 = 1.5 kΩ): ΔV = −1.00 V.",
      schematic: {
        components: [
          C("V1", "vdc", 120, 230, 10, 90),
          C("R1", "resistor", 290, 140, 1000, 90),
          C("R2", "resistor", 290, 300, 1000, 90),
          C("R3", "resistor", 540, 140, 1000, 90),
          C("R4", "resistor", 540, 300, 1000, 90),
          C("VM1", "voltmeter", 415, 220, 0, 0),
          C("G1", "gnd", 120, 355, 0, 0)
        ],
        wires: [
          W("V1", 0, "R1", 0),
          W("V1", 0, "R3", 0),
          W("R1", 1, "R2", 0),
          W("R3", 1, "R4", 0),
          W("R2", 1, "V1", 1),
          W("R4", 1, "V1", 1),
          W("R1", 1, "VM1", 0),
          W("R3", 1, "VM1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp06_thevenin",
      number: "06",
      title: "Thevenin's Theorem Verification",
      category: "theorems",
      difficulty: "Intermediate",
      aim: "Verify open-circuit voltage V_th and load current I_L = V_th / (R_th + R_L) for a resistive divider network.",
      formula: "I_L = V_th / (R_th + R_L)",
      theory: "Any linear two-terminal network can be replaced by a single voltage source V_th in series with equivalent resistance R_th across the load terminals.",
      steps: [
        "V1 = 12 V, R1 = 100 Ω, R2 = 100 Ω give V_th = 6.00 V and R_th = 50 Ω.",
        "With R_L = 100 Ω, expected I_L = 6 / (50 + 100) = 40.00 mA.",
        "Verify the ammeter matches your hand calculation exactly."
      ],
      expectedNote: "V_th = 6.00 V, R_th = 50 Ω, R_L = 100 Ω → I_L = 40.00 mA, V_L = 4.00 V.",
      schematic: {
        components: [
          C("V1", "vdc", 130, 225, 12, 90),
          C("R1", "resistor", 260, 125, 100, 0),
          C("R2", "resistor", 360, 225, 100, 90),
          C("A1", "ammeter", 460, 125, 0, 0),
          C("RL", "resistor", 570, 225, 100, 90),
          C("G1", "gnd", 130, 345, 0, 0)
        ],
        wires: [
          W("V1", 0, "R1", 0),
          W("R1", 1, "R2", 0),
          W("R1", 1, "A1", 0),
          W("A1", 1, "RL", 0),
          W("R2", 1, "V1", 1),
          W("RL", 1, "V1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp07_max_power",
      number: "07",
      title: "Maximum Power Transfer Theorem",
      category: "theorems",
      difficulty: "Intermediate",
      aim: "Confirm load power P_L reaches its maximum when R_L equals source resistance R_s.",
      formula: "P_max = V_s² / (4·R_s)  when  R_L = R_s",
      theory: "For a DC source V_s with internal resistance R_s, power delivered to load R_L peaks at exactly R_L = R_s (at 50% efficiency).",
      steps: [
        "V_s = 12 V, R_s = 100 Ω, start with R_L = 100 Ω → P_L = 360 mW.",
        "Test R_L = 50 Ω (320 mW) and R_L = 200 Ω (320 mW).",
        "Confirm peak power occurs cleanly at R_L = R_s = 100 Ω."
      ],
      expectedNote: "At R_L = R_s = 100 Ω → I = 60.00 mA, V_L = 6.00 V, P_max = 360.0 mW.",
      schematic: {
        components: [
          C("V1", "vdc", 140, 225, 12, 90),
          C("Rs", "resistor", 300, 125, 100, 0),
          C("A1", "ammeter", 460, 125, 0, 0),
          C("RL", "resistor", 560, 225, 100, 90),
          C("G1", "gnd", 140, 345, 0, 0)
        ],
        wires: [
          W("V1", 0, "Rs", 0),
          W("Rs", 1, "A1", 0),
          W("A1", 1, "RL", 0),
          W("RL", 1, "V1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp08_superposition",
      number: "08",
      title: "Superposition Theorem (Dual Sources)",
      category: "theorems",
      difficulty: "Intermediate",
      aim: "Compute the combined voltage/current in a center load driven by two independent DC voltage sources.",
      formula: "I_total = I_(V1 alone) + I_(V2 alone)",
      theory: "In any linear bilateral network, the response due to multiple independent sources equals the algebraic sum of individual responses with all other voltage sources shorted.",
      steps: [
        "Run with V1 = 12 V and V2 = 6 V (both active).",
        "Note center node voltage V_mid = 6.00 V, I_R3 = 60.00 mA.",
        "Set V2 = 0 V, record, then set V1 = 0 V, record, and add them!"
      ],
      expectedNote: "R1=R2=R3=100 Ω, V1=12 V, V2=6 V → V_mid = 6.00 V, I_R3 = 60.00 mA.",
      schematic: {
        components: [
          C("V1", "vdc", 120, 230, 12, 90),
          C("R1", "resistor", 250, 125, 100, 0),
          C("R3", "resistor", 370, 230, 100, 90),
          C("R2", "resistor", 490, 125, 100, 0),
          C("V2", "vdc", 620, 230, 6, 90),
          C("G1", "gnd", 370, 355, 0, 0)
        ],
        wires: [
          W("V1", 0, "R1", 0),
          W("R1", 1, "R3", 0),
          W("R2", 0, "R3", 0),
          W("R2", 1, "V2", 0),
          W("V1", 1, "G1", 0),
          W("R3", 1, "G1", 0),
          W("V2", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp09_led_limiter",
      number: "09",
      title: "LED Current Limiting Circuit",
      category: "electronics",
      difficulty: "Beginner",
      aim: "Calculate and simulate the series resistor required to safely drive a Red LED at ~15 mA.",
      formula: "R = (V_s − V_f) / I_f",
      theory: "LEDs have a nearly constant forward voltage drop (Red ≈ 1.9 V) and very low dynamic resistance. A series resistor limits current to protect the junction.",
      steps: [
        "Run with V = 5 V, R = 220 Ω, Red LED (Vf = 1.9 V).",
        "Observe LED glowing warmly with I_f ≈ 13.4 mA.",
        "Try R = 1000 Ω (dimmer) vs R = 100 Ω (much brighter!)."
      ],
      expectedNote: "At V = 5 V, R = 220 Ω → I_f ≈ 13.4 mA (bright, safe green-zone current).",
      schematic: {
        components: [
          C("V1", "vdc", 150, 225, 5, 90),
          C("S1", "switch", 280, 125, 1, 0, { closed: true }),
          C("R1", "resistor", 420, 125, 220, 0),
          C("A1", "ammeter", 540, 175, 0, 90),
          C("D1", "led_red", 540, 275, 1.9, 90),
          C("G1", "gnd", 150, 350, 0, 0)
        ],
        wires: [
          W("V1", 0, "S1", 0),
          W("S1", 1, "R1", 0),
          W("R1", 1, "A1", 0),
          W("A1", 1, "D1", 0),
          W("D1", 1, "V1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp10_multi_led",
      number: "10",
      title: "Parallel Multi-Color LEDs",
      category: "electronics",
      difficulty: "Beginner",
      aim: "Drive Red, Green, and Blue LEDs safely with individual current-limiting resistors.",
      formula: "I_f,i = (V_s − V_f,i) / R_i",
      theory: "Different LED colors have different semiconductor bandgaps (Red ≈ 1.9 V, Green ≈ 2.1 V, Blue ≈ 3.0 V). Giving each branch its own resistor balances brightness evenly.",
      steps: [
        "Run with V = 9 V and compare currents across Red, Green, and Blue LEDs.",
        "Toggle the main switch S1 to turn all three LEDs ON/OFF.",
        "Lower the supply voltage to 2.5 V and watch the Blue LED turn OFF first!"
      ],
      expectedNote: "At 9 V: Red ≈ 14.5 mA, Green ≈ 14.7 mA, Blue ≈ 15.3 mA.",
      schematic: {
        components: [
          C("V1", "vdc", 120, 230, 9, 90),
          C("S1", "switch", 220, 115, 1, 0, { closed: true }),
          C("R1", "resistor", 340, 175, 470, 90),
          C("D1", "led_red", 340, 285, 1.9, 90),
          C("R2", "resistor", 470, 175, 470, 90),
          C("D2", "led_green", 470, 285, 2.1, 90),
          C("R3", "resistor", 600, 175, 390, 90),
          C("D3", "led_blue", 600, 285, 3.0, 90),
          C("G1", "gnd", 120, 360, 0, 0)
        ],
        wires: [
          W("V1", 0, "S1", 0),
          W("S1", 1, "R1", 0),
          W("S1", 1, "R2", 0),
          W("S1", 1, "R3", 0),
          W("R1", 1, "D1", 0),
          W("R2", 1, "D2", 0),
          W("R3", 1, "D3", 0),
          W("D1", 1, "V1", 1),
          W("D2", 1, "V1", 1),
          W("D3", 1, "V1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp11_diode_bias",
      number: "11",
      title: "PN Junction Diode (Forward vs Reverse)",
      category: "electronics",
      difficulty: "Beginner",
      aim: "Observe conduction above ~0.7 V in forward bias and blocking behavior in reverse bias.",
      formula: "I_f ≈ (V_s − 0.7) / R   (forward)",
      theory: "A silicon PN diode allows easy current flow from Anode to Cathode once V_d exceeds its knee voltage (~0.7 V) and blocks current in the reverse direction.",
      steps: [
        "Run with V = 5 V, R = 430 Ω → check voltmeter across diode (≈ 0.74 V).",
        "Click the diode and press Rotate twice (180°) to reverse-bias it.",
        "Run again and verify current drops to near 0 µA!"
      ],
      expectedNote: "Forward: I ≈ 9.9 mA, V_D ≈ 0.74 V. Reverse: I ≈ 0 µA.",
      schematic: {
        components: [
          C("V1", "vdc", 150, 225, 5, 90),
          C("R1", "resistor", 320, 125, 430, 0),
          C("A1", "ammeter", 460, 125, 0, 0),
          C("D1", "diode", 560, 225, 0.7, 90),
          C("VM1", "voltmeter", 660, 225, 0, 90),
          C("G1", "gnd", 150, 345, 0, 0)
        ],
        wires: [
          W("V1", 0, "R1", 0),
          W("R1", 1, "A1", 0),
          W("A1", 1, "D1", 0),
          W("D1", 1, "V1", 1),
          W("D1", 0, "VM1", 0),
          W("D1", 1, "VM1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp12_zener_regulator",
      number: "12",
      title: "Zener Diode Voltage Regulator",
      category: "electronics",
      difficulty: "Intermediate",
      aim: "Verify constant regulated output voltage V_out ≈ V_z even when input supply V_in varies.",
      formula: "V_out ≈ V_z (when V_in > V_z)",
      theory: "Connected in reverse bias with a series current-limiting resistor, a 5.1 V Zener diode enters controlled breakdown and clamps the load voltage steadily near 5.1 V.",
      steps: [
        "Run with V_in = 12 V, R_s = 330 Ω, Zener = 5.1 V, R_load = 1000 Ω.",
        "Confirm regulated V_out stays right near 5.1–5.2 V.",
        "Increase V_in from 9 V → 18 V and watch V_out remain nearly flat!"
      ],
      expectedNote: "At V_in = 12 V → V_out ≈ 5.18 V, I_load ≈ 5.18 mA.",
      schematic: {
        components: [
          C("V1", "vdc", 130, 230, 12, 90),
          C("Rs", "resistor", 280, 125, 330, 0),
          C("DZ", "zener", 420, 230, 5.1, 270),
          C("RL", "resistor", 540, 230, 1000, 90),
          C("VM1", "voltmeter", 650, 230, 0, 90),
          C("G1", "gnd", 130, 350, 0, 0)
        ],
        wires: [
          W("V1", 0, "Rs", 0),
          W("Rs", 1, "DZ", 1),
          W("Rs", 1, "RL", 0),
          W("DZ", 0, "V1", 1),
          W("RL", 1, "V1", 1),
          W("RL", 0, "VM1", 0),
          W("RL", 1, "VM1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp13_half_wave_rectifier",
      number: "13",
      title: "Half-Wave Rectifier (AC → DC)",
      category: "ac",
      difficulty: "Intermediate",
      aim: "Convert sinusoidal AC input into pulsating unidirectional DC across a load resistor.",
      formula: "V_dc ≈ V_pk / π   |   V_pk = √2·V_rms − V_f",
      theory: "During the positive half-cycle the diode conducts and passes voltage to R_L. During the negative half-cycle the diode blocks, keeping load voltage at zero.",
      steps: [
        "Run the simulation and watch the live oscilloscope plot the pulsating half-waves.",
        "Observe the positive current pulses flowing only in one direction.",
        "Increase AC source amplitude to see higher rectified peaks."
      ],
      expectedNote: "12 Vrms AC (17.0 V peak) → positive half-cycle pulses ≈ 16.2 V peak.",
      schematic: {
        components: [
          C("VAC1", "vac", 140, 230, 12, 90, { freq: 50 }),
          C("D1", "diode", 310, 125, 0.7, 0),
          C("RL", "resistor", 500, 230, 1000, 90),
          C("VM1", "voltmeter", 620, 230, 0, 90),
          C("G1", "gnd", 140, 350, 0, 0)
        ],
        wires: [
          W("VAC1", 0, "D1", 0),
          W("D1", 1, "RL", 0),
          W("RL", 1, "VAC1", 1),
          W("RL", 0, "VM1", 0),
          W("RL", 1, "VM1", 1),
          W("VAC1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp14_rc_transient",
      number: "14",
      title: "RC Charging Transient (τ = R·C)",
      category: "ac",
      difficulty: "Intermediate",
      aim: "Observe exponential capacitor charging V_c(t) = V_s (1 − e^(−t/τ)) and measure the time constant τ.",
      formula: "τ = R × C   |   V_c(τ) ≈ 0.632 × V_s",
      theory: "When energized through resistor R, a capacitor charges exponentially. At t = 1τ it reaches 63.2% of supply voltage; after 5τ it is over 99% charged.",
      steps: [
        "With R = 1000 Ω and C = 1000 µF, τ = 1.0 s.",
        "Click Run and watch the voltmeter climb smoothly toward 10.0 V.",
        "Check the live oscilloscope curve showing classic exponential rise!"
      ],
      expectedNote: "τ = 1.0 s → V_c ≈ 6.32 V at t = 1 s, ~9.93 V at t = 5 s.",
      schematic: {
        components: [
          C("V1", "vdc", 140, 230, 10, 90),
          C("S1", "switch", 270, 125, 1, 0, { closed: true }),
          C("R1", "resistor", 400, 125, 1000, 0),
          C("C1", "ecap", 530, 230, 1000, 90),
          C("VM1", "voltmeter", 640, 230, 0, 90),
          C("G1", "gnd", 140, 350, 0, 0)
        ],
        wires: [
          W("V1", 0, "S1", 0),
          W("S1", 1, "R1", 0),
          W("R1", 1, "C1", 0),
          W("C1", 1, "V1", 1),
          W("C1", 0, "VM1", 0),
          W("C1", 1, "VM1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp15_rl_transient",
      number: "15",
      title: "RL Transient Current Growth (τ = L/R)",
      category: "ac",
      difficulty: "Intermediate",
      aim: "Verify exponential current buildup i(t) = (V/R)(1 − e^(−t/τ)) in an inductive circuit.",
      formula: "τ = L / R   |   i(∞) = V / R",
      theory: "An inductor opposes sudden changes in current. When switched across a DC supply, current rises smoothly from zero toward steady-state V/R with time constant L/R.",
      steps: [
        "Run with V = 10 V, R = 10 Ω, L = 1000 mH (1 H) → τ = 0.1 s.",
        "Observe the ammeter rising toward 1.00 A.",
        "Watch the inductor voltage decay from 10 V down toward 0 V."
      ],
      expectedNote: "Steady-state I ≈ 0.98 A (includes tiny coil resistance), τ ≈ 0.1 s.",
      schematic: {
        components: [
          C("V1", "vdc", 140, 230, 10, 90),
          C("A1", "ammeter", 280, 125, 0, 0),
          C("R1", "resistor", 420, 125, 10, 0),
          C("L1", "inductor", 550, 230, 1000, 90),
          C("G1", "gnd", 140, 350, 0, 0)
        ],
        wires: [
          W("V1", 0, "A1", 0),
          W("A1", 1, "R1", 0),
          W("R1", 1, "L1", 0),
          W("L1", 1, "V1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp16_rlc_resonance",
      number: "16",
      title: "Series RLC AC Resonance",
      category: "ac",
      difficulty: "Advanced",
      aim: "Study inductive reactance X_L, capacitive reactance X_C, impedance Z, and resonance frequency f₀.",
      formula: "f₀ = 1 / (2π√LC)   |   Z = √(R² + (XL − XC)²)",
      theory: "At resonance f = f₀, X_L equals X_C and cancels out completely. Total impedance drops to R alone, current peaks, and power factor reaches unity (1.0).",
      steps: [
        "Load the Series RLC circuit (R = 50 Ω, L = 100 mH, C = 10 µF).",
        "Resonant frequency f₀ = 159.2 Hz. Sweep the AC source frequency near 159 Hz!",
        "Check the AC RLC Analyzer card inside the Circuit Lab dock."
      ],
      expectedNote: "At f₀ ≈ 159.2 Hz: X_L = X_C = 100 Ω, Z = 50 Ω, PF = 1.00, I = 240 mA.",
      schematic: {
        components: [
          C("VAC1", "vac", 130, 230, 12, 90, { freq: 159 }),
          C("R1", "resistor", 270, 125, 50, 0),
          C("L1", "inductor", 420, 125, 100, 0),
          C("C1", "capacitor", 550, 230, 10, 90),
          C("G1", "gnd", 130, 350, 0, 0)
        ],
        wires: [
          W("VAC1", 0, "R1", 0),
          W("R1", 1, "L1", 0),
          W("L1", 1, "C1", 0),
          W("C1", 1, "VAC1", 1),
          W("VAC1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp17_ldr_sensor",
      number: "17",
      title: "LDR Automatic Night-Light Divider",
      category: "sensors",
      difficulty: "Beginner",
      aim: "Use a photoresistor (LDR) in a voltage divider to sense ambient light intensity (lux).",
      formula: "V_out = V_in · R_LDR / (R_fixed + R_LDR)",
      theory: "An LDR has high resistance in darkness and low resistance in bright light. Paired with a fixed resistor, it outputs a rising voltage as the room gets darker.",
      steps: [
        "Run with Lux = 500 (indoor light) and read V_out.",
        "Select the LDR and slide Lux down to 50 (dark night) — watch V_out jump high!",
        "Slide Lux up to 2000 (sunlight) — watch V_out drop low!"
      ],
      expectedNote: "Dark (50 lux): high V_out (> 4.5 V). Bright (2000 lux): low V_out (< 1 V).",
      schematic: {
        components: [
          C("V1", "vdc", 150, 230, 5, 90),
          C("R1", "resistor", 360, 145, 1000, 90),
          C("LDR1", "ldr", 360, 280, 500, 90),
          C("VM1", "voltmeter", 540, 280, 0, 90),
          C("G1", "gnd", 150, 355, 0, 0)
        ],
        wires: [
          W("V1", 0, "R1", 0),
          W("R1", 1, "LDR1", 0),
          W("LDR1", 1, "V1", 1),
          W("LDR1", 0, "VM1", 0),
          W("LDR1", 1, "VM1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp18_thermistor",
      number: "18",
      title: "NTC Thermistor Temperature Sensor",
      category: "sensors",
      difficulty: "Intermediate",
      aim: "Convert temperature changes (0–100 °C) into a measurable voltage using an NTC thermistor divider.",
      formula: "R(T) = R₀ · exp(B · (1/T − 1/T₀))",
      theory: "Negative Temperature Coefficient (NTC) thermistors drop rapidly in resistance as temperature rises (10 kΩ at 25 °C down to ~680 Ω at 100 °C).",
      steps: [
        "Run at 25 °C → R_NTC = 10 kΩ, V_out = 2.50 V (midpoint).",
        "Click the Thermistor and slide temperature up to 80 °C.",
        "Observe resistance falling and output voltage dropping sharply."
      ],
      expectedNote: "At 25 °C (10 kΩ): V_out = 2.50 V. At 80 °C (~1.26 kΩ): V_out ≈ 0.56 V.",
      schematic: {
        components: [
          C("V1", "vdc", 150, 230, 5, 90),
          C("R1", "resistor", 360, 145, 10000, 90),
          C("TH1", "thermistor", 360, 280, 25, 90),
          C("VM1", "voltmeter", 540, 280, 0, 90),
          C("G1", "gnd", 150, 355, 0, 0)
        ],
        wires: [
          W("V1", 0, "R1", 0),
          W("R1", 1, "TH1", 0),
          W("TH1", 1, "V1", 1),
          W("TH1", 0, "VM1", 0),
          W("TH1", 1, "VM1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp19_fuse_protection",
      number: "19",
      title: "Fuse Overcurrent Protection",
      category: "sensors",
      difficulty: "Beginner",
      aim: "Demonstrate how a glass fuse interrupts a circuit safely when current exceeds its rating.",
      formula: "Trips when |I| > I_rated",
      theory: "A fuse contains a thin metallic filament designed to melt and open-circuit the path quickly before excessive fault current damages wires, loads, or causes fire.",
      steps: [
        "Run with V = 12 V, Fuse = 0.5 A, Load = 100 Ω → safe (120 mA).",
        "Drop the load resistance to 10 Ω (fault!) and watch the fuse BLOW open!",
        "Select the blown fuse and click Replace Fuse after fixing the load."
      ],
      expectedNote: "Safe at 100 Ω (0.12 A < 0.5 A). Trips open at 10 Ω (1.20 A > 0.5 A).",
      schematic: {
        components: [
          C("V1", "vdc", 140, 225, 12, 90),
          C("F1", "fuse", 280, 125, 0.5, 0),
          C("A1", "ammeter", 420, 125, 0, 0),
          C("L1", "lamp", 550, 225, 100, 90),
          C("G1", "gnd", 140, 345, 0, 0)
        ],
        wires: [
          W("V1", 0, "F1", 0),
          W("F1", 1, "A1", 0),
          W("A1", 1, "L1", 0),
          W("L1", 1, "V1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp20_logic_gates",
      number: "20",
      title: "Digital Logic Gates (AND, OR, XOR)",
      category: "digital",
      difficulty: "Beginner",
      aim: "Verify the truth tables of fundamental 2-input logic gates interactively.",
      formula: "AND: A·B  |  OR: A+B  |  XOR: A⊕B",
      theory: "Combinational digital systems combine binary states (0 = LOW, 1 = HIGH) using Boolean gates. Toggle inputs A and B to verify every row of each truth table.",
      steps: [
        "Click Logic Input A and B directly on the board to toggle between 0 and 1.",
        "Test all 4 combinations: 00, 01, 10, 11.",
        "Verify Q_AND = 1 only for 11, Q_OR = 1 for 01/10/11, Q_XOR = 1 for 01/10."
      ],
      expectedNote: "For A=1, B=0: AND→0, OR→1, XOR→1.",
      schematic: {
        components: [
          C("IN_A", "logic_in", 120, 150, 1, 0, { closed: true }, "A"),
          C("IN_B", "logic_in", 120, 270, 0, 0, { closed: false }, "B"),
          C("G_AND", "and", 380, 120, 0, 0),
          C("G_OR", "or", 380, 220, 0, 0),
          C("G_XOR", "xor", 380, 320, 0, 0),
          C("Q_AND", "logic_out", 580, 120, 0, 0, undefined, "AND"),
          C("Q_OR", "logic_out", 580, 220, 0, 0, undefined, "OR"),
          C("Q_XOR", "logic_out", 580, 320, 0, 0, undefined, "XOR")
        ],
        wires: [
          W("IN_A", 0, "G_AND", 0),
          W("IN_B", 0, "G_AND", 1),
          W("G_AND", 2, "Q_AND", 0),
          W("IN_A", 0, "G_OR", 0),
          W("IN_B", 0, "G_OR", 1),
          W("G_OR", 2, "Q_OR", 0),
          W("IN_A", 0, "G_XOR", 0),
          W("IN_B", 0, "G_XOR", 1),
          W("G_XOR", 2, "Q_XOR", 0)
        ]
      }
    },
    {
      id: "exp21_motor_lamp",
      number: "21",
      title: "Switch, Lamp & DC Motor Control",
      category: "digital",
      difficulty: "Beginner",
      aim: "Control a parallel filament lamp indicator and DC motor load via a master toggle switch.",
      formula: "P_total = P_lamp + P_motor",
      theory: "Connecting a pilot lamp in parallel with a DC motor lets both receive full supply voltage independently while sharing a common control switch.",
      steps: [
        "Run simulation and click Switch S1 to energize both loads.",
        "Watch the lamp glow warm and the DC motor spin proportional to current!",
        "Try varying supply voltage from 3 V to 18 V."
      ],
      expectedNote: "At 12 V: I_lamp = 120 mA, I_motor = 300 mA, I_total = 420 mA.",
      schematic: {
        components: [
          C("V1", "vdc", 130, 230, 12, 90),
          C("S1", "switch", 260, 125, 1, 0, { closed: true }),
          C("A1", "ammeter", 390, 125, 0, 0),
          C("L1", "lamp", 500, 230, 100, 90),
          C("M1", "motor", 620, 230, 40, 90),
          C("G1", "gnd", 130, 350, 0, 0)
        ],
        wires: [
          W("V1", 0, "S1", 0),
          W("S1", 1, "A1", 0),
          W("A1", 1, "L1", 0),
          W("A1", 1, "M1", 0),
          W("L1", 1, "V1", 1),
          W("M1", 1, "V1", 1),
          W("V1", 1, "G1", 0)
        ]
      }
    },
    {
      id: "exp22_bdv_hv",
      number: "22",
      title: "Transformer Oil BDV Testing (HV Lab)",
      category: "hv",
      difficulty: "Advanced",
      aim: "Measure dielectric breakdown voltage of insulating oils with interlocks, AC oscilloscope, and Weibull analytics.",
      formula: "E_avg = V_bdv / d   |   F(V) = 1 − e^(−(V/η)^β)",
      theory: "Dedicated High-Voltage laboratory module simulating IEC 60156 / ASTM D877 / D1816 style procedures across mineral, synthetic ester, and exploratory plant oils.",
      steps: [
        "Click 'Open HV BDV Lab' to launch the dedicated PRO v3.0 Oil Test Bench.",
        "Fill oil → Close safety lid → LT ON → HT ON → Auto Sequence.",
        "Inspect live AC oscilloscope, E-field lines, and Weibull plot."
      ],
      expectedNote: "Dedicated interactive HV simulator included right inside this suite!",
      linkToBdv: true,
      schematic: null
    }
  ];

  const EXP_MAP = Object.fromEntries(EXPERIMENTS.map((e) => [e.id, e]));

  const exported = { EXP_CATEGORIES, EXPERIMENTS, EXP_MAP };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  if (root) {
    root.EEELab = root.EEELab || {};
    root.EEELab.experiments = exported;
  }
})(typeof window !== "undefined" ? window : globalThis);
