import { formatTraffic, formatTrafficResetTime, trafficUnitFromLimitBytes } from "@/utils/trafficDisplay";
import React, { useMemo } from "react";
import { Card, Flex, Text } from "@radix-ui/themes";
import { useTranslation } from "react-i18next";
import { Activity, HardDrive, Cpu, MemoryStick, Network, Clock, TrendingUp, TrendingDown, Zap, Layers } from "lucide-react";
import type { NodeBasicInfo } from "@/contexts/NodeListContext";
import type { Record } from "@/types/LiveData";
import { formatUptime } from "./Node";
import { formatBytes, getTrafficStats } from "@/utils";
import { usePublicInfo } from "@/contexts/PublicInfoContext";
import { usePingSummary } from "@/hooks/use-ping-summary";
import "./NodeModernCard.css";

interface ModernCardDynamicProps {
  basic: NodeBasicInfo;
  live: Record | undefined;
  online: boolean;
  forceShowTrafficText?: boolean;
  children: React.ReactNode; // 静态内容插槽
}

const parseBooleanSetting = (value: unknown, fallback: boolean) => {
  if (value === undefined || value === null) return fallback;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "1", "yes", "on"].includes(normalized)) return true;
    if (["false", "0", "no", "off"].includes(normalized)) return false;
  }
  return fallback;
};

const parsePingStatsHours = (value: unknown) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return 24;
  return Math.min(168, Math.max(1, parsed));
};

const getLatencyColor = (value: number | null) => {
  if (value === null) return "var(--red-9)";
  if (value < 100) return "var(--green-9)";
  if (value < 220) return "var(--amber-9)";
  return "var(--red-9)";
};

const formatLatency = (value: number | null) =>
  value === null ? "-" : `${Math.round(value)} ms`;

const formatLoss = (value: number | null) =>
  value === null ? "-" : `${value.toFixed(1)}%`;

