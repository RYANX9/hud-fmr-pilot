// Day 1 FMRHIST inspection. Assumes NO column names: prints headers, row counts, candidate columns,
// per-year counts, percentile values by year, and a harmonization check.
import { readFileSync, writeFileSync } from "node:fs";
import { parse } from "csv-parse/sync";

const path = process.env.FMRHIST_PATH ?? "./raw/fmrhist.csv";
const rows: Record<string, string>[] = parse(readFileSync(path), { columns: true, skip_empty_lines: true, bom: true });
const headers = Object.keys(rows[0] ?? {});
console.log(`rows: ${rows.length}\nheaders (${headers.length}):`, headers);

const pick = (re: RegExp) => headers.filter((h) => re.test(h));
const cand = {
  year: pick(/year|fy/i),
  percentile: pick(/percent|pctl|p40|p50/i),
  code: pick(/code|fips|cbsa|metro|area/i),
  name: pick(/name/i),
  bedroom: pick(/fmr|br|bedroom/i),
};
console.log("candidate columns (confirm by eye, then set explicit names):", cand);

const yearCol = cand.year[0];
const perYear: Record<string, number> = {};
if (yearCol) for (const r of rows) perYear[r[yearCol]] = (perYear[r[yearCol]] ?? 0) + 1;
console.log("rows per year:", perYear);

const pctCol = cand.percentile[0];
const pctByYear: Record<string, Record<string, number>> = {};
if (yearCol && pctCol) for (const r of rows) {
  const y = r[yearCol]; (pctByYear[y] ??= {}); pctByYear[y][r[pctCol]] = (pctByYear[y][r[pctCol]] ?? 0) + 1;
}
console.log("percentile values by year:", pctByYear);

// If the file is truly mapped to current definitions, old-year area codes should
// almost all exist in the latest year.
const codeCol = cand.code[0];
let harmonization: unknown = "skipped (need year + code columns)";
if (yearCol && codeCol) {
  const years = Object.keys(perYear).sort();
  const latest = years[years.length - 1];
  const latestCodes = new Set(rows.filter((r) => r[yearCol] === latest).map((r) => r[codeCol]));
  harmonization = Object.fromEntries(
    years.map((y) => {
      const codes = new Set(rows.filter((r) => r[yearCol] === y).map((r) => r[codeCol]));
      return [y, { codes: codes.size, notInLatest: [...codes].filter((c) => !latestCodes.has(c)).length }];
    })
  );
}
console.log("harmonization (codes in year Y absent from latest year):", harmonization);

writeFileSync("pipeline/out/fmrhist_report.json",
  JSON.stringify({ headers, cand, perYear, pctByYear, harmonization, sample: rows.slice(0, 5) }, null, 2));
console.log("\nDECISION RULE: large notInLatest counts in old years => NOT harmonized; keep area_lineage and shorten the history window.");
