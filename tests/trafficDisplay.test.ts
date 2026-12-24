import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  formatNodeTraffic,
  formatTraffic,
  formatTrafficGB,
  formatTrafficResetTime,
  resolveAggregateTrafficUnit,
  trafficUnitFromLimitBytes,
} from "../src/utils/trafficDisplay.ts";

test("reported calibrated totals use the same provider GB in every layout", () => {
  assert.equal(formatTrafficGB(70_450_000_000), "70.45 GB");
  assert.equal(formatTrafficGB(60_560_000_000), "60.56 GB");
  assert.equal(formatTrafficGB(131_020_000_000), "131.02 GB");
  assert.equal(formatTrafficGB(131_020_000_000, true), "131.02GB");
  assert.equal(formatTrafficGB(131_020_000_000, false, 1), "131.02 GB");
  assert.equal(formatTrafficGB(590_558_003_200), "590.56 GB");
});

test("formatTraffic and trafficUnitFromLimitBytes follow GB/TB and GiB/TiB quotas", () => {
  assert.equal(trafficUnitFromLimitBytes(550_000_000_000), "GB");
  assert.equal(trafficUnitFromLimitBytes(1_000_000_000_000), "GB");
  assert.equal(trafficUnitFromLimitBytes(590_558_003_200), "GiB");
  assert.equal(trafficUnitFromLimitBytes(1_099_511_627_776), "GiB");
  assert.equal(formatTraffic(1_099_511_627_776, "GiB"), "1024.00 GiB");
  assert.equal(formatTraffic(1_000_000_000_000, "GB"), "1000.00 GB");
  assert.equal(formatNodeTraffic(590_558_003_200, 590_558_003_200), "550.00 GiB");
  assert.equal(formatNodeTraffic(550_000_000_000, 550_000_000_000), "550.00 GB");
  assert.equal(resolveAggregateTrafficUnit([590_558_003_200, 0]), "GiB");
  assert.equal(resolveAggregateTrafficUnit([590_558_003_200, 550_000_000_000]), "GB");
});

test("formatTrafficResetTime formats remaining days and hours properly", () => {
  assert.equal(formatTrafficResetTime(undefined), "");
  assert.equal(formatTrafficResetTime(null), "");
  assert.equal(formatTrafficResetTime("invalid-date"), "");

  // Past time
  const past = new Date(Date.now() - 3600_000).toISOString();
  assert.equal(formatTrafficResetTime(past), "还剩 0h");

  // Future time: 5 hours ahead
  const in5Hours = new Date(Date.now() + 5 * 3600_000 + 120_000).toISOString();
  assert.equal(formatTrafficResetTime(in5Hours), "还剩 5h");

  // Future time: 3 days and 7 hours ahead
  const in3Days7Hours = new Date(Date.now() + (3 * 24 + 7) * 3600_000 + 120_000).toISOString();
  assert.equal(formatTrafficResetTime(in3Days7Hours), "还剩 3d 7h");
});

test("cards, tables, summaries and details use traffic formatting for totals", () => {
  for (const name of ["Node", "NodeCompactCard", "NodeModernCardDynamic", "NodeTable", "DesktopDetailsCard", "MobileDetailsCard", "DetailsGrid", "StatusBar", "TaskDisplay"]) {
    const source = readFileSync(new URL(`../src/components/${name}.tsx`, import.meta.url), "utf8");
    assert.match(source, /import \{ formatTraffic\b/, name);
    assert.doesNotMatch(source, /formatBytes\([^)]*(totalUp|totalDown|trafficInfo\.(usage|limit)|trafficStats\.usage|traffic_limit|trafficUsage|uploadTotal|downloadTotal)/, name);
  }
});
