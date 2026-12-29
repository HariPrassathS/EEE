# EEE Virtual Laboratory Suite (v4.0)

A complete, responsive, zero-build **Electrical & Electronics Engineering (EEE)** virtual laboratory featuring:

1. **⚡ Circuit Lab Studio** — Drag-and-drop SVG circuit builder powered by a real **Modified Nodal Analysis (MNA)** solver with live animated current flow, glowing LEDs/lamps, spinning DC motors, blowing fuses, interactive switches, oscilloscope, and Series RLC AC analyzer.
2. **🧪 22 Guided EEE Experiments** — Starting from **Ohm's Law** through KVL/KCL, Voltage Divider, Wheatstone Bridge, Thevenin, Max Power Transfer, Superposition, LEDs, PN Diode, Zener Regulator, Half-Wave Rectifier, RC/RL Transients, Series RLC Resonance, LDR & NTC Thermistor Sensors, Fuse Protection, Digital Logic Gates, Motor/Lamp Control, and **HV Transformer Oil BDV Testing**.
3. **📦 48-Component Encyclopedia** — Complete searchable & filterable library covering Sources, Passives (R, Pot, LDR, Thermistor, C, El. Cap, L, Transformer), Semiconductors (PN/Schottky/Zener Diodes, Red/Green/Blue/Yellow LEDs, NPN/PNP BJT, MOSFET, Bridge), ICs (Op-Amp, 555, 7805, Relay), Switches & Loads, Digital Logic Gates, and Meters/Probes — with crisp IEEE/IEC symbols, formulas, pinouts, ratings, and safety notes.
4. **🔬 HV Transformer Oil BDV Lab (PRO v3.0)** — 60 FPS high-voltage bench with safety interlocks, live AC phosphor oscilloscope (`50/60 Hz`), electrostatic field lines, magnetic stirrer, automated sequencer, Weibull probability plot, 4-oil benchmark comparison, CSV/JSON/Print reports, and 8-question quiz.

> **Educational disclaimer:** All simulated outputs are illustrative learning values only — not real instrument readings, certification tests, or operating manuals for live high-voltage hardware.

---

## Run Tests & Local Server

Requires Node.js ≥ 18 (zero external `npm install` packages needed!):

```bash
# Run automated MNA physics & experiment tests (22 tests)
npm test

# Verify HTML IDs, label links, asset paths, netlify.toml & JS syntax
npm run check

# Start local preview server at http://localhost:8000
npm run dev
```

*(On Windows PowerShell if `npm.ps1` is restricted, run `npm.cmd test`, `npm.cmd run check`, `npm.cmd run dev` — or `node --test tests/solver.test.js`.)*

---

## Project Structure

```text
EEE/
├── index.html               # Responsive 4-section Suite SPA shell
├── package.json             # test, check & dev scripts (zero dependencies)
├── vercel.json              # Vercel security & cache headers
├── .gitignore
├── README.md
├── assets/
│   ├── favicon.svg
│   └── reference-cell.webp
├── css/
│   ├── styles.css           # Base design system, light/dark themes, BDV Lab & print
│   └── circuit.css          # Circuit Lab workbench, catalog & library responsive styles
├── js/
│   ├── components-db.js     # All 48 EEE components, SVG symbols, SI & resistor color bands
│   ├── solver.js            # Real MNA solver (DC, Diode/Zener, RC/RL, AC RLC, Logic)
│   ├── experiments-db.js    # 22 pre-wired, tested EEE experiments
│   ├── circuit-lab.js       # Drag-and-drop canvas, wiring, animation, scope & inspector
│   ├── data.js              # BDV Lab oils, standards, quiz & rubric
│   ├── physics.js           # Weibull fit, stats & BDV target model
│   ├── audio.js             # Web Audio synthesizer
│   ├── charts.js            # BDV ramp, AC oscilloscope, bar, Weibull & comparison charts
│   └── app.js               # BDV Lab PRO v3.0 60 FPS engine
├── tests/
│   ├── solver.test.js       # 22 automated unit & experiment physics tests
│   ├── check-integrity.js   # DOM ID, link, JS syntax & config checker
│   └── dev-server.js        # Zero-dependency Node preview server
└── legacy/
    └── transformer_oil_bdv_virtual_lab.html
```

---

## Push to GitHub

```bash
git init
git add .
git commit -m "EEE Virtual Lab Suite v4.0: Circuit Simulator, 48 Components, 22 Experiments & BDV Lab"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo-name>.git
git push -u origin main
```

---

## Deploy on Vercel

1. Open [vercel.com](https://vercel.com) and sign in with **GitHub**.
2. Click **Add New… → Project** and import **`HariPrassathS/EEE`**.
3. Keep the defaults:
   - **Framework Preset:** `Other`
   - **Build Command:** *(leave blank)*
   - **Output Directory:** *(leave blank / `./`)*
4. Click **Deploy** — Vercel auto-applies `vercel.json` and redeploys on every push to `main`.
