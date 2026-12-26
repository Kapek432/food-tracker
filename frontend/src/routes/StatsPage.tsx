import { Insights } from "@/components/Insights";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Area,
  AreaChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";
import { TrendingDown, TrendingUp, Minus, BarChart3, Trophy, Coins } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import {
  statsApi,
  type StatsCompareSide,
  type TopMealItem,
  type TopProductItem,
  type TopResponse,
} from "@/lib/api";
import { formatNumber, formatPLN, cn, shortDate, todayISO } from "@/lib/utils";

export function StatsPage() {
  const today = todayISO();

  return (
    <>
      <PageHeader title="Statystyki" description="Trendy, porównania i rankingi." />
      <Tabs defaultValue="week" className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="week">Tydzień</TabsTrigger>
          <TabsTrigger value="month">Miesiąc</TabsTrigger>
          <TabsTrigger value="insights">Analiza i kalendarz</TabsTrigger>
          <TabsTrigger value="compare">Porównanie</TabsTrigger>
          <TabsTrigger value="top">Top produkty/posiłki</TabsTrigger>
          <TabsTrigger value="rankings">Rankingi</TabsTrigger>
        </TabsList>

        <TabsContent value="week">
          <SummaryPanel range="week" date={today} />
        </TabsContent>
        <TabsContent value="month">
          <SummaryPanel range="month" date={today} />
        </TabsContent>
        <TabsContent value="insights"><Insights/></TabsContent>
        <TabsContent value="compare">
          <ComparePanel date={today} />
        </TabsContent>
        <TabsContent value="top">
          <TopPanel date={today} />
        </TabsContent>
        <TabsContent value="rankings">
          <RankingsPanel />
        </TabsContent>
      </Tabs>
    </>
  );
}

