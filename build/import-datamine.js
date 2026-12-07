// Pulls the datamined tables (github.com/X-Zero-L/AzurPromiliaData, folder apc/) and
// writes build/src/game.json: characters, kibo, daily tasks and the 차원의 유적 season dates,
// with Korean names from build/names_ko.json.
// Usage: node build/import-datamine.js [--offline]   (--offline reuses build/src/raw/)
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const RAW = path.join(HERE, "src", "raw");
const BASE = "https://raw.githubusercontent.com/X-Zero-L/AzurPromiliaData/main/apc/";
const FILES = ["heroes", "combat_characters", "kibo_species", "kibo_sources", "activity_quests", "abyss_rotations", "world_planes"];
const OFFLINE = process.argv.includes("--offline");

async function load(name) {
  const file = path.join(RAW, name + ".json");
  if (!OFFLINE) {
    const r = await fetch(BASE + name + ".json");
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    fs.mkdirSync(RAW, { recursive: true });
    fs.writeFileSync(file, await r.text());
  }
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

(async () => {
  const T = {};
  for (const f of FILES) T[f] = await load(f);
  const ko = JSON.parse(fs.readFileSync(path.join(HERE, "names_ko.json"), "utf8"));
  const warn = [];

  // ---- characters ----
  const combat = new Map(T.combat_characters.map((c) => [c.id, c]));
  const chars = [];
  for (const h of T.heroes) {
    if (h.id === "199002") continue; // second 성림자 (other gender), same kit
    const c = combat.get(h.id) || {};
    const name = ko.chars[h.id];
    if (!name) warn.push(`캐릭터 한국어 이름 없음: ${h.id} ${h.name["zh-CN"]}`);
    chars.push({
      id: h.id, ko: name || h.name["ja-JP"], ja: h.name["ja-JP"], zh: h.name["zh-CN"],
      star: h.rarity === 4 ? 5 : 4, el: h.element, el2: c.sub_element ?? null, cls: c.position ?? null,
      kibo: h.kibo || null,
    });
  }

  // ---- kibo ----
  const species = new Map(T.kibo_species.map((s) => [s.id, s]));
  const sources = [...T.kibo_sources].sort((a, b) => (a.codex || 9999) - (b.codex || 9999) || String(a.codex_suffix).localeCompare(String(b.codex_suffix)));
  const keep = new Set(ko.kibo_order_include_variants);
  const ordered = sources.filter((s) => !s.codex_suffix || keep.has(s.id));
  const koKibo = new Map();
  ordered.forEach((s, i) => { if (ko.kibo_order[i]) koKibo.set(s.id, ko.kibo_order[i]); });
  if (ordered.length < ko.kibo_order.length) warn.push(`키보 순서 맞춤: 이름 ${ko.kibo_order.length}개 > 도감 ${ordered.length}개`);
  // Spot checks: these pairs come from the wiki page with the Chinese name next to the Korean one.
  const anchors = { "小芽狐": "새싹 여우", "炎晶甲": "블레이즈칠라", "碎冰兔": "번시클", "宝蓝雏龙": "엘뇽", "碧羽灵龙": "엘리뇽", "星云伊欧": "네뷸라 이온", "洛伊莱": "로일레" };
  for (const s of ordered) {
    const want = anchors[s.name["zh-CN"]];
    if (want && koKibo.get(s.id) !== want) warn.push(`키보 이름 어긋남: ${s.name["zh-CN"]} → ${koKibo.get(s.id)} (기대 ${want})`);
  }
  const rates = (str) => { const m = Object.fromEntries(String(str || "").split("|").map((p) => p.split("#").map(Number))); return [1, 2, 3, 4, 5].map((i) => m[i] || 0); };
  const kibo = [];
  for (const src of sources) {
    const sp = species.get(src.id) || {};
    const scenes = new Set();
    for (const w of src.wild || []) scenes.add(String(w.scene));
    for (const f of src.fights || []) scenes.add(String(f.scene));
    for (const k of Object.keys(sp.wild || {})) scenes.add(k);
    const works = ((sp.labour && sp.labour.types) || []).map((t) => [t.type, t.score ? t.score[1] : null]);
    kibo.push({
      id: src.id, no: src.codex, suf: src.codex_suffix || "",
      ko: koKibo.get(src.id) || null, ja: src.name["ja-JP"], zh: src.name["zh-CN"],
      el: sp.element || [], stage: sp.stage || 0, star: src.rarity || 0,
      from: sp.evo_from ? String(sp.evo_from) : null, next: sp.evo_next ? String(sp.evo_next) : null, evoLv: sp.evo_level_need || null,
      group: sp.pet_group || null, works, size: sp.labour && sp.labour.size_name ? sp.labour.size_name["ja-JP"] : null,
      scenes: [...scenes].filter((x) => ko.scenes[x]).map(Number),
      egg: (src.eggs || []).length > 0, boss: (src.bosses || []).length > 0, catchable: !!src.catchable,
      special: !!src.codex_suffix,
      // 특수 개체 확률 (100만 분율): [이색, 반짝, 이색반짝, 별빛, 별빛반짝]. d = 05:00 일일 갱신으로 나올 때, o = 그 밖의 재등장.
      rate: src.refresh && src.refresh.daily ? { d: rates(src.refresh.daily), o: rates(src.refresh.once) } : null,
      areas: [...new Set([...(src.wild || []), ...(src.fights || [])].map((w) => w.region).filter(Boolean))],
    });
  }
  const missingKo = kibo.filter((k) => !k.ko).length;

  // ---- daily / weekly activity tasks (names translated in page) ----
  const activity = T.activity_quests.map((a) => ({ id: a.id, tab: a.tab, pts: a.points, target: a.target, ja: a.name["ja-JP"], zh: a.name["zh-CN"] }));

  // ---- 차원의 유적 (변화의 고리) seasons: table times are UTC+8, shown as KST (+1h) ----
  const kst = (s) => { const d = new Date(s.replace(" ", "T") + "+08:00"); return d.toISOString(); };
  const abyss = T.abyss_rotations.map((r) => ({ id: r.id, start: kst(r.start), end: kst(r.end), stages: r.stages.length }));

  const out = { source: "github.com/X-Zero-L/AzurPromiliaData (apc)", at: new Date().toISOString().slice(0, 10), chars, kibo, activity, abyss };
  fs.writeFileSync(path.join(HERE, "src", "game.json"), JSON.stringify(out));
  console.log(`캐릭터 ${chars.length}, 키보 ${kibo.length} (한국어 이름 없음 ${missingKo}), 일일·주간 과제 ${activity.length}, 유적 시즌 ${abyss.length}`);
  for (const w of warn) console.log("주의: " + w);
  if (warn.some((w) => w.includes("어긋남"))) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
