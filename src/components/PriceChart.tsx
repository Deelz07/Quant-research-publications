import { useEffect, useRef } from "react";
import {
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
} from "lightweight-charts";
import type {
  IChartApi,
  ISeriesApi,
  ISeriesMarkersPluginApi,
  SeriesMarker,
  Time,
  UTCTimestamp,
} from "lightweight-charts";

export interface ChartPoint {
  time: number;
  primary: number;
  secondary?: number;
  lower: number;
}

interface MarkerInput {
  time: number;
  side: "buy" | "sell";
}

function stamp(time: number): UTCTimestamp {
  return time as UTCTimestamp;
}

function chartOptions(height: number, timeName: string) {
  return {
    height,
    autoSize: true,
    layout: {
      background: { type: ColorType.Solid, color: "#171910" },
      textColor: "#9a9386",
      fontFamily: "IBM Plex Mono, ui-monospace, monospace",
      attributionLogo: false,
    },
    grid: {
      vertLines: { color: "#2a2d24" },
      horzLines: { color: "#2a2d24" },
    },
    rightPriceScale: { borderColor: "#32352b" },
    timeScale: {
      borderColor: "#32352b",
      timeVisible: false,
      secondsVisible: false,
      tickMarkFormatter: (time: Time) => String(time),
    },
    localization: {
      timeFormatter: (time: Time) => `${timeName} ${String(time)}`,
    },
    crosshair: { mode: CrosshairMode.Normal },
    handleScroll: false,
    handleScale: false,
  };
}

export function PriceChart({
  points,
  markers,
  primaryTitle,
  secondaryTitle,
  lowerTitle,
  fairValue,
  timeName = "Tick",
}: {
  points: ChartPoint[];
  markers: MarkerInput[];
  primaryTitle: string;
  secondaryTitle?: string;
  lowerTitle: string;
  fairValue?: number;
  timeName?: string;
}) {
  const mainRef = useRef<HTMLDivElement>(null);
  const lowerRef = useRef<HTMLDivElement>(null);
  const mainApi = useRef<{
    chart: IChartApi;
    primary: ISeriesApi<"Line">;
    secondary: ISeriesApi<"Line"> | null;
    markers: ISeriesMarkersPluginApi<Time>;
  } | null>(null);
  const lowerApi = useRef<{ chart: IChartApi; series: ISeriesApi<"Line"> } | null>(null);

  useEffect(() => {
    const mainEl = mainRef.current;
    const lowerEl = lowerRef.current;
    if (!mainEl || !lowerEl) return;

    const main = createChart(mainEl, chartOptions(288, timeName));
    const primary = main.addSeries(LineSeries, {
      color: "#e8e4d9",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
      title: primaryTitle,
      priceFormat: { type: "price", precision: 2, minMove: 0.01 },
    });
    let secondary: ISeriesApi<"Line"> | null = null;
    if (secondaryTitle) {
      secondary = main.addSeries(LineSeries, {
        color: "#8eb4d6",
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
        title: secondaryTitle,
        priceFormat: { type: "price", precision: 2, minMove: 0.01 },
      });
    }
    if (fairValue !== undefined) {
      primary.createPriceLine({
        price: fairValue,
        color: "#d6b25e",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Fair",
      });
    }
    const markerApi = createSeriesMarkers(primary, []);

    const lower = createChart(lowerEl, chartOptions(128, timeName));
    const lowerSeries = lower.addSeries(LineSeries, {
      color: "#d6b25e",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
      title: lowerTitle,
      priceFormat: { type: "price", precision: 2, minMove: 0.01 },
    });
    lowerSeries.createPriceLine({
      price: 0,
      color: "#6f6a60",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: false,
      title: "",
    });

    mainApi.current = { chart: main, primary, secondary, markers: markerApi };
    lowerApi.current = { chart: lower, series: lowerSeries };
    return () => {
      main.remove();
      lower.remove();
      mainApi.current = null;
      lowerApi.current = null;
    };
  }, [fairValue, lowerTitle, primaryTitle, secondaryTitle, timeName]);

  useEffect(() => {
    const main = mainApi.current;
    const lower = lowerApi.current;
    if (!main || !lower || points.length === 0) return;
    main.primary.setData(points.map((point) => ({ time: stamp(point.time), value: point.primary })));
    if (main.secondary) {
      main.secondary.setData(
        points
          .filter((point) => point.secondary !== undefined)
          .map((point) => ({ time: stamp(point.time), value: point.secondary as number })),
      );
    }
    const drawn: SeriesMarker<Time>[] = markers
      .map((marker) => ({
        time: stamp(marker.time),
        position: marker.side === "buy" ? ("belowBar" as const) : ("aboveBar" as const),
        shape: marker.side === "buy" ? ("arrowUp" as const) : ("arrowDown" as const),
        color: marker.side === "buy" ? "#8fbf9f" : "#e08a78",
      }))
      .sort((a, b) => Number(a.time) - Number(b.time));
    main.markers.setMarkers(drawn);
    lower.series.setData(points.map((point) => ({ time: stamp(point.time), value: point.lower })));
    main.chart.timeScale().fitContent();
    lower.chart.timeScale().fitContent();
  }, [markers, points]);

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-muted">
        <span className="text-ink">{primaryTitle}</span>
        {secondaryTitle && <span className="text-nav">{secondaryTitle}</span>}
        <span className="text-gold">{lowerTitle}</span>
      </div>
      <div ref={mainRef} className="h-72 w-full border border-line" />
      <div ref={lowerRef} className="mt-2 h-32 w-full border border-line" />
    </div>
  );
}
