"use client";

import * as React from "react";
import type { ECharts, EChartsCoreOption } from "echarts";
import { cn } from "@/lib/utils";

interface EChartsBoxProps {
  option: EChartsCoreOption;
  className?: string;
  ariaLabel: string;
}

/**
 * Client-side responsive Apache ECharts container with ResizeObserver
 * and safe lifecycle cleanup.
 */
export function EChartsBox({ option, className, ariaLabel }: EChartsBoxProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const chartRef = React.useRef<ECharts | null>(null);

  React.useEffect(() => {
    let mounted = true;
    let observer: ResizeObserver | null = null;

    const setup = async () => {
      const echarts = await import("echarts");
      if (!mounted || !containerRef.current) return;

      const instance = echarts.init(containerRef.current, undefined, {
        renderer: "canvas",
      });
      chartRef.current = instance;
      instance.setOption(option);

      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(() => {
          instance.resize();
        });
        observer.observe(containerRef.current);
      }
    };

    void setup();

    return () => {
      mounted = false;
      observer?.disconnect();
      chartRef.current?.dispose();
      chartRef.current = null;
    };
    // Initial mount creates chart; option updates are handled in separate effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (chartRef.current) {
      chartRef.current.setOption(option, { notMerge: true });
    }
  }, [option]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      className={cn("h-full w-full", className)}
    />
  );
}
