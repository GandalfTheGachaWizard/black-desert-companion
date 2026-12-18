import { memo } from "react";
import { Line, LineChart, YAxis } from "recharts";
import type { HistoryPoint } from "@/services/marketService";

/** 7-day mini line for table rows; colour follows the direction of the move. */
export const Sparkline = memo(function Sparkline({ points, width = 92, height = 26 }: { points: HistoryPoint[]; width?: number; height?: number }) {
  if (points.length < 2) return <div style={{ width, height }} className="flex items-center justify-center text-[10px] text-ink-3">–</div>;
  const up = points[points.length - 1].price >= points[0].price;
  return (
    <LineChart width={width} height={height} data={points} margin={{ top: 3, right: 2, bottom: 3, left: 2 }}>
      <YAxis hide domain={["dataMin", "dataMax"]} />
      <Line type="monotone" dataKey="price" stroke={up ? "#3EB489" : "#D9534F"} strokeWidth={1.5} dot={false} isAnimationActive={false} />
    </LineChart>
  );
});
