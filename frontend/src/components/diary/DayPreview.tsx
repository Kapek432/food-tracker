import { useQuery } from "@tanstack/react-query";
import { diaryApi, profileApi, type DiaryEntry, type Meal, type Product } from "@/lib/api";
import { formatNumber, parseGramsInput } from "@/lib/utils";

interface PreviewProps {
  date: string;
  original: DiaryEntry | null;
  meal?: Meal;
  portions: number;
  items: { product: Product; grams: string }[];
}

export function DayPreview({ date, original, meal, portions, items }: PreviewProps) {
  const day = useQuery({ queryKey: ["diary", date], queryFn: () => diaryApi.get(date) });
  const profile = useQuery({ queryKey: ["profile"], queryFn: profileApi.get });
  if (!day.data) return null;
  const goals = profile.data;
  const ingredients = meal
    ? meal.items.map(item => ({ product: item.product, amount: item.grams * portions / (meal.prepPortions || 1) }))
    : items.map(item => ({ product: item.product, amount: parseGramsInput(item.grams) }));
  const metrics = [
    ["calories", "kcal", goals?.calorieGoal],
    ["protein", "B", goals?.proteinGoal],
    ["fat", "T", goals?.fatGoal],
    ["carbs", "W", goals?.carbsGoal],
  ] as const;
  const preview = metrics.map(([key, label, goal]) => {
    const base = Math.max(0, day.data.totals.macros[key] - (original?.totals.macros[key] ?? 0));
    const extra = ingredients.reduce((sum, item) =>
      sum + item.product[`${key}Per100g`] * item.amount / 100, 0);
    const value = Math.round(base + extra);
    const width = goal ? Math.min(100, base / goal * 100) : 0;
    const added = goal ? Math.min(100 - width, extra / goal * 100) : 0;
    return { key, label, goal, value, width, added };
  });
  const calories = preview[0];
  const remaining = calories.goal ? calories.goal - calories.value : null;
  const active = ingredients.some(item => item.amount > 0);
  return (
    <div className="day-preview rounded-xl border bg-card p-3 text-xs">
      <div className="mb-2 flex flex-wrap justify-between gap-1">
        <b>{active ? "Bilans po zapisaniu" : original ? "Bez tego wpisu" : "Bilans dnia"}</b>
        {remaining !== null && <span>{formatNumber(Math.abs(remaining), 0)} kcal {remaining < 0 ? "ponad cel" : "do celu"}</span>}
      </div>
      <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr] gap-2">
        {preview.map(({ key, label, goal, value, width, added }) => (
          <div key={key} className="tabular-nums">
            {key === "calories" ? value + " kcal" : label + " " + value + " g"}
            {!!goal && <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-muted" style={{ color: "hsl(var(--macro-" + key + "))" }}>
              <span className="bg-current" style={{ width: width + "%" }} />
              <span className="projection" style={{ width: added + "%" }} />
            </div>}
          </div>
        ))}
      </div>
    </div>
  );
}
