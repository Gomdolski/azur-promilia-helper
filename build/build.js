// Merges build/src/game.json (datamined, see import-datamine.js) with the hand-written
// guides (*.json in build/) and inlines everything into build/page.html.
// Usage: node build/build.js [--note "이번에 바뀐 점"]
// Writes index.html (the site) and version.json (read by the page's update notice).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const HERE = __dirname;
const ROOT = path.join(HERE, "..");
const noteAt = process.argv.indexOf("--note");
const NOTE = noteAt > 0 ? process.argv[noteAt + 1] || "" : "";
const read = (f) => JSON.parse(fs.readFileSync(path.join(HERE, f), "utf8"));

const game = read("src/game.json");
const names = read("names_ko.json");
const data = {
  game,
  names: { elements: names.elements, classes: names.classes, stages: names.stages, works: names.works, scenes: names.scenes, regions: names.regions, planes: names.planes },
  tier: read("tier.json"),
  parties: read("parties.json"),
  charKibo: read("char_kibo.json"),
  events: read("events.json"),
  checklist: read("checklist.json"),
  guide: read("guide.json"),
  coupons: read("coupons.json"),
  weekly: read("weekly.json"),
};

// ---- checks: every id / name the guides point at must exist ----
const errs = [];
const charIds = new Set(game.chars.map((c) => c.id));
const kiboNames = new Set(game.kibo.map((k) => k.ko).filter(Boolean));
for (const r of data.tier.ranks) for (const c of r.chars) if (!charIds.has(c.id)) errs.push(`tier: ${c.id}`);
for (const t of data.parties.teams) for (const id of [...t.members, ...(t.swap || []).map((s) => s.id)]) if (!charIds.has(id)) errs.push(`parties ${t.name}: ${id}`);
for (const [id, v] of Object.entries(data.charKibo.chars)) {
  if (!charIds.has(id)) errs.push(`char_kibo: ${id}`);
  for (const [n] of v.picks) if (!kiboNames.has(n)) errs.push(`char_kibo ${id}: 키보 '${n}'`);
}
for (const b of data.events.banners) for (const id of [...(b.pick5 || []), ...(b.pick4 || [])]) if (!charIds.has(id)) errs.push(`events ${b.name}: ${id}`);
if (errs.length) { console.error("연결 안 되는 항목:\n  " + errs.join("\n  ")); process.exit(1); }

const json = JSON.stringify(data).replace(/</g, "\\u003c");
const pageSrc = fs.readFileSync(path.join(HERE, "page.html"), "utf8");
const hash = crypto.createHash("sha1").update(pageSrc).update(json).digest("hex").slice(0, 8);
const now = new Date();
const stamp = new Date(now.getTime() + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
const version = { v: `${stamp.slice(0, 10).replace(/-/g, "")}-${hash}`, at: stamp + " KST", note: NOTE };

let page = pageSrc;
if (!page.includes("/*__DATA__*/null")) throw new Error("page.html에 /*__DATA__*/null 자리가 없어요");
page = page.replace("/*__DATA__*/null", () => json).replace("/*__VERSION__*/null", () => JSON.stringify(version));
fs.writeFileSync(path.join(ROOT, "index.html"), page);
fs.writeFileSync(path.join(ROOT, "version.json"), JSON.stringify(version) + "\n");
console.log(`index.html ${(page.length / 1024).toFixed(0)}KB, 버전 ${version.v}`);
