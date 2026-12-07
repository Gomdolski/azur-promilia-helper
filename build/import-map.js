// Builds the map tab's data (maps/data.json, loaded only when the map tab opens) from the
// datamined tables: object positions, kibo spawn points, bosses, merchants, region outlines and
// the per-region exploration goals (탐색 목표) from the CN `explore` table.
// Usage: node build/import-map.js [--offline] [--tiles]
//   --offline  reuse build/src/raw/
//   --tiles    also download the minimap textures and cut maps/<plane>/<z>/<x>_<y>.webp
//              (runs build/make-tiles.py, needs python3 + Pillow). Only needed when the game map changes.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const HERE = __dirname;
const ROOT = path.join(HERE, "..");
const RAW = path.join(HERE, "src", "raw");
const REPO = "https://raw.githubusercontent.com/X-Zero-L/AzurPromiliaData/main/";
const OFFLINE = process.argv.includes("--offline");
const TILES = process.argv.includes("--tiles");
const APC = ["world_planes", "world_objects", "world_regions", "world_bosses", "world_markers", "map_textures", "kibo_sources"];
const CN = ["explore", "explore_map_reward"];
const PLANES = ["100000", "101000", "200000"];

async function load(rel, file) {
  file = path.join(RAW, file);
  if (!OFFLINE) {
    const r = await fetch(REPO + rel);
    if (!r.ok) throw new Error(`${rel}: HTTP ${r.status}`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  return file;
}
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const r1 = (n) => Math.round(n * 10) / 10;

(async () => {
  const T = {};
  for (const n of APC) T[n] = readJson(await load(`apc/${n}.json`, `${n}.json`));
  for (const n of CN) T["cn_" + n] = readJson(await load(`CN/tables/${n}.json`, `cn_${n}.json`));
  const ko = readJson(path.join(HERE, "names_ko.json"));
  const game = readJson(path.join(HERE, "src", "game.json"));
  const kiboZh = new Map(game.kibo.filter((k) => !k.suf).map((k) => [k.zh, k.id]));

  // ---- tiles (optional) ----
  if (TILES) {
    const want = T.map_textures.filter((t) => (t.kind === "tile" && ["100000", "101000"].includes(String(t.plane))) || (t.kind === "map" && String(t.plane) === "200000"));
    const dir = path.join(RAW, "tiles");
    fs.rmSync(dir, { recursive: true, force: true });
    for (const t of want) await load(`apc/${t.file}`, `tiles/${t.plane}_${t.row ?? "m"}_${t.col ?? "m"}.webp`);
    for (const p of PLANES) fs.rmSync(path.join(ROOT, "maps", p), { recursive: true, force: true });
    execFileSync("python3", [path.join(HERE, "make-tiles.py"), dir, path.join(ROOT, "maps")], { stdio: "inherit" });
  }

  // ---- coordinates: world metres (x, z) -> map units 0..512 (Leaflet CRS.Simple at zoom 0) ----
  const planeInfo = {};
  for (const id of PLANES) {
    const p = T.world_planes.find((x) => x.id === id);
    const [sw] = p.map_size, ppm = p.map_px_per_m, [ox, oz] = p.map_offset, flip = p.rotation === 180 ? -1 : 1;
    const zmax = Math.log2(Math.min(p.texture_size[0], 4096) / 512);
    planeInfo[id] = { zmax, tf: (x, z) => [r1((sw / 2 + flip * (x - ox) * ppm) / sw * 512), r1((sw / 2 - flip * (z - oz) * ppm) / sw * 512)] };
  }
  const inMap = ([u, v]) => u >= 0 && u <= 512 && v >= 0 && v <= 512;

  // ---- objects by category ----
  const CATS = ["star_node", "simple_node", "chest", "wumi", "astraxiom", "kibo_puzzle", "creature_puzzle", "spirit_puzzle", "challenge", "kibo_egg", "collection_building", "portal"];
  const objs = {}, regionCount = {};
  for (const o of Object.values(T.world_objects)) {
    const pid = String(o.plane); if (!planeInfo[pid]) continue;
    const ci = (n) => o.columns.indexOf(n);
    const out = (objs[pid] = {});
    for (const r of o.rows) {
      let cat = r[ci("category")]; if (!CATS.includes(cat)) continue;
      if (cat === "creature_puzzle" || cat === "spirit_puzzle") cat = "kibo_puzzle";
      const uv = planeInfo[pid].tf(r[ci("x")], r[ci("z")]); if (!inMap(uv)) continue;
      const reg = r[ci("region")] || 0;
      (out[cat] ||= []).push([r[ci("id")], ...uv, reg]);
      const rc = (regionCount[reg] ||= {}); rc[cat] = (rc[cat] || 0) + 1;
    }
  }

  // ---- kibo spawn points: wild (0) and fight-then-starlink (1); positions are [x, z, height] ----
  const kibo = {};
  for (const s of T.kibo_sources) {
    for (const [kind, list] of [[0, s.wild], [1, s.fights]]) for (const w of list || []) {
      const pid = String(w.plane); if (!planeInfo[pid]) continue;
      const uv = planeInfo[pid].tf(w.position[0], w.position[1]); if (!inMap(uv)) continue;
      const arr = ((kibo[pid] ||= {})[s.id] ||= []);
      if (!arr.some((a) => Math.abs(a[0] - uv[0]) < 0.6 && Math.abs(a[1] - uv[1]) < 0.6 && a[2] === kind)) arr.push([...uv, kind]);
    }
  }

  // ---- bosses (강적 = boss_type 1, 정예 = 2); positions are [x, height, z] ----
  const bosses = T.world_bosses.filter((b) => planeInfo[String(b.plane)] && b.position).map((b) => ({
    id: b.id, plane: String(b.plane), t: b.boss_type, kibo: b.pet ? String(b.pet) : null, ja: b.enemy_name["ja-JP"], zh: b.enemy_name["zh-CN"],
    el: b.element || [], uv: planeInfo[String(b.plane)].tf(b.position[0], b.position[2]), region: b.region || null,
  }));

  // ---- merchants ----
  const shops = T.world_markers.filter((m) => planeInfo[String(m.plane)] && m.position && m.type_name && m.type_name["zh-CN"] === "商人")
    .map((m) => ({ plane: String(m.plane), ja: m.name["ja-JP"] || "", uv: planeInfo[String(m.plane)].tf(m.position[0], m.position[2]) }));

  // ---- regions ----
  const regions = T.world_regions.filter((r) => r.kind === "region" && planeInfo[String(r.plane)]).map((r) => {
    const tf = planeInfo[String(r.plane)].tf;
    return { id: r.id, plane: String(r.plane), ko: ko.regions[r.id] || r.name["ja-JP"], ja: r.name["ja-JP"], zh: r.name["zh-CN"], poly: (r.polygon || []).map(([x, z]) => tf(x, z)), c: tf(r.area_pos[0], r.area_pos[2]) };
  });

  // ---- exploration goals (explore table, CN text) per region ----
  const E = T.cn_explore, tx = E.texts["zh-CN"] || {};
  const goals = {};
  for (const r of E.rows) {
    const g = (goals[r.areaid] ||= { exp: 0, star: 0, simple: 0, photo: 0, elite: 0, build: [], boss: [], kibo: [], special: [] });
    g.exp += r.exploreexp || 0;
    const name = tx[r.exploreName] || "";
    switch (r.exploreType) {
      case 1: g.star++; break;
      case 6: g.simple++; break;
      case 4: g.photo++; break;
      case 8: g.elite++; break;
      case 2: g.build.push(ko.facilities[name] || name); break;
      case 3: g.boss.push(kiboZh.get(name) || name); break;
      case 5: g.kibo.push(String(r.kibo)); break;
      case 9: g.special.push(String(r.kibo)); break;
    }
  }
  for (const [id, g] of Object.entries(goals)) g.count = regionCount[id] || {};

  // ---- exploration level unlocks per map ----
  const M = T.cn_explore_map_reward;
  const levels = {};
  for (const r of M.rows) if (r.systemUnlock && ko.unlocks[r.systemUnlock]) (levels[{ 100: "100000", 101: "101000" }[r.mapId]] ||= []).push([r.exploreLevel, ko.unlocks[r.systemUnlock]]);

  const planes = PLANES.map((id) => ({ id, ko: ko.planes[id], zmax: planeInfo[id].zmax }));
  const out = { at: new Date().toISOString().slice(0, 10), planes, regions, objs, kibo, bosses, shops, goals, levels };
  fs.mkdirSync(path.join(ROOT, "maps"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "maps", "data.json"), JSON.stringify(out));
  const nk = Object.values(kibo).reduce((a, m) => a + Object.values(m).reduce((b, l) => b + l.length, 0), 0);
  console.log(`maps/data.json ${(JSON.stringify(out).length / 1024).toFixed(0)}KB · 지역 ${regions.length}, 키보 위치 ${nk}, 보스 ${bosses.length}, 상인 ${shops.length}`);
})().catch((e) => { console.error(e); process.exit(1); });
