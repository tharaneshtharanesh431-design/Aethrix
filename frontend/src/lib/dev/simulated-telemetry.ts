import type { DashboardTimeframe } from "@/types/dashboard";

/**
 * Isolated development-only preview dataset.
 * Never enabled by default and strictly labeled [MOCK DATA: SIMULATED] when previewed in dev mode.
 */
export interface SimulatedFinOpsSeries {
  tag: "[MOCK DATA: SIMULATED]";
  dates: string[];
  dailySpend: number[];
  budgetBaseline: number[];
  serviceBreakdown: Array<{ name: string; value: number }>;
  totalLabel: string;
  utilizationLabel: string;
  forecastLabel: string;
}

export function getSimulatedFinOpsPreview(
  timeframe: DashboardTimeframe
): SimulatedFinOpsSeries {
  const dates =
    timeframe === "24h"
      ? ["00:00", "04:00", "08:00", "12:00", "16:00", "20:00", "24:00"]
      : timeframe === "7d"
        ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        : ["W1", "W2", "W3", "W4", "W5", "W6", "Proj"];

  return {
    tag: "[MOCK DATA: SIMULATED]",
    dates,
    dailySpend: [1120, 1280, 1190, 1460, 1390, 1520, 1610],
    budgetBaseline: [1400, 1400, 1400, 1400, 1400, 1450, 1500],
    serviceBreakdown: [
      { name: "EKS Compute", value: 42 },
      { name: "Aurora Storage", value: 26 },
      { name: "Cross-AZ Transfer", value: 18 },
      { name: "S3 & Logs", value: 14 },
    ],
    totalLabel: "$9,570 [SIMULATED]",
    utilizationLabel: "78% [SIMULATED]",
    forecastLabel: "+6.4% [SIMULATED]",
  };
}