const ModernCardDynamicComponent: React.FC<ModernCardDynamicProps> = ({ 
  basic, 
  live, 
  online, 
  forceShowTrafficText = false,
  children
}) => {
  const { t } = useTranslation();
  const { publicInfo, error: publicInfoError } = usePublicInfo();
  const showModernPingStats = parseBooleanSetting(
    publicInfo?.theme_settings?.showModernPingStats,
    true
  );
  const modernPingStatsHours = parsePingStatsHours(
    publicInfo?.theme_settings?.modernPingStatsHours
  );
  // The configured window only arrives with the public info. Querying before
  // then spends a round trip on a window we are about to replace, so wait for
  // the settings to resolve one way or the other.
  const settingsResolved = publicInfo !== null || publicInfoError !== null;
  const pingSummary = usePingSummary(
    settingsResolved && showModernPingStats && online ? basic.uuid : undefined,
    modernPingStatsHours
  );

  // 默认值
  const defaultLive: Record = {
    cpu: { usage: 0 },
    ram: { used: 0 },
    swap: { used: 0 },
    load: { load1: 0, load5: 0, load15: 0 },
    disk: { used: 0 },
    network: { up: 0, down: 0, totalUp: 0, totalDown: 0 },
    connections: { tcp: 0, udp: 0 },
    uptime: 0,
    process: 0,
    message: "",
    updated_at: ""
  };

  const liveData = live || defaultLive;

  // 直接计算使用率百分比
  const memoryPercent = basic.mem_total ? (liveData.ram.used / basic.mem_total) * 100 : 0;
  const diskPercent = basic.disk_total ? (liveData.disk.used / basic.disk_total) * 100 : 0;

  // 使用缓存的流量计算
  const trafficStats = getTrafficStats(
    liveData.network.totalUp,
    liveData.network.totalDown,
    basic.traffic_limit,
    basic.traffic_limit_type
  );
  const trafficPercentage = trafficStats.percentage;
  const trafficUsage = trafficStats.usage;

  const trafficUnit = trafficUnitFromLimitBytes(basic.traffic_limit);
  // 缓存静态的格式化值
  const staticFormattedBytes = useMemo(() => ({
    ramTotal: formatBytes(basic.mem_total, false, 1), // 桌面端保留1位小数
    ramTotalCompact: formatBytes(basic.mem_total, true),
    diskTotal: formatBytes(basic.disk_total, false, 1), // 桌面端保留1位小数
    diskTotalCompact: formatBytes(basic.disk_total, true),
    trafficLimit: formatTraffic(basic.traffic_limit || 0, trafficUnit), // 与校准页面统一为两位小数
    trafficLimitCompact: formatTraffic(basic.traffic_limit || 0, trafficUnit, true)
  }), [basic.mem_total, basic.disk_total, basic.traffic_limit, trafficUnit]);

  // GPU 计算与自动检测
  const hasGpu = Boolean(
    liveData.gpu && (liveData.gpu.count > 0 || liveData.gpu.average_usage !== undefined)
  );
  const vramUsed = liveData.gpu?.detailed_info?.reduce((acc, g) => acc + (g.memory_used || 0), 0) ?? 0;
  const vramTotal = liveData.gpu?.detailed_info?.reduce((acc, g) => acc + (g.memory_total || 0), 0) ?? 0;
  const vramPercent = vramTotal > 0 ? (vramUsed / vramTotal) * 100 : 0;
  const trafficResetCountdown = formatTrafficResetTime(basic.traffic_next_reset, t);

  // 进度条颜色函数
  const getProgressColor = (value: number) => {
    if (value > 90) return "var(--red-9)";
    if (value > 70) return "var(--amber-9)";
    if (value > 50) return "var(--blue-9)";
    return "var(--green-9)";
  };

  // 进度条颜色
  const progressColors = {
    cpu: getProgressColor(liveData.cpu.usage),
    memory: getProgressColor(memoryPercent),
    disk: getProgressColor(diskPercent),
    traffic: getProgressColor(trafficPercentage)
  };
  const pingStatsItem = pingSummary.items[0];
  const pingSamples = pingStatsItem?.samples ?? [];
  const derivedLoss = pingStatsItem
    ? pingStatsItem.loss ??
      (pingSamples.length
        ? (pingSamples.filter((sample) => sample === null).length /
            pingSamples.length) *
          100
        : null)
    : null;
  const hasPingSamples = pingSamples.length > 0;
  const showPingPanel = showModernPingStats;

  // 动态计算状态颜色
  const getStatusColor = () => {
    if (!online) return "from-gray-500/5 to-gray-600/5";
    if (liveData.cpu.usage > 90 || memoryPercent > 90) {
      return "from-red-500/5 to-orange-500/5";
    }
    if (liveData.cpu.usage > 70 || memoryPercent > 70) {
      return "from-orange-500/5 to-yellow-500/5";
    }
    return "from-green-500/5 to-emerald-500/5";
  };

  const getStatusGlow = () => {
    if (!online) return "";
    if (liveData.cpu.usage > 90 || memoryPercent > 90) {
      return "shadow-lg shadow-red-500/20";
    }
    if (liveData.cpu.usage > 70 || memoryPercent > 70) {
      return "shadow-lg shadow-orange-500/20";
    }
    return "shadow-lg shadow-green-500/20";
  };

  return (
    <Card
      className={`
        modern-card modern-card-hover modern-card-shadow
        relative overflow-visible
        bg-gradient-to-br ${getStatusColor()}
        border border-accent-5 hover:border-accent-8
        cursor-pointer ${getStatusGlow()}
        h-full min-h-fit
        ${!online ? 'modern-card-offline' : ''}
      `}
      style={{
        transform: 'scale(1)',
        transformOrigin: 'center'
      }}
    >
      {/* 状态指示条 */}
      <div 
        className={`absolute top-0 left-0 right-0 h-1 ${
          online ? 'modern-card-status-online' : 'modern-card-status-offline'
        }`}
        style={{
          boxShadow: online ? '0 0 10px rgba(16, 185, 129, 0.5)' : 'none'
        }}
      />

      {/* 主体内容 */}
      <Flex direction="column" gap="3" className="p-3 sm:p-4 relative z-10">
        {/* 静态内容插槽（包含头部信息） */}
        {children}

        {/* 资源使用情况网格 - 移动端 2x2 紧凑布局，桌面端 2x2 */}
        <div className="grid grid-cols-2 gap-2 sm:gap-3 min-w-0 relative">
          {/* CPU 使用率 */}
          <div className="modern-metric-tile bg-accent-2/50 rounded-lg sm:rounded-xl p-2 sm:p-3 border border-accent-4 hover:bg-accent-3/50 min-w-0">
            <Flex justify="between" align="center" mb="2">
              <Flex gap="1" align="center">
                <Cpu size={14} className="text-accent-10" />
                <Text size="1" weight="medium">CPU</Text>
              </Flex>
              <Text size="2" weight="bold" style={{ color: progressColors.cpu }}>
                {liveData.cpu.usage.toFixed(1)}%
              </Text>
            </Flex>
            <div className="w-full bg-accent-4 rounded-full h-2 overflow-hidden">
              <div
                className="usage-fill-modern h-full rounded-full relative"
                style={{
                  '--progress-width': `${liveData.cpu.usage}%`,
                  '--progress-color': progressColors.cpu
                } as React.CSSProperties}
              />
            </div>
            {basic.cpu_cores && (
              <Text size="1" color="gray" className="mt-1 hidden sm:block">
                {basic.cpu_cores} Cores
              </Text>
            )}
          </div>

          {/* 内存使用率 */}
          <div className="modern-metric-tile bg-accent-2/50 rounded-lg sm:rounded-xl p-2 sm:p-3 border border-accent-4 hover:bg-accent-3/50 min-w-0">
            <Flex justify="between" align="center" mb="2">
              <Flex gap="1" align="center">
                <MemoryStick size={14} className="text-accent-10" />
                <Text size="1" weight="medium">RAM</Text>
              </Flex>
              <Text size="2" weight="bold" style={{ color: progressColors.memory }}>
                {memoryPercent.toFixed(1)}%
              </Text>
            </Flex>
            <div className="w-full bg-accent-4 rounded-full h-2 overflow-hidden">
              <div
                className="usage-fill-modern h-full rounded-full relative"
                style={{
                  '--progress-width': `${memoryPercent}%`,
                  '--progress-color': progressColors.memory
                } as React.CSSProperties}
              />
            </div>
            <div className="mt-1 text-[10px] sm:text-sm whitespace-nowrap overflow-hidden">
              <div className="transform origin-left scale-[0.85] sm:scale-100 inline-block">
                <Text size="1" color="gray">
                  <span className="inline sm:hidden">{formatBytes(liveData.ram.used, true)}/{staticFormattedBytes.ramTotalCompact}</span>
                  <span className="hidden sm:inline">{formatBytes(liveData.ram.used, false, 1)} / {staticFormattedBytes.ramTotal}</span>
                </Text>
              </div>
            </div>
          </div>

          {/* 磁盘使用率和总流量 */}
          <div className="modern-metric-tile bg-accent-2/50 rounded-lg sm:rounded-xl p-2.5 sm:p-3 border border-accent-4 hover:bg-accent-3/50 min-w-0 flex flex-col justify-between gap-2 min-h-[9rem] sm:min-h-[10rem]">
            {/* 磁盘使用率 */}
            <div>
              <Flex justify="between" align="center" mb="1">
                <Flex gap="1" align="center">
                  <HardDrive size={12} className="text-accent-10" />
                  <Text size="1" weight="medium" className="text-xs">Disk</Text>
                </Flex>
                <Text size="1" weight="bold" style={{ color: progressColors.disk }}>
                  {diskPercent.toFixed(1)}%
                </Text>
              </Flex>
              <div className="w-full bg-accent-4 rounded-full h-1.5 overflow-hidden">
                <div
                  className="usage-fill-modern h-full rounded-full relative"
                  style={{
                    '--progress-width': `${diskPercent}%`,
                    '--progress-color': progressColors.disk
                  } as React.CSSProperties}
                />
              </div>
              <div className="mt-1 text-[10px] leading-tight sm:text-xs text-gray-11 truncate">
                <span className="inline sm:hidden">{formatBytes(liveData.disk.used, true)}/{staticFormattedBytes.diskTotalCompact}</span>
                <span className="hidden sm:inline">{formatBytes(liveData.disk.used, false, 1)} / {staticFormattedBytes.diskTotal}</span>
              </div>
            </div>
            
            {/* 分隔线 */}
            <div className="w-full h-[1px] bg-accent-4" />
            
            {/* 总流量 */}
            <div>
              <Flex justify="between" align="center" mb="1" gap="1">
                <Flex gap="1" align="center" className="min-w-0">
                  <Activity size={12} className="text-accent-10 shrink-0" />
                  <Text size="1" weight="medium" className="text-xs whitespace-nowrap">Traffic</Text>
                </Flex>
                <Flex align="center" gap="1" className="shrink-0">
                  {trafficResetCountdown && (
                    <span className="hidden sm:inline-block text-[10px] text-accent-10 font-mono px-1 py-0 bg-accent-4/50 rounded whitespace-nowrap shrink-0">
                      {trafficResetCountdown}
                    </span>
                  )}
                  {Number(basic.traffic_limit) > 0 && !forceShowTrafficText && basic.traffic_limit_type && (
                    <Text size="1" weight="bold" className="whitespace-nowrap shrink-0" style={{ 
                      color: progressColors.traffic
                    }}>
                      {trafficPercentage.toFixed(1)}%
                    </Text>
                  )}
                </Flex>
              </Flex>
              {Number(basic.traffic_limit) > 0 && !forceShowTrafficText && basic.traffic_limit_type ? (
                <>
                  <div className="w-full bg-accent-4 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="usage-fill-modern h-full rounded-full relative"
                      style={{
                        '--progress-width': `${Math.min(trafficPercentage, 100)}%`,
                        '--progress-color': progressColors.traffic
                      } as React.CSSProperties}
                    />
                  </div>
                  <div className="mt-1 text-[10px] leading-tight sm:text-xs text-gray-11 truncate">
                    <span className="inline sm:hidden">
                      {formatTraffic(trafficUsage, trafficUnit, true)}/{staticFormattedBytes.trafficLimitCompact}
                    </span>
                    <span className="hidden sm:inline">
                      {formatTraffic(trafficUsage, trafficUnit, false, 1)} / {staticFormattedBytes.trafficLimit}
                    </span>
                  </div>
                  {trafficResetCountdown && (
                    <div className="mt-1 sm:hidden leading-none">
                      <span className="inline-flex items-center text-[10px] leading-none text-accent-10 font-mono px-1.5 py-0.5 bg-accent-4/50 rounded whitespace-nowrap">
                        {trafficResetCountdown}
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="mt-1 text-[10px] leading-tight sm:text-xs text-gray-11 truncate">
                    <span className="inline sm:hidden">↑{formatTraffic(liveData.network.totalUp, trafficUnit, true)} ↓{formatTraffic(liveData.network.totalDown, trafficUnit, true)}</span>
                    <span className="hidden sm:inline">↑ {formatTraffic(liveData.network.totalUp, trafficUnit, false, 1)} ↓ {formatTraffic(liveData.network.totalDown, trafficUnit, false, 1)}</span>
                  </div>
                  {trafficResetCountdown && (
                    <div className="mt-1 sm:hidden leading-none">
                      <span className="inline-flex items-center text-[10px] leading-none text-accent-10 font-mono px-1.5 py-0.5 bg-accent-4/50 rounded whitespace-nowrap">
                        {trafficResetCountdown}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* 网络速度 */}
          <div className="modern-metric-tile bg-accent-2/50 rounded-lg sm:rounded-xl p-2 sm:p-3 border border-accent-4 hover:bg-accent-3/50 min-w-0">
            <Flex gap="1" align="center" mb="2">
              <Network size={14} className="text-accent-10" />
              <Text size="1" weight="medium">Speed</Text>
            </Flex>
            <Flex direction="column" gap="1" className="sm:gap-2">
              <Flex justify="between" align="center" className="modern-speed-row modern-speed-up bg-green-500/10 rounded px-1.5 sm:px-2 py-0.5 sm:py-1 min-w-0">
                <Flex gap="1" align="center">
                  <TrendingUp size={10} className="sm:w-3 sm:h-3" style={{ color: "var(--green-11)" }} />
                  <Text size="1" weight="medium" className="text-xs sm:text-sm hidden sm:inline">Up</Text>
                </Flex>
                <div className="overflow-hidden">
                  <div className="transform origin-right scale-[0.85] sm:scale-100 inline-block">
                    <Text size="1" weight="bold" className="text-xs sm:text-sm whitespace-nowrap" style={{ color: "var(--green-11)" }}>
                      <span className="inline sm:hidden">{formatBytes(liveData.network.up, true)}/s</span>
                      <span className="hidden sm:inline">{formatBytes(liveData.network.up, false, 1)}/s</span>
                    </Text>
                  </div>
                </div>
              </Flex>
              <Flex justify="between" align="center" className="modern-speed-row modern-speed-down bg-blue-500/10 rounded px-1.5 sm:px-2 py-0.5 sm:py-1 min-w-0">
                <Flex gap="1" align="center">
                  <TrendingDown size={10} className="sm:w-3 sm:h-3" style={{ color: "var(--blue-11)" }} />
                  <Text size="1" weight="medium" className="text-xs sm:text-sm hidden sm:inline">Down</Text>
                </Flex>
                <div className="overflow-hidden">
                  <div className="transform origin-right scale-[0.85] sm:scale-100 inline-block">
                    <Text size="1" weight="bold" className="text-xs sm:text-sm whitespace-nowrap" style={{ color: "var(--blue-11)" }}>
                      <span className="inline sm:hidden">{formatBytes(liveData.network.down, true)}/s</span>
                      <span className="hidden sm:inline">{formatBytes(liveData.network.down, false, 1)}/s</span>
                    </Text>
                  </div>
                </div>
              </Flex>
            </Flex>
          </div>

          {/* GPU & VRAM (仅在存在GPU数据时显示) */}
          {hasGpu && (
            <div className="modern-metric-tile bg-accent-2/50 rounded-lg sm:rounded-xl p-2 sm:p-3 border border-accent-4 hover:bg-accent-3/50 min-w-0 col-span-2">
              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                {/* GPU Usage */}
                <div>
                  <Flex justify="between" align="center" mb="2">
                    <Flex gap="1" align="center">
                      <Layers size={14} className="text-accent-10" />
                      <Text size="1" weight="medium">GPU</Text>
                    </Flex>
                    <Text size="2" weight="bold" style={{ color: getProgressColor(liveData.gpu!.average_usage) }}>
                      {liveData.gpu!.average_usage.toFixed(1)}%
                    </Text>
                  </Flex>
                  <div className="w-full bg-accent-4 rounded-full h-2 overflow-hidden">
                    <div
                      className="usage-fill-modern h-full rounded-full relative"
                      style={{
                        '--progress-width': `${liveData.gpu!.average_usage}%`,
                        '--progress-color': getProgressColor(liveData.gpu!.average_usage)
                      } as React.CSSProperties}
                    />
                  </div>
                  <div className="mt-1 text-[10px] sm:text-xs truncate text-gray-500">
                    {liveData.gpu!.detailed_info?.[0]?.name || `${liveData.gpu!.count} GPU`}
                  </div>
                </div>

                {/* GPU VRAM */}
                <div>
                  <Flex justify="between" align="center" mb="2">
                    <Flex gap="1" align="center">
                      <MemoryStick size={14} className="text-accent-10" />
                      <Text size="1" weight="medium">VRAM</Text>
                    </Flex>
                    <Text size="2" weight="bold" style={{ color: getProgressColor(vramPercent) }}>
                      {vramPercent.toFixed(1)}%
                    </Text>
                  </Flex>
                  <div className="w-full bg-accent-4 rounded-full h-2 overflow-hidden">
                    <div
                      className="usage-fill-modern h-full rounded-full relative"
                      style={{
                        '--progress-width': `${vramPercent}%`,
                        '--progress-color': getProgressColor(vramPercent)
                      } as React.CSSProperties}
                    />
                  </div>
                  <div className="mt-1 text-[10px] sm:text-sm whitespace-nowrap overflow-hidden">
                    <div className="transform origin-left scale-[0.85] sm:scale-100 inline-block">
                      <Text size="1" color="gray">
                        {vramTotal > 0 ? (
                          <>
                            <span className="inline sm:hidden">{formatBytes(vramUsed, true)}/{formatBytes(vramTotal, true)}</span>
                            <span className="hidden sm:inline">{formatBytes(vramUsed, false, 1)} / {formatBytes(vramTotal, false, 1)}</span>
                          </>
                        ) : "-"}
                      </Text>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {showPingPanel && (
          <div className={`modern-ping-panel ${online && hasPingSamples ? "" : "is-empty"}`}>
            <Flex justify="between" align="center" className="modern-ping-header">
              <Flex align="center" gap="2">
                <Activity size={13} className="text-accent-10" />
                <Text size="1" weight="medium">
                  {t("modernCard.pingStats", { defaultValue: "Ping Stats" })}
                </Text>
              </Flex>
              <Text size="1" color="gray" className="tabular-nums">
                {modernPingStatsHours}h
              </Text>
            </Flex>

            <div className="modern-ping-grid">
              <div className="modern-ping-metric">
                <Flex justify="between" align="center">
                  <Text size="1" color="gray">
                    {t("modernCard.latency", { defaultValue: "Latency" })}
                  </Text>
                  <Text size="1" weight="bold" className="tabular-nums">
                    {pingSummary.loading && !pingStatsItem
                      ? "-"
                      : formatLatency(pingStatsItem?.current ?? pingStatsItem?.avg ?? null)}
                  </Text>
                </Flex>
                <div className="modern-ping-bars" aria-hidden="true">
                  {(hasPingSamples ? pingSamples : Array(18).fill(null)).map(
                    (sample, index) => (
                      <span
                        key={`latency-${index}`}
                        className={hasPingSamples ? "" : "is-loading"}
                        style={{
                          height: hasPingSamples
                            ? `${Math.min(18, Math.max(8, (sample ?? 260) / 16))}px`
                            : undefined,
                          backgroundColor: hasPingSamples
                            ? getLatencyColor(sample)
                            : undefined,
                        }}
                      />
                    )
                  )}
                </div>
              </div>

              <div className="modern-ping-metric">
                <Flex justify="between" align="center">
                  <Text size="1" color="gray">
                    {t("modernCard.loss", { defaultValue: "Loss" })}
                  </Text>
                  <Text size="1" weight="bold" className="tabular-nums">
                    {pingSummary.loading && !pingStatsItem
                      ? "-"
                      : formatLoss(derivedLoss)}
                  </Text>
                </Flex>
                <div className="modern-ping-bars" aria-hidden="true">
                  {(hasPingSamples ? pingSamples : Array(18).fill(null)).map(
                    (sample, index) => (
                      <span
                        key={`loss-${index}`}
                        className={hasPingSamples ? "" : "is-loading"}
                        style={{
                          height: hasPingSamples
                            ? sample === null
                              ? "18px"
                              : "10px"
                            : undefined,
                          backgroundColor: hasPingSamples
                            ? sample === null
                              ? "var(--red-9)"
                              : "var(--green-9)"
                            : undefined,
                        }}
                      />
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 底部信息 - 移动端显示但缩小 */}
        <Flex justify="between" align="center" className="pt-2 sm:pt-3 border-t border-accent-4">
          <Flex gap="2 sm:gap-3" align="center" className="min-w-0 flex-1">
            <Flex gap="1" align="center" className="min-w-0">
              <Clock size={10} className="text-accent-10 sm:w-3 sm:h-3 flex-shrink-0" />
              <div className="transform origin-left scale-[0.8] sm:scale-100 inline-block">
                <Text size="1" color="gray" className="whitespace-nowrap">
                  {online ? formatUptime(liveData.uptime, t) : t("nodeCard.offline")}
                </Text>
              </div>
            </Flex>
          </Flex>
          {online && (
            <Flex gap="2 sm:gap-3" align="center" className="flex-shrink-0">
              <Flex gap="1" align="center" className="min-w-0 mr-0 sm:mr-3">
                <Zap size={10} className="sm:w-3 sm:h-3 flex-shrink-0" style={{ color: "var(--amber-11)" }} />
                <div className="transform origin-left scale-[0.8] sm:scale-100 inline-block">
                  <Text size="1" color="gray" className="whitespace-nowrap">
                    Load: {liveData.load?.load1?.toFixed(2) || "0.00"}
                  </Text>
                </div>
              </Flex>
              <Flex gap="1" align="center" className="flex-shrink-0">
                <Activity size={10} className="sm:w-3 sm:h-3" style={{ color: "var(--green-11)" }} />
                <div className="transform origin-right scale-[0.8] sm:scale-100 inline-block">
                  <Text size="1" weight="medium" className="whitespace-nowrap" style={{ color: "var(--green-11)" }}>
                    Active
                  </Text>
                </div>
              </Flex>
            </Flex>
          )}
        </Flex>
      </Flex>
    </Card>
  );
};

// 动态内容比较函数 - 只比较实际显示的数据
export const ModernCardDynamic = React.memo(ModernCardDynamicComponent, (prev, next) => {
  // 基本信息变化需要重新渲染（影响计算）
  if (prev.basic.uuid !== next.basic.uuid) return false;
  if (prev.basic.mem_total !== next.basic.mem_total) return false;
  if (prev.basic.disk_total !== next.basic.disk_total) return false;
  if (prev.basic.traffic_limit !== next.basic.traffic_limit) return false;
  if (prev.basic.traffic_limit_type !== next.basic.traffic_limit_type) return false;
  if (prev.basic.cpu_cores !== next.basic.cpu_cores) return false;
  if (prev.basic.traffic_next_reset !== next.basic.traffic_next_reset) return false;
  if (Boolean(prev.live?.gpu) !== Boolean(next.live?.gpu)) return false;
  if (prev.live?.gpu?.average_usage !== next.live?.gpu?.average_usage) return false;
  
  // 在线状态变化需要重新渲染
  if (prev.online !== next.online) return false;
  
  // 强制显示流量文本的设置
  if (prev.forceShowTrafficText !== next.forceShowTrafficText) return false;
  
  // 比较实时数据的关键字段
  if (!prev.live && !next.live) return true;
  if (!prev.live || !next.live) return false;
  
  const prevLive = prev.live;
  const nextLive = next.live;
  
  return (
    prevLive.cpu.usage === nextLive.cpu.usage &&
    prevLive.ram.used === nextLive.ram.used &&
    prevLive.disk.used === nextLive.disk.used &&
    prevLive.network.up === nextLive.network.up &&
    prevLive.network.down === nextLive.network.down &&
    prevLive.network.totalUp === nextLive.network.totalUp &&
    prevLive.network.totalDown === nextLive.network.totalDown &&
    prevLive.load.load1 === nextLive.load.load1 &&
    prevLive.uptime === nextLive.uptime &&
    prevLive.message === nextLive.message
  );
});
