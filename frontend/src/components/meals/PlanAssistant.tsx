import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { WandSparkles, Lock, LockOpen, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useDiaryActions } from "@/components/diary/QuickEntry";
import { usePreferences } from "@/lib/preferences";
import { MEAL_SLOT_IDS } from "@/lib/mealSlots";
import { formatNumber, formatPLN, shortDate, shortWeekday, startOfWeekISO, todayISO } from "@/lib/utils";
import { budgetApi, diaryApi, mealsApi, pantryApi, profileApi } from "@/lib/api";
import { limits, propose, type PickMeal } from "@/lib/planning";

type Props = { date: string; mode: "week" | "day" | "pantry" };
export function PlanAssistant({ date, mode }: Props) {
  const [open, setOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (mode !== "week" || params.get("generate") !== "1") return;
    setOpen(true);
    const next = new URLSearchParams(params);
    next.delete("generate");
    setParams(next, { replace: true });
  }, [mode, params, setParams]);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" type="button" onClick={() => setOpen(true)}>
        <WandSparkles size={16} />
        {mode === "week" ? "Ułóż jadłospis" : mode === "pantry" ? "Co mogę ugotować?" : "Uzupełnij dzień"}
      </Button>
      {open && <PlanDialog date={date} mode={mode} close={() => setOpen(false)} />}
    </Dialog>
  );
}
function PlanDialog({ date, mode, close }: Props & { close: () => void }) {
  const week = mode === "week";
  const { prefs } = usePreferences();
  const { undoable, fail } = useDiaryActions();
  const [variation, setVariation] = useState(0);
  const [locked, setLocked] = useState<PickMeal[]>([]);
  const [slot, setSlot] = useState("Kolacja");
  const [filter, setFilter] = useState({ available: mode === "pantry", cheap: false, fresh: false, batch: false });
  const start = startOfWeekISO(date);
  const meals = useQuery({ queryKey: ["meals", "all"], queryFn: () => mealsApi.all() });
  const history = useQuery({ queryKey: ["diary", "recent"], queryFn: diaryApi.recent });
  const feedback = useQuery({ queryKey: ["diary", "preferences"], queryFn: diaryApi.preferences });
  const stocks = useQuery({ queryKey: ["pantry"], queryFn: pantryApi.list });
  const profile = useQuery({ queryKey: ["profile"], queryFn: profileApi.get });
  const budget = useQuery({ queryKey: ["budget", date], queryFn: () => budgetApi.status(date) });
  const diary = useQuery({ queryKey: ["diary", "week", start], queryFn: () => diaryApi.week(start) });
  const days = useMemo(
    () => diary.data?.days.filter((d) => (week ? d.date >= todayISO() : d.date === date)) ?? [],
    [diary.data, date, week],
  );
  const otherMonth = days.find((day) => day.date.slice(0, 7) !== date.slice(0, 7))?.date;
  const second = useQuery({
    queryKey: ["budget", otherMonth],
    queryFn: () => budgetApi.status(otherMonth),
    enabled: !!otherMonth,
  });
  const err =
    [meals, history, feedback, stocks, profile, budget, diary].some((q) => q.isError) ||
    (!!otherMonth && second.isError);
  const rows = useMemo(() => {
    if (!meals.data || !history.data || !stocks.data || !profile.data || !feedback.data || !budget.data) return [];
    const monthly: Record<string, number> = { [date.slice(0, 7)]: budget.data.month.remaining ?? Infinity };
    if (otherMonth) monthly[otherMonth.slice(0, 7)] = second.data?.month.remaining ?? Infinity;
    return propose(
      { meals: meals.data, history: history.data, stocks: stocks.data, profile: profile.data, feedback: feedback.data },
      { ...prefs, ...filter },
      days,
      week ? null : slot,
      locked,
      variation,
      budget.data.week.remaining ?? Infinity,
      monthly,
    );
  }, [
    meals.data,
    history.data,
    stocks.data,
    profile.data,
    feedback.data,
    budget.data,
    otherMonth,
    second.data,
    date,
    days,
    week,
    slot,
    locked,
    variation,
    filter,
    prefs.preferred,
    prefs.excluded,
    prefs.minutes,
    prefs.favoritesOnly,
  ]);
  const save = useMutation({
    mutationFn: async (items: PickMeal[]) => {
      const payload = items.map((e) => ({
        date: e.date,
        mealLabel: e.mealLabel,
        mealId: e.meal.id,
        portions: e.portions,
      }));
      if (week) return diaryApi.plan(payload);
      const entry = await diaryApi.add(payload[0]);
      return { ids: [entry.id] };
    },
    onSuccess: ({ ids }) => {
      undoable(week ? "Zapisano jadłospis · " + ids.length + " wpisów" : "Dodano do dziennika", () =>
        diaryApi.undoAdd(ids),
      );
      close();
    },
    onError: fail,
  });
  const busy =
    [meals, history, feedback, stocks, profile, budget, diary].some((q) => q.isPending) ||
    (!!otherMonth && second.isPending);
  const p = profile.data;
  const dayLimit = p ? limits(p) : Infinity;
  return (
    <DialogContent className="flex max-h-[94dvh] max-w-3xl flex-col gap-3 p-4 sm:p-6">
      <DialogTitle>
        {week ? "Jadłospis tygodnia" : mode === "pantry" ? "Dania ze spiżarni" : "Uzupełnij dzień"}
      </DialogTitle>
      <DialogDescription>
        {week
          ? "Uzupełnij wolne miejsca w wybranym tygodniu od dziś lub później. Kłódka zachowuje danie przy ponownym układaniu."
          : "Propozycje z Twoich przepisów na " + shortDate(date) + ". Wybierz posiłek i dodaj go do dziennika."}
      </DialogDescription>
      <div className="planner-assistant space-y-2 rounded-xl border p-3 text-sm">
        {p && (
          <p className="font-bold">
            {p.calorieGoal ? p.calorieGoal + " kcal" : "Bez celu kcal"} ·{" "}
            {p.proteinGoal ? p.proteinGoal + " g białka" : "Bez celu białka"} ·{" "}
            {Number.isFinite(dayLimit) ? formatPLN(dayLimit) + " / dzień" : "Bez limitu kosztów"}
            {week ? " · Posiłki: " + Math.min(6, p.mealsPerDay ?? 4) : ""}
          </p>
        )}
        {!week && days[0] && p && (
          <p>
            Do celu · {p.calorieGoal ? formatNumber(p.calorieGoal - days[0].totals.macros.calories, 0) + " kcal" : "-"}{" "}
            · {p.proteinGoal ? formatNumber(p.proteinGoal - days[0].totals.macros.protein) + " g białka" : "-"}
          </p>
        )}
        {week && rows.length > 0 && (
          <p>
            Proponowane dania · {rows.length} ·{" "}
            {rows.some((r) => r.cost === null)
              ? "Niepełna wycena"
              : formatPLN(rows.reduce((sum, r) => sum + (r.cost ?? 0), 0))}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Uwzględniam oceny, ulubione, historię, zapasy i{" "}
          <Link className="font-bold text-primary" to="/settings">
            preferencje
          </Link>
          .{" "}
          {Number.isFinite(dayLimit) &&
            "Limit dzienny uwzględnia budżet tygodniowy i miesięczny w przeliczeniu na dzień. Pomijam przepisy bez ceny."}
        </p>
        {days.some((d) => d.totals.cost === null) && (
          <p className="text-macro-fat">Niepełna wycena wpisów. Uwzględniam znane koszty.</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {!week && (
          <select
            className="h-10 rounded-lg border bg-card px-2"
            aria-label="Sekcja posiłku"
            value={slot}
            onChange={(e) => setSlot(e.target.value)}
          >
            {MEAL_SLOT_IDS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        )}
        {(
          [
            ["available", "Mam składniki"],
            ["cheap", "Najtańsze"],
            ["fresh", "Bez powtórek z 7 dni"],
            ["batch", "Obiad na dwa dni"],
          ] as const
        ).map(
          ([k, label]) =>
            (week || k !== "batch") && (
              <label key={k} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={filter[k]}
                  onChange={(e) => {
                    setFilter({
                      ...filter,
                      [k]: e.target.checked,
                      ...(k === "batch" ? { fresh: false } : k === "fresh" ? { batch: false } : {}),
                    });
                    setLocked([]);
                    setVariation(0);
                  }}
                />
                {label}
              </label>
            ),
        )}
      </div>
      {busy ? (
        <p>Ładowanie przepisów…</p>
      ) : err ? (
        <p role="alert">Nie udało się pobrać danych.</p>
      ) : !rows.length ? (
        <p className="rounded-lg bg-muted p-4 text-sm">
          {week && !days.length
            ? "Wybierz bieżący lub przyszły tydzień."
            : "Brak pasujących propozycji. Sprawdź wolne miejsca, filtry, ceny i budżet."}
        </p>
      ) : (
        <div className="max-h-[48dvh] min-h-44 space-y-4 overflow-auto">
          {days.map((day) => {
            const picks = rows.filter((e) => e.date === day.date);
            const cost =
              day.totals.cost === null || picks.some((e) => e.cost === null)
                ? null
                : day.totals.cost + picks.reduce((sum, e) => sum + (e.cost ?? 0), 0);
            return (
              <div key={day.date}>
                {week && (
                  <div className="sticky top-0 z-10 rounded-lg bg-muted p-2 text-sm font-bold">
                    {shortWeekday(day.date)} {shortDate(day.date)} ·{" "}
                    {formatNumber(day.totals.macros.calories + picks.reduce((s, e) => s + e.macros.calories, 0), 0)}{" "}
                    kcal · {formatNumber(day.totals.macros.protein + picks.reduce((s, e) => s + e.macros.protein, 0))} g
                    białka · {formatPLN(cost)}
                    {new Set([...day.entries, ...picks].map((e) => e.mealLabel)).size <
                      Math.min(p?.mealsPerDay ?? 4, 6) && (
                      <span className="block text-xs text-macro-fat">Nie udało się uzupełnić wszystkich posiłków.</span>
                    )}
                  </div>
                )}
                {picks.map((e) => (
                  <div
                    key={e.mealLabel + e.meal.id}
                    className="flex items-center justify-between gap-2 border-b px-1 py-3 text-sm"
                  >
                    <div className="min-w-0 break-words">
                      <span className="text-xs font-bold text-primary">
                        {week ? e.mealLabel + (stocks.data?.length ? " · " : "") : ""}
                        {!stocks.data?.length
                          ? ""
                          : e.urgent
                            ? "Krótki termin"
                            : !e.missing
                              ? "Masz składniki"
                              : "Brakuje składników: " + e.missing}
                      </span>
                      <div className="font-bold">
                        {e.meal.name} × {formatNumber(e.portions, 2)}
                      </div>
                      <div className="text-xs tabular-nums text-muted-foreground">
                        {formatNumber(e.macros.calories, 0)} kcal · B {formatNumber(e.macros.protein)} g · T{" "}
                        {formatNumber(e.macros.fat)} g · W {formatNumber(e.macros.carbs)} g · {formatPLN(e.cost)}
                        {e.meal.prepTimeMin ? " · " + e.meal.prepTimeMin + " min" : ""}
                      </div>
                    </div>
                    {week ? (
                      <Button
                        size="icon"
                        variant="outline"
                        aria-label={"Zablokuj: " + e.meal.name}
                        aria-pressed={locked.includes(e)}
                        onClick={() => setLocked(locked.includes(e) ? locked.filter((x) => x !== e) : [...locked, e])}
                      >
                        {locked.includes(e) ? <Lock size={16} /> : <LockOpen size={16} />}
                      </Button>
                    ) : (
                      <Button size="sm" disabled={save.isPending} onClick={() => save.mutate([e])}>
                        Dodaj
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
      {week && !busy && !err && !!rows.length && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={save.isPending} onClick={() => setVariation((v) => v + 1)}>
            <RefreshCw size={16} /> Ułóż ponownie
          </Button>
          <Button disabled={save.isPending} onClick={() => save.mutate(rows)}>
            Zapisz jadłospis ({rows.length})
          </Button>
        </div>
      )}
    </DialogContent>
  );
}
