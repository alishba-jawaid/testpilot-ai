import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Metrics } from "@/lib/types";
import { formatCount } from "@/lib/format";
import { EmptyState } from "@/components/ui/EmptyState";
import { ShieldCheck } from "lucide-react";

const SEVERITY_COLORS: Record<string, string> = {
  low: "rgb(var(--faint))",
  medium: "rgb(var(--warning))",
  high: "rgb(var(--danger) / 0.72)",
  critical: "rgb(var(--danger))",
};

function SeverityTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value?: number }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-2.5 py-2 text-xs shadow-pop">
      <p className="font-medium capitalize text-fg">{label}</p>
      <p className="mt-1 text-muted">
        Defects: <span className="tabular text-fg">{formatCount(payload[0]?.value)}</span>
      </p>
    </div>
  );
}

export function SeverityDistribution({
  distribution,
}: {
  distribution: Metrics["severity_distribution"] | null | undefined;
}) {
  const data = (["low", "medium", "high", "critical"] as const).map((key) => ({
    severity: key,
    value: distribution?.[key] ?? 0,
  }));
  const total = data.reduce((sum, item) => sum + item.value, 0);

  if (!distribution || total === 0) {
    return (
      <div className="flex h-[260px] items-center justify-center">
        <EmptyState
          compact
          className="w-full border-0 bg-transparent"
          icon={<ShieldCheck className="h-4 w-4" />}
          title="No defects recorded"
          description="Severity distribution will appear when this project has defects."
        />
      </div>
    );
  }

  return (
    <div
      className="h-[260px] w-full"
      role="img"
      aria-label="Open defects by severity"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 8, right: 16, bottom: 0, left: 4 }}
          barCategoryGap={12}
        >
          <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 3" horizontal={false} />
          <XAxis
            type="number"
            allowDecimals={false}
            tick={{ fill: "rgb(var(--muted))", fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: "rgb(var(--line))" }}
          />
          <YAxis
            type="category"
            dataKey="severity"
            width={64}
            tick={{ fill: "rgb(var(--muted))", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: string) => value.charAt(0).toUpperCase() + value.slice(1)}
          />
          <ChartTooltip content={<SeverityTooltip />} cursor={{ fill: "rgb(var(--surface-2))" }} />
          <Bar dataKey="value" name="Defects" radius={[0, 4, 4, 0]} isAnimationActive={false} barSize={18}>
            {data.map((entry) => (
              <Cell key={entry.severity} fill={SEVERITY_COLORS[entry.severity]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <ul className="sr-only">
        {data.map((item) => (
          <li key={item.severity}>
            {item.severity}: {formatCount(item.value)} defects
          </li>
        ))}
      </ul>
    </div>
  );
}
