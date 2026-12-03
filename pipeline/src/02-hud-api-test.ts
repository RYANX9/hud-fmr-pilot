// Day 1 test: (a) token works, (b) payload shapes, (c) any MTSP/LIHTC fields in il/data,
// (d) does ?updated=2025 change the CT list. Raw responses are saved to pipeline/out/.
import { writeFileSync } from "node:fs";

const BASE = "https://www.huduser.gov/hudapi/public";
const token = process.env.HUD_API_TOKEN;
if (!token) throw new Error("HUD_API_TOKEN not set");

async function get(path: string) {
  const res = await fetch(`${BASE}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
}
const save = (name: string, data: unknown) =>
  writeFileSync(`pipeline/out/${name}.json`, JSON.stringify(data, null, 2));

function keysDeep(o: any, prefix = "", acc: string[] = []): string[] {
  if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) {
    const p = prefix ? `${prefix}.${k}` : k;
    acc.push(p);
    if (v && typeof v === "object" && !Array.isArray(v)) keysDeep(v, p, acc);
  }
  return acc;
}

const report: Record<string, unknown> = {};

const states = await get("fmr/listStates");
save("listStates", states.json ?? states.text);
report.listStates = { status: states.status, sample: JSON.stringify(states.json).slice(0, 200) };
if (states.status !== 200) { console.log(report); throw new Error("token or endpoint problem; see status"); }

const ca = await get("fmr/listCounties/CA");
save("listCounties_CA", ca.json ?? ca.text);
const first = (ca.json?.data ?? ca.json)?.[0];
report.listCounties_CA = { status: ca.status, firstRow: first };
const entityId = first?.fips_code ?? first?.fips ?? first?.entityid;

const ct1 = await get("fmr/listCounties/CT");
const ct2 = await get("fmr/listCounties/CT?updated=2025");
save("listCounties_CT", ct1.json ?? ct1.text);
save("listCounties_CT_updated2025", ct2.json ?? ct2.text);
report.ct = {
  default: JSON.stringify(ct1.json).slice(0, 300),
  updated2025: JSON.stringify(ct2.json).slice(0, 300),
  identical: JSON.stringify(ct1.json) === JSON.stringify(ct2.json),
};

if (entityId) {
  for (const year of [2026, 2027]) {
    const fmr = await get(`fmr/data/${entityId}?year=${year}`);
    save(`fmr_data_${year}`, fmr.json ?? fmr.text);
    report[`fmr_${year}`] = { status: fmr.status, keys: keysDeep(fmr.json?.data ?? fmr.json).slice(0, 40) };

    const il = await get(`il/data/${entityId}?year=${year}`);
    save(`il_data_${year}`, il.json ?? il.text);
    const keys = keysDeep(il.json?.data ?? il.json);
    report[`il_${year}`] = {
      status: il.status,
      keyCount: keys.length,
      keys: keys.slice(0, 60),
      mtspLikeKeys: keys.filter((k) => /mtsp|lihtc|tax.?credit|60|70/i.test(k)),
    };
  }
} else {
  console.log("could not derive an entity id from listCounties; inspect pipeline/out/listCounties_CA.json");
}
console.log(JSON.stringify(report, null, 2));
console.log("\nDECISION RULE: no mtspLikeKeys in il_* means income_limit stays Section 8 only.");