function SummaryPanel({ range, date }: { range: "week" | "month"; date: string }) {
  const q = useQuery({
    queryKey: ["stats", "summary", range, date],
    queryFn: () => statsApi.summary(range, date),
  });
  const nutrientsQ = useQuery({
    queryKey: ["stats", "nutrients", q.data?.from, q.data?.to],
    queryFn: () => statsApi.nutrients(q.data!.from, q.data!.to),
    enabled: Boolean(q.data),
  });

  if (q.isLoading) return <div className="text-sm text-muted-foreground">Ładowanie…</div>;
  if (!q.data) return null;
  const d = q.data;

  const animation = {
    isAnimationActive: !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    animationDuration: 480,
    animationBegin: 0,
  };
  const macroPie = [
    { name: "Białko", value: d.totals.protein, key: "protein", color: "hsl(var(--macro-protein))" },
    { name: "Tłuszcz", value: d.totals.fat, key: "fat", color: "hsl(var(--macro-fat))" },
    { name: "Węglow.", value: d.totals.carbs, key: "carbs", color: "hsl(var(--macro-carbs))" },
  ];

  const chartData = d.days.map((day) => ({
    date: day.date.slice(5),
    Białko: day.protein,
    Tłuszcz: day.fat,
    Węglow: day.carbs,
    Kalorie: day.calories,
    Koszt: day.cost ?? 0,
  }));

  return (
    <div className="stats-reveal space-y-5">
      <p className="text-sm text-muted-foreground">
        {shortDate(d.from)} - {shortDate(d.to)} · Dni w średniej: {d.days.length}
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <SummaryStat label="Kalorie razem" value={`${formatNumber(d.totals.calories, 0)} kcal`} sub={`śr. ${formatNumber(d.averages.calories, 0)}/dzień`} />
        <SummaryStat label="Białko" value={`${formatNumber(d.totals.protein, 0)} g`} sub={`śr. ${formatNumber(d.averages.protein, 1)} g/dzień`} color="var(--macro-protein)" />
        <SummaryStat label="Tłuszcz" value={`${formatNumber(d.totals.fat, 0)} g`} sub={`śr. ${formatNumber(d.averages.fat, 1)} g/dzień`} color="var(--macro-fat)" />
        <SummaryStat label="Węglow." value={`${formatNumber(d.totals.carbs, 0)} g`} sub={`śr. ${formatNumber(d.averages.carbs, 1)} g/dzień`} color="var(--macro-carbs)" />
        <SummaryStat label="Koszt razem" value={d.totals.cost !== null ? formatPLN(d.totals.cost) : "—"} sub={d.averages.cost !== null ? `śr. ${formatPLN(d.averages.cost)}/dzień` : ""} />
        <SummaryStat label="Woda razem" value={`${formatNumber(d.totals.waterMl / 1000, 1)} L`} sub={`śr. ${formatNumber(d.averages.waterMl / 1000, 2)} L/dzień`} />
      </div>

      {nutrientsQ.data && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Dodatkowa jakość diety</CardTitle><CardDescription>„co najmniej” oznacza, że część produktów nie ma uzupełnionej wartości.</CardDescription></CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([
              ["Błonnik", nutrientsQ.data.totals.fiber],
              ["Cukry", nutrientsQ.data.totals.sugars],
              ["Tł. nasycone", nutrientsQ.data.totals.saturatedFat],
              ["Sól", nutrientsQ.data.totals.salt],
            ] as const).map(([label, item]) => (
              <div key={label} className="rounded-md bg-muted/40 p-3"><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 font-semibold tabular-nums">{item.complete ? "" : "≥ "}{formatNumber(item.value, 1)} g</div></div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Podział makro</CardTitle>
            <CardDescription>w gramach, razem ({range === "week" ? "tydzień" : "miesiąc"})</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie {...animation} data={macroPie} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90} paddingAngle={2}>
                  {macroPie.map((m) => (
                    <Cell key={m.key} fill={m.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v: any, n: any) => [`${formatNumber(v, 1)} g`, n]}
                  contentStyle={tooltipStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                />
                <Legend verticalAlign="bottom" iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Makro dziennie</CardTitle>
            <CardDescription>Stackowane: białko / tłuszcz / węglow. w gramach</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 10, bottom: 0, left: -10 }}>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                  cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar {...animation} dataKey="Białko" stackId="a" fill="hsl(var(--macro-protein))" />
                <Bar {...animation} dataKey="Tłuszcz" stackId="a" fill="hsl(var(--macro-fat))" />
                <Bar {...animation} dataKey="Węglow" stackId="a" fill="hsl(var(--macro-carbs))" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Trend kalorii</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 5, right: 10, bottom: 0, left: -10 }}>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                />
                <defs>
                  <linearGradient id="calorieFill" x1="0" x2="0" y1="0" y2="1">
                    <stop stopColor="hsl(var(--primary))" stopOpacity=".4" />
                    <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <Area {...animation} type="monotone" fill="url(#calorieFill)" dataKey="Kalorie" stroke="hsl(var(--macro-calories))" strokeWidth={2.5} dot={{ r: 2.5 }} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Koszt dziennie</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 10, bottom: 0, left: -10 }}>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip
                  formatter={(v: any) => `${formatNumber(v, 2)} zł`}
                  contentStyle={tooltipStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                  cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
                />
                <Bar {...animation} dataKey="Koszt" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ComparePanel({ date }: { date: string }) {
  const [range, setRange] = useState<"week" | "month">("week");
  const q = useQuery({
    queryKey: ["stats", "compare", range, date],
    queryFn: () => statsApi.compare(range, date),
  });

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {(["week", "month"] as const).map((r) => (
          <button
            key={r}
            onClick={() => setRange(r)}
            className={cn(
              "px-3 py-1.5 rounded-md text-xs font-medium border transition-colors",
              range === r
                ? "bg-primary text-primary-foreground border-primary"
                : "border-border text-muted-foreground hover:bg-accent",
            )}
          >
            {r === "week" ? "Tydzień" : "Miesiąc"}
          </button>
        ))}
      </div>

      {q.isLoading ? (
        <div className="text-sm text-muted-foreground">Ładowanie…</div>
      ) : q.data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <SideCard title="Obecny" period={q.data.current} highlight />
          <SideCard title="Poprzedni" period={q.data.previous} />

          <Card className="md:col-span-2">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Zmiana procentowa</CardTitle>
              <CardDescription>Porównanie średnich dziennych</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <DeltaPill label="Kalorie" pct={q.data.delta.caloriesPct} />
              <DeltaPill label="Białko" pct={q.data.delta.proteinPct} colorVar="var(--macro-protein)" />
              <DeltaPill label="Tłuszcz" pct={q.data.delta.fatPct} colorVar="var(--macro-fat)" />
              <DeltaPill label="Węglow." pct={q.data.delta.carbsPct} colorVar="var(--macro-carbs)" />
              <DeltaPill label="Koszt" pct={q.data.delta.costPct} reverseColor />
              <DeltaPill label="Woda" pct={q.data.delta.waterMlPct} />
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

function SideCard({ title, period, highlight }: { title: string; period: StatsCompareSide; highlight?: boolean }) {
  return (
    <Card className={cn(highlight && "border-primary/50")}>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>
          {period.from} → {period.to}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-1.5 text-sm">
        <Row label="Kalorie" value={`${formatNumber(period.totals.calories, 0)} kcal`} sub={`śr. ${formatNumber(period.averages.calories, 0)}/dzień`} />
        <Row label="Białko" value={`${formatNumber(period.totals.protein, 0)} g`} sub={`śr. ${formatNumber(period.averages.protein, 1)}/dzień`} />
        <Row label="Tłuszcz" value={`${formatNumber(period.totals.fat, 0)} g`} sub={`śr. ${formatNumber(period.averages.fat, 1)}/dzień`} />
        <Row label="Węglow." value={`${formatNumber(period.totals.carbs, 0)} g`} sub={`śr. ${formatNumber(period.averages.carbs, 1)}/dzień`} />
        <Row label="Koszt" value={period.totals.cost !== null ? formatPLN(period.totals.cost) : "—"} />
        <Row label="Woda" value={`${formatNumber(period.totals.waterMl / 1000, 1)} L`} />
      </CardContent>
    </Card>
  );
}

function Row({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">
        <div className="font-medium tabular-nums">{value}</div>
        {sub && <div className="text-[10px] text-muted-foreground tabular-nums">{sub}</div>}
      </span>
    </div>
  );
}

function DeltaPill({
  label,
  pct,
  colorVar,
  reverseColor,
}: {
  label: string;
  pct: number | null;
  colorVar?: string;
  reverseColor?: boolean;
}) {
  if (pct === null) {
    return (
      <div className="rounded-md bg-muted/40 px-3 py-2 text-center">
        <div className="text-[10px] uppercase text-muted-foreground">{label}</div>
        <div className="text-sm font-semibold text-muted-foreground flex items-center justify-center gap-1">
          <Minus className="h-3 w-3" />—
        </div>
      </div>
    );
  }
  const positive = pct > 0;
  const isImprovement = reverseColor ? !positive : positive;
  const Icon = pct === 0 ? Minus : positive ? TrendingUp : TrendingDown;
  return (
    <div className="rounded-md bg-muted/40 px-3 py-2 text-center">
      <div className="text-[10px] uppercase text-muted-foreground">{label}</div>
      <div
        className="text-sm font-semibold flex items-center justify-center gap-1 tabular-nums"
        style={{
          color: pct === 0 ? undefined : `hsl(${colorVar ?? (isImprovement ? "var(--macro-calories)" : "var(--destructive)")})`,
        }}
      >
        <Icon className="h-3 w-3" />
        {positive ? "+" : ""}
        {formatNumber(pct, 1)}%
      </div>
    </div>
  );
}

function TopPanel({ date }: { date: string }) {
  const [range, setRange] = useState<"week" | "month">("week");
  const [kind, setKind] = useState<"product" | "meal">("product");

  const q = useQuery<TopResponse<TopProductItem> | TopResponse<TopMealItem>>({
    queryKey: ["stats", "top", range, date, kind],
    queryFn: () =>
      kind === "product"
        ? statsApi.topProducts(range, date, 10)
        : statsApi.topMeals(range, date, 10),
  });

  const items: (TopProductItem | TopMealItem)[] = q.data?.items ?? [];
  const maxValue = items.length > 0
    ? Math.max(...items.map((it) => ("totalGrams" in it ? it.totalGrams : it.count)))
    : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(["week", "month"] as const).map((r) => (
          <button
            key={r}
            onClick={() => setRange(r)}
            className={cn(
              "px-3 py-1.5 rounded-md text-xs font-medium border transition-colors",
              range === r
                ? "bg-primary text-primary-foreground border-primary"
                : "border-border text-muted-foreground hover:bg-accent",
            )}
          >
            {r === "week" ? "Tydzień" : "Miesiąc"}
          </button>
        ))}
        <span className="mx-2 text-muted-foreground">·</span>
        {(["product", "meal"] as const).map((k) => (
          <button
            key={k}
            onClick={() => setKind(k)}
            className={cn(
              "px-3 py-1.5 rounded-md text-xs font-medium border transition-colors",
              kind === k
                ? "bg-primary text-primary-foreground border-primary"
                : "border-border text-muted-foreground hover:bg-accent",
            )}
          >
            {k === "product" ? "Produkty" : "Posiłki"}
          </button>
        ))}
      </div>

      {q.isLoading ? (
        <div className="text-sm text-muted-foreground">Ładowanie…</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-10 w-10" />}
          title="Brak danych"
          description="Dodaj wpisy do dziennika w wybranym okresie."
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <ul className="divide-y divide-border">
              {items.map((it, i) => {
                const isProduct = "totalGrams" in it;
                const name = isProduct ? it.product.name : it.meal.name;
                const value = isProduct ? it.totalGrams : it.count;
                const right = isProduct
                  ? `${formatNumber(it.totalGrams, 0)} g (${it.occurrences}×)`
                  : `${it.count}× (porcji: ${formatNumber(it.totalPortions, 1)})`;
                const pct = maxValue > 0 ? (value / maxValue) * 100 : 0;
                return (
                  <li key={i} className="px-4 py-3 flex items-center gap-3">
                    <div className="w-6 text-xs text-muted-foreground tabular-nums">{i + 1}</div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate">{name}</div>
                      <div className="mt-1 h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums w-32 text-right">{right}</div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function RankingsPanel() {
  const proteinQ = useQuery({
    queryKey: ["stats", "rankings", "proteinCost"],
    queryFn: () => statsApi.rankings("proteinCost", 20),
  });
  const calorieQ = useQuery({
    queryKey: ["stats", "rankings", "calorieCost"],
    queryFn: () => statsApi.rankings("calorieCost", 20),
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <RankingCard
        title="Najtańsze białko"
        description="Koszt 100 g białka (mniej = lepiej)"
        icon={<Trophy className="h-4 w-4 text-primary" />}
        items={proteinQ.data?.items}
        loading={proteinQ.isLoading}
        suffix="zł / 100 g B"
      />
      <RankingCard
        title="Najtańsze kalorie"
        description="Koszt 1000 kcal (mniej = lepiej)"
        icon={<Coins className="h-4 w-4 text-primary" />}
        items={calorieQ.data?.items}
        loading={calorieQ.isLoading}
        suffix="zł / 1000 kcal"
      />
    </div>
  );
}

interface RankingCardProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  items: import("@/lib/api").RankingItem[] | undefined;
  loading: boolean;
  suffix: string;
}

function RankingCard({ title, description, icon, items, loading, suffix }: RankingCardProps) {
  const maxValue = items && items.length > 0 ? Math.max(...items.map((it) => it.metricValue)) : 1;
  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-start justify-between">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            {icon} {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <div className="p-4 text-sm text-muted-foreground">Ładowanie…</div>
        ) : !items || items.length === 0 ? (
          <EmptyState
            icon={<BarChart3 className="h-10 w-10" />}
            title="Brak danych"
            description="Dodaj produkty z cenami, aby zobaczyć ranking."
          />
        ) : (
          <ul className="divide-y divide-border">
            {items.map((it, i) => (
              <li key={it.product.id} className="px-4 py-2.5 flex items-center gap-3">
                <div className="w-6 text-xs text-muted-foreground tabular-nums">{i + 1}</div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm truncate flex items-center gap-2">
                    {it.product.name}
                    {i < 3 && <Badge variant="default" className="text-[9px]">TOP</Badge>}
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-primary rounded-full" style={{ width: `${(it.metricValue / maxValue) * 100}%` }} />
                  </div>
                </div>
                <div className="text-xs tabular-nums w-28 text-right">
                  <div className="font-semibold">{formatNumber(it.metricValue, 2)}</div>
                  <div className="text-[10px] text-muted-foreground">{suffix}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function SummaryStat({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: string;
  sub?: string;
  color?: string;
}) {
  return (
    <Card className="p-4">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-xl font-bold tabular-nums mt-0.5" style={color ? { color: `hsl(${color})` } : {}}>
        {value}
      </div>
      {sub && <div className="text-[10px] text-muted-foreground tabular-nums mt-0.5">{sub}</div>}
    </Card>
  );
}

const tooltipStyle = {
  backgroundColor: "hsl(var(--card))",
  border: "1px solid hsl(var(--border))",
  borderRadius: 8,
  fontSize: 12,
  color: "hsl(var(--card-foreground))",
  boxShadow: "0 8px 20px rgba(0,0,0,0.25)",
};
const tooltipLabelStyle = {
  color: "hsl(var(--card-foreground))",
  fontWeight: 600,
};
const tooltipItemStyle = {
  color: "hsl(var(--card-foreground))",
};
