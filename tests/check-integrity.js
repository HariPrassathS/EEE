/* =====================================================================
   Project Integrity Checker (DOM IDs, labels, asset links, Netlify cfg)
   Run with: npm run check   OR   node tests/check-integrity.js
   ===================================================================== */
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const errors = [];

// 1. Collect all HTML IDs
const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));

// 2. Verify all <label for="..."> match a real ID
for (const m of html.matchAll(/<label[^>]*\bfor="([^"]+)"/g)) {
  const id = m[1];
  if (!htmlIds.has(id) && !id.startsWith("cl")) {
    errors.push(`Broken <label for="${id}"> in index.html`);
  }
}

// 3. Verify all local href/src paths exist
for (const m of html.matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) {
  const rel = m[1].slice(2);
  if (!fs.existsSync(path.join(root, rel))) {
    errors.push(`Missing local reference: ${m[1]}`);
  }
}

// 4. Verify vercel.json exists and is valid JSON
const vercelPath = path.join(root, "vercel.json");
if (!fs.existsSync(vercelPath)) {
  errors.push("Missing vercel.json deployment config");
} else {
  try { JSON.parse(fs.readFileSync(vercelPath, "utf8")); }
  catch (err) { errors.push(`Invalid vercel.json: ${err.message}`); }
}

// 5. Verify all JS files parse cleanly with Node syntax checker
const jsDir = path.join(root, "js");
for (const file of fs.readdirSync(jsDir).filter((f) => f.endsWith(".js"))) {
  const src = fs.readFileSync(path.join(jsDir, file), "utf8");
  try {
    new Function(src);
  } catch (err) {
    errors.push(`JS syntax error in js/${file}: ${err.message}`);
  }
}

// 6. Verify static $("id") lookups in circuit-lab.js and app.js exist in index.html
const dynamicIds = new Set([
  "clDelWireBtn", "clToggleStateBtn", "clReplaceFuseBtn", "clValInput", "clValRange",
  "clFreqInput", "clWiperInput", "clWiperTxt", "clRotBtn", "clDelBtn"
]);
for (const file of ["app.js", "circuit-lab.js"]) {
  const src = fs.readFileSync(path.join(jsDir, file), "utf8");
  for (const m of src.matchAll(/\$\("([^"]+)"\)/g)) {
    const id = m[1];
    if (!htmlIds.has(id) && !dynamicIds.has(id)) {
      errors.push(`Missing DOM ID "${id}" referenced in js/${file}`);
    }
  }
}

if (errors.length) {
  console.error("INTEGRITY CHECK FAILED:\n" + errors.map((e) => "  - " + e).join("\n"));
  process.exit(1);
}

console.log(`INTEGRITY CHECK PASSED: ${htmlIds.size} HTML IDs, all local assets & JS files verified.`);
