import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CalendarDays, Flame, ArrowRight, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MacroRing, MacroBar } from "@/components/diary/MacroRing";
import { WaterTracker } from "@/components/diary/WaterTracker";
import { BudgetCard } from "@/components/budget/BudgetCard";
import { diaryApi, profileApi, statsApi } from "@/lib/api";
import { formatNumber, formatPLN, shiftDay, todayISO } from "@/lib/utils";

export function DashboardPage() {
  const today = todayISO();
  const from = shiftDay(today, -6);

  const diaryQ = useQuery({ queryKey: ["diary", today], queryFn: () => diaryApi.get(today) });
  const profileQ = useQuery({ queryKey: ["profile"], queryFn: profileApi.get });
  const statsQ = useQuery({
    queryKey: ["stats", from, today],
    queryFn: () => statsApi.macros(from, today),
  });

  const goals = profileQ.data;
  const totals = diaryQ.data?.totals.macros ?? { calories: 0, protein: 0, fat: 0, carbs: 0 };

  const chartData = useMemo(() => {
    return (statsQ.data?.days ?? []).map((d) => ({
      date: d.date.slice(5),
      Kalorie: d.calories,
      Cel: goals?.calorieGoal ?? null,
      Koszt: d.cost ?? 0,
    }));
  }, [statsQ.data, goals?.calorieGoal]);

  return (
    <>
      <PageHeader
        title={`Dzień dobry${goals?.name ? `, ${goals.name}` : ""}`}
        description={`Dziś jest ${new Date(today).toLocaleDateString("pl-PL", {
          weekday: "long",
          day: "numeric",
          month: "long",
        })}.`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/diary">
                <CalendarDays className="h-4 w-4" />
                Dziennik dnia
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild>
              <Link to="/diary">
                <Plus className="h-4 w-4" />
                Dodaj posiłek
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-5">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2 flex flex-row items-start justify-between">
            <div>
              <CardTitle className="text-base">Dzisiejsze makro</CardTitle>
              <CardDescription>Postęp względem celów</CardDescription>
            </div>
            <Flame className="h-5 w-5 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
              <MacroRing
                value={totals.calories}
                goal={goals?.calorieGoal ?? null}
                label="Kalorie"
                unit=" kcal"
                colorVar="var(--macro-calories)"
              />
              <MacroRing
                value={totals.protein}
                goal={goals?.proteinGoal ?? null}
                label="Białko"
                colorVar="var(--macro-protein)"
              />
              <MacroRing
                value={totals.fat}
                goal={goals?.fatGoal ?? null}
                label="Tłuszcz"
                colorVar="var(--macro-fat)"
              />
              <MacroRing
                value={totals.carbs}
                goal={goals?.carbsGoal ?? null}
                label="Węglow."
                colorVar="var(--macro-carbs)"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <MacroBar
                label="Kalorie"
                value={totals.calories}
                goal={goals?.calorieGoal ?? null}
                colorVar="var(--macro-calories)"
                unit=" kcal"
              />
              <MacroBar
                label="Białko"
                value={totals.protein}
                goal={goals?.proteinGoal ?? null}
                colorVar="var(--macro-protein)"
              />
              <MacroBar
                label="Tłuszcz"
                value={totals.fat}
                goal={goals?.fatGoal ?? null}
                colorVar="var(--macro-fat)"
              />
              <MacroBar
                label="Węglowodany"
                value={totals.carbs}
                goal={goals?.carbsGoal ?? null}
                colorVar="var(--macro-carbs)"
              />
            </div>
          </CardContent>
        </Card>

        <div className="space-y-5">
          <BudgetCard date={today} />
          <WaterTracker date={today} compact />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Kalorie — 7 dni</CardTitle>
            <CardDescription>Trend kalorii z dzienników</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 10, bottom: 0, left: -10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Kalorie"
                    stroke="hsl(var(--macro-calories))"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                  {goals?.calorieGoal && (
                    <Line
                      type="monotone"
                      dataKey="Cel"
                      stroke="hsl(var(--muted-foreground))"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Koszt — 7 dni</CardTitle>
            <CardDescription>Wydatki na jedzenie</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 5, right: 10, bottom: 0, left: -10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                  <Tooltip
                    formatter={(v: any) => `${formatNumber(v, 2)} zł`}
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="Koszt" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {diaryQ.data && diaryQ.data.entries.length > 0 && (
        <Card className="mt-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Dzisiejsze posiłki</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {diaryQ.data.entries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 rounded-md border border-border bg-card/50 p-3"
              >
                <div className="min-w-0">
                  <div className="font-medium text-sm truncate">
                    {entry.mealLabel && (
                      <span className="text-muted-foreground mr-2 text-xs uppercase tracking-wide">
                        {entry.mealLabel}
                      </span>
                    )}
                    {entry.meal?.name ?? entry.items.map((it) => it.product.name).join(", ")}
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    {formatNumber(entry.totals.macros.calories, 0)} kcal · B{" "}
                    {formatNumber(entry.totals.macros.protein, 1)}g · T {formatNumber(entry.totals.macros.fat, 1)}g · W{" "}
                    {formatNumber(entry.totals.macros.carbs, 1)}g
                  </div>
                </div>
                <div className="text-sm font-medium tabular-nums shrink-0">
                  {entry.totals.cost !== null ? formatPLN(entry.totals.cost) : "—"}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  );
}
