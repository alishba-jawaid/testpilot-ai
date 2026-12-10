import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Metrics } from "@/lib/types";
import { formatCount, formatRate, formatTrendDate } from "@/lib/format";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChartLine } from "lucide-react";

interface TrendPoint {
  date: string;
  pass_rate: number | null;
  executed: number;
}

function TrendTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload?: TrendPoint }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  return (
    <div className="rounded-lg border border-line bg-surface px-2.5 py-2 text-xs shadow-pop">
      <p className="font-medium text-fg">{formatTrendDate(label)}</p>
      <p className="mt-1 text-muted">
        Pass rate: <span className="tabular text-fg">{formatRate(point?.pass_rate)}</span>
      </p>
      <p className="text-muted">
        Executed: <span className="tabular text-fg">{formatCount(point?.executed)}</span>
      </p>
    </div>
  );
}

export function PassRateTrend({ trend }: { trend: Metrics["trend"] | null | undefined }) {
  const points = (trend ?? []).map((point) => ({
    date: point.date,
    label: formatTrendDate(point.date),
    pass_rate: typeof point.pass_rate === "number" && Number.isFinite(point.pass_rate)
      ? (point.pass_rate > 1 ? point.pass_rate : point.pass_rate * 100)
      : null,
    executed: point.executed,
  }));

  const hasData = points.some((point) => point.pass_rate !== null);
  if (!points.length || !hasData) {
    return (
      <div className="flex h-[260px] items-center justify-center">
        <EmptyState
          compact
          className="w-full border-0 bg-transparent"
          icon={<ChartLine className="h-4 w-4" />}
          title="No pass-rate history yet"
          description="Trend data appears after runs are executed for this project. Seed the demo project or trigger a workflow to populate it."
        />
      </div>
    );
  }

  return (
    <div
      className="h-[260px] w-full"
      role="img"
      aria-label={`Pass rate trend across ${points.length} intervals`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 12, right: 12, bottom: 0, left: -14 }}>
          <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "rgb(var(--muted))", fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: "rgb(var(--line))" }}
            minTickGap={24}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fill: "rgb(var(--muted))", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => `${value}%`}
            width={44}
          />
          <ChartTooltip content={<TrendTooltip />} cursor={{ stroke: "rgb(var(--line-strong))" }} />
          <Line
            type="monotone"
            dataKey="pass_rate"
            name="Pass rate"
            stroke="rgb(var(--accent))"
            strokeWidth={2}
            dot={{ r: 2.5, fill: "rgb(var(--accent))", strokeWidth: 0 }}
            activeDot={{ r: 4 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
      <ul className="sr-only">
        {points.map((point, index) => (
          <li key={`${point.date}-${index}`}>
            {formatTrendDate(point.date)}: pass rate {formatRate(point.pass_rate)},{" "}
            {formatCount(point.executed)} executed
          </li>
        ))}
      </ul>
    </div>
  );
}
