export type TrafficUnit = "GB" | "GiB";

export const GB_BYTES = 1_000_000_000;
export const GIB_BYTES = 1_073_741_824;
const MIB_BYTES = 1_048_576;
const DECIMAL_STEP_BYTES = 10_000_000; // 0.01 GB

export function trafficUnitFromLimitBytes(bytes?: number | null): TrafficUnit {
  if (bytes == null || !Number.isSafeInteger(bytes) || bytes <= 0) return "GB";
  if (bytes % GIB_BYTES === 0) return "GiB";
  if (bytes % GB_BYTES === 0) return "GB";
  if (bytes % MIB_BYTES === 0 && bytes % DECIMAL_STEP_BYTES !== 0) return "GiB";
  if (
    bytes % DECIMAL_STEP_BYTES !== 0 &&
    Math.round(Number((bytes / GIB_BYTES).toFixed(2)) * GIB_BYTES) === bytes
  ) {
    return "GiB";
  }
  return "GB";
}

export function resolveAggregateTrafficUnit(limits: Array<number | null | undefined>): TrafficUnit {
  let binary = 0;
  let decimal = 0;
  for (const limit of limits) {
    if (typeof limit === "number" && limit > 0) {
      if (trafficUnitFromLimitBytes(limit) === "GiB") binary++;
      else decimal++;
    }
  }
  return binary > 0 && decimal === 0 ? "GiB" : "GB";
}

// Billing traffic uses the node's quota base unit: decimal GB (1,000,000,000)
// for GB/TB quotas, or binary GiB (1,073,741,824) for GiB/TiB quotas. Keep RAM,
// disk and instantaneous transfer-rate formatting independent.
export function formatTraffic(
  bytes: number | null | undefined,
  unit: TrafficUnit = "GB",
  compact = false,
  decimals = 2,
): string {
  const safe = typeof bytes === "number" && Number.isFinite(bytes) ? Math.max(0, bytes) : 0;
  const divisor = unit === "GiB" ? GIB_BYTES : GB_BYTES;
  const value = (safe / divisor).toFixed(Math.max(2, decimals));
  return `${value}${compact ? unit : ` ${unit}`}`;
}

export function formatNodeTraffic(
  bytes: number | null | undefined,
  trafficLimit?: number | null,
  compact = false,
  decimals = 2,
): string {
  return formatTraffic(bytes, trafficUnitFromLimitBytes(trafficLimit), compact, decimals);
}

export function formatTrafficGB(bytes: number, compact = false, decimals = 2): string {
  return formatTraffic(bytes, "GB", compact, decimals);
}

/**
 * Format traffic reset countdown in "还剩多少d多少h" format.
 */
export function formatTrafficResetTime(
  nextReset?: string | Date | null,
  t?: (key: string, options?: any) => string
): string {
  if (!nextReset) return "";
  const date = typeof nextReset === "string" ? new Date(nextReset) : nextReset;
  const time = date.getTime();
  if (!Number.isFinite(time)) return "";
  const diffMs = time - Date.now();
  if (diffMs <= 0) {
    return t ? t("nodeCard.trafficResetNow", { defaultValue: "还剩 0h" }) : "还剩 0h";
  }
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) {
    return t
      ? t("nodeCard.trafficResetDays", {
          defaultValue: `还剩 ${days}d ${hours}h`,
          days,
          hours,
        })
      : `还剩 ${days}d ${hours}h`;
  }
  return t
    ? t("nodeCard.trafficResetHours", {
        defaultValue: `还剩 ${hours}h`,
        hours,
      })
    : `还剩 ${hours}h`;
}
