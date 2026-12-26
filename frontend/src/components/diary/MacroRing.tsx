import { Counter } from "@/components/ui/Counter";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/utils";

interface MacroRingProps {
  value: number;
  goal: number | null;
  label: string;
  unit?: string;
  colorVar: string;
  size?: number;
  showRemaining?: boolean;
}

export function MacroRing({ value, goal, label, unit = "g", colorVar, size = 120, showRemaining = false }: MacroRingProps) {
  const stroke = 10;
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const pct = goal && goal > 0 ? Math.min(value / goal, 1.5) : 0;
  const dashOffset = circ * (1 - Math.min(pct, 1));
  const over = goal && value > goal;

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="hsl(var(--muted))"
            strokeWidth={stroke}
            fill="none"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={`hsl(${colorVar})`}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 0.5s ease" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className={cn("text-xl font-bold tabular-nums", over && "text-destructive")}>
            {formatNumber(value, 0)}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {goal ? `${formatNumber(goal, 0)}${unit}` : `bez celu`}
          </div>
        </div>
      </div>
      <div className="text-sm font-medium">{label}</div>
      {showRemaining && goal != null && (
        <div className={cn("-mt-1 text-[10px] tabular-nums text-muted-foreground", value > goal && "text-destructive")}>
          {value <= goal
            ? `pozostało ${formatNumber(goal - value, 0)}${unit}`
            : `przekroczono o ${formatNumber(value - goal, 0)}${unit}`}
        </div>
      )}
    </div>
  );
}

interface MacroBarProps {
  label: string;
  value: number;
  goal: number | null;
  colorVar: string;
  unit?: string;
}

export function MacroBar({ label, value, goal, colorVar, unit = "g" }: MacroBarProps) {
  const pct = goal && goal > 0 ? Math.min((value / goal) * 100, 100) : 0;
  const over = goal && value > goal;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium">{label}</span>
        <span className={cn("tabular-nums text-muted-foreground", over && "text-destructive")}>
          <Counter value={value} />
          {unit} / {goal ? `${formatNumber(goal, 0)}${unit}` : "—"}
        </span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full transition-all"
          style={{
            width: `${pct}%`,
            backgroundColor: `hsl(${colorVar})`,
          }}
        />
      </div>
    </div>
  );
}
