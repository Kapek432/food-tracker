import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Trash2,
  Pencil,
  AlertTriangle,
  Sparkles,
  Camera,
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { budgetApi } from "@/lib/api";
import { DateNav } from "@/components/diary/DateNav";
import { WaterTracker } from "@/components/diary/WaterTracker";
import { AddEntryDialog } from "@/components/diary/AddEntryDialog";
import { AIScanDialog } from "@/components/diary/AIScanDialog";
import {
  SaveMealFromEntryDialog,
  type SaveMealFromSlotPayload,
} from "@/components/diary/SaveMealFromEntryDialog";
import { MacroBar } from "@/components/diary/MacroRing";
import { diaryApi, profileApi, getErrorMessage, type DiaryEntry } from "@/lib/api";
import { mergeIngredientLines, MEAL_SLOTS_DIARY } from "@/lib/mealSlots";
import { formatNumber, formatPLN, todayISO } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

const MEAL_SLOTS = MEAL_SLOTS_DIARY;

/** Suma kosztów (slot lub cały dzień): tylko wpisy z znaną ceną; dopisek (~) gdy któryś wpis ma cost === null. */
function aggregateKnownCosts(
  entriesWithCost: { totals: { cost: number | null } }[],
): { sum: number; display: string | null } {
  if (entriesWithCost.length === 0) return { sum: 0, display: null };
  let sum = 0;
  let anyKnown = false;
  let allKnown = true;
  for (const e of entriesWithCost) {
    if (e.totals.cost === null) {
      allKnown = false;
    } else {
      anyKnown = true;
      sum += e.totals.cost;
    }
  }
  const rounded = Math.round(sum * 100) / 100;
  if (!anyKnown) return { sum: 0, display: null };
  const base = formatPLN(rounded);
  return { sum: rounded, display: allKnown ? base : `${base} (~)` };
}

export function DiaryPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [date, setDate] = useState<string>(todayISO());
  const [addOpen, setAddOpen] = useState(false);
  const [addLabel, setAddLabel] = useState("Śniadanie");
  const [editEntry, setEditEntry] = useState<DiaryEntry | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanLabel, setScanLabel] = useState("Śniadanie");
  const [saveSlotPayload, setSaveSlotPayload] = useState<SaveMealFromSlotPayload | null>(null);
  /** Zwinięte sloty posiłków (id slotu z MEAL_SLOTS). Brak wpisu = rozwinięty. */
  const [collapsedSlots, setCollapsedSlots] = useState<Set<string>>(() => new Set());

  const toggleSlotCollapsed = (slotId: string) => {
    setCollapsedSlots((prev) => {
      const next = new Set(prev);
      if (next.has(slotId)) next.delete(slotId);
      else next.add(slotId);
      return next;
    });
  };
  const isSlotCollapsed = (slotId: string) => collapsedSlots.has(slotId);

  const diaryQ = useQuery({
    queryKey: ["diary", date],
    queryFn: () => diaryApi.get(date),
  });
  const profileQ = useQuery({ queryKey: ["profile"], queryFn: profileApi.get });
  const budgetQ = useQuery({ queryKey: ["budget", date], queryFn: () => budgetApi.status(date) });

  const removeM = useMutation({
    mutationFn: (id: number) => diaryApi.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["diary", date] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      qc.invalidateQueries({ queryKey: ["budget"] });
      toast({ title: "Usunięto wpis" });
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const openAdd = (label: string) => {
    setEditEntry(null);
    setAddLabel(label);
    setAddOpen(true);
  };
  const openScan = (label: string) => {
    setScanLabel(label);
    setScanOpen(true);
  };

  const entries = diaryQ.data?.entries ?? [];
  const totals = diaryQ.data?.totals ?? { macros: { calories: 0, protein: 0, fat: 0, carbs: 0 }, cost: null };
  const dayCostDisplay = aggregateKnownCosts(entries).display;
  const goals = profileQ.data;
  const budgetAlerts = budgetQ.data
    ? [
        { key: "day", label: "Dzienny", bucket: budgetQ.data.day },
        { key: "week", label: "Tygodniowy", bucket: budgetQ.data.week },
        { key: "month", label: "Miesięczny", bucket: budgetQ.data.month },
      ].filter((b) => b.bucket.over)
    : [];

  return (
    <>
      <PageHeader
        title="Dziennik"
        description="Twoje posiłki, makra i koszty dnia."
        actions={
          <Button onClick={() => openScan("Śniadanie")}>
            <Sparkles className="h-4 w-4" /> Skanuj zdjęcie
          </Button>
        }
      />

      <Card className="p-4 mb-5 flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <DateNav date={date} onChange={setDate} />
        <div className="flex items-center gap-4 text-sm">
          <Stat label="Kalorie" value={`${formatNumber(totals.macros.calories, 0)}`} goal={goals?.calorieGoal} suffix=" kcal" />
          <Stat label="Koszt" value={dayCostDisplay ?? "—"} />
        </div>
      </Card>

      {budgetAlerts.length > 0 && (
        <div className="mb-5 rounded-lg border border-destructive/40 bg-destructive/10 text-destructive p-3 flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <div className="text-sm space-y-0.5">
            {budgetAlerts.map((a) => (
              <div key={a.key}>
                <strong>{a.label} budżet przekroczony</strong> — wydano {formatPLN(a.bucket.spent)} przy limicie {formatPLN(a.bucket.limit ?? 0)} (
                {a.bucket.remaining !== null && a.bucket.remaining < 0
                  ? `+${formatPLN(Math.abs(a.bucket.remaining))}`
                  : ""}
                ).
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5">
        <div className="space-y-3">
          {diaryQ.isLoading && (
            <div className="text-sm text-muted-foreground">Ładowanie…</div>
          )}

          {MEAL_SLOTS.map((slot) => {
            const slotEntries = entries.filter((e) => e.mealLabel === slot.id);
            const slotKcal = slotEntries.reduce((acc, e) => acc + e.totals.macros.calories, 0);
            const slotCostInfo = aggregateKnownCosts(slotEntries);

            const slotLines = mergeIngredientLines(
              slotEntries.flatMap((e) => e.ingredientLines),
            );

            return (
              <Card key={slot.id}>
                <CardHeader className="pb-3 flex flex-row items-start justify-between gap-2 flex-wrap">
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    {slotEntries.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => toggleSlotCollapsed(slot.id)}
                        className="flex min-w-0 flex-1 items-start gap-2 rounded-md text-left outline-none ring-offset-background hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring -m-1.5 p-1.5 sm:-m-2 sm:p-2"
                        aria-expanded={!isSlotCollapsed(slot.id)}
                        aria-label={isSlotCollapsed(slot.id) ? `Rozwiń: ${slot.label}` : `Zwiń: ${slot.label}`}
                      >
                        <span className="mt-0.5 shrink-0 text-muted-foreground">
                          {isSlotCollapsed(slot.id) ? (
                            <ChevronRight className="h-5 w-5" aria-hidden />
                          ) : (
                            <ChevronDown className="h-5 w-5" aria-hidden />
                          )}
                        </span>
                        <div className="min-w-0">
                          <CardTitle className="text-base">{slot.label}</CardTitle>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {formatNumber(slotKcal, 0)} kcal
                            {slotCostInfo.display !== null && ` · ${slotCostInfo.display}`}
                            {slotEntries.length > 1 && (
                              <span className="text-muted-foreground/80"> · {slotEntries.length} wpisy</span>
                            )}
                          </div>
                        </div>
                      </button>
                    ) : (
                      <div className="min-w-0 flex-1 pl-1 pt-0.5">
                        <CardTitle className="text-base">{slot.label}</CardTitle>
                        <div className="text-xs text-muted-foreground mt-0.5">Brak wpisów</div>
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 flex-wrap justify-end">
                    {slotLines.length > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        onClick={() =>
                          setSaveSlotPayload({
                            ingredientLines: slotLines,
                            defaultName: `${slot.label} (z dziennika)`,
                          })
                        }
                      >
                        <BookmarkPlus className="h-3.5 w-3.5" />
                        Zapisz jako posiłek
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openScan(slot.id)}
                      title="Skanuj zdjęcie AI"
                    >
                      <Camera className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openAdd(slot.id)}>
                      <Plus className="h-3.5 w-3.5" />
                      Dodaj
                    </Button>
                  </div>
                </CardHeader>
                {slotEntries.length > 0 && !isSlotCollapsed(slot.id) && (
                  <CardContent className="pt-0 space-y-2">
                    {slotEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-start gap-3 rounded-md border border-border bg-card/50 p-3"
                      >
                        <div className="flex-1 min-w-0">
                          {entry.meal ? (
                            <div className="font-medium text-sm">
                              {entry.meal.name}
                              {entry.portions !== 1 && (
                                <Badge variant="muted" className="ml-2">
                                  × {entry.portions}
                                </Badge>
                              )}
                            </div>
                          ) : (
                            <div className="font-medium text-sm">
                              {entry.items.map((it) => it.product.name).join(", ")}
                            </div>
                          )}
                          <div className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                            {formatNumber(entry.totals.macros.calories, 0)} kcal · B{" "}
                            {formatNumber(entry.totals.macros.protein, 1)}g · T {formatNumber(entry.totals.macros.fat, 1)}g · W{" "}
                            {formatNumber(entry.totals.macros.carbs, 1)}g
                          </div>
                          {entry.items.length > 0 && entry.meal === null && (
                            <div className="text-xs text-muted-foreground mt-1">
                              {entry.items.map((it) => `${it.product.name} ${formatNumber(it.grams, 0)}g`).join(" · ")}
                            </div>
                          )}
                        </div>
                        <div className="text-right flex flex-col items-end gap-1">
                          {entry.totals.cost !== null && (
                            <div className="text-sm font-medium tabular-nums">{formatPLN(entry.totals.cost)}</div>
                          )}
                          <div className="flex items-center gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground"
                              title="Edytuj wpis"
                              onClick={() => {
                                setEditEntry(entry);
                                setAddLabel(entry.mealLabel || slot.id);
                                setAddOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              title="Usuń wpis"
                              onClick={() => removeM.mutate(entry.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>

        <aside className="space-y-3">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Podsumowanie dnia</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <MacroBar
                label="Kalorie"
                value={totals.macros.calories}
                goal={goals?.calorieGoal ?? null}
                colorVar="var(--macro-calories)"
                unit=" kcal"
              />
              <MacroBar
                label="Białko"
                value={totals.macros.protein}
                goal={goals?.proteinGoal ?? null}
                colorVar="var(--macro-protein)"
              />
              <MacroBar
                label="Tłuszcz"
                value={totals.macros.fat}
                goal={goals?.fatGoal ?? null}
                colorVar="var(--macro-fat)"
              />
              <MacroBar
                label="Węglowodany"
                value={totals.macros.carbs}
                goal={goals?.carbsGoal ?? null}
                colorVar="var(--macro-carbs)"
              />
              <div className="pt-3 border-t border-border flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Koszt dnia</span>
                <span className="font-semibold tabular-nums">
                  {dayCostDisplay ?? "—"}
                </span>
              </div>
            </CardContent>
          </Card>

          <WaterTracker date={date} compact />
        </aside>
      </div>

      <AddEntryDialog
        open={addOpen}
        onOpenChange={(o) => {
          setAddOpen(o);
          if (!o) setEditEntry(null);
        }}
        date={date}
        mealLabel={addLabel}
        editEntry={editEntry}
      />
      <AIScanDialog open={scanOpen} onOpenChange={setScanOpen} date={date} mealLabel={scanLabel} />
      <SaveMealFromEntryDialog
        open={saveSlotPayload !== null}
        onOpenChange={(o) => !o && setSaveSlotPayload(null)}
        payload={saveSlotPayload}
      />
    </>
  );
}

function Stat({
  label,
  value,
  goal,
  suffix = "",
}: {
  label: string;
  value: string;
  goal?: number | null;
  suffix?: string;
}) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="text-xs text-muted-foreground">{label}:</span>
      <span className="font-semibold tabular-nums">
        {value}
        {suffix}
      </span>
      {goal && (
        <span className="text-xs text-muted-foreground tabular-nums">
          / {formatNumber(goal, 0)}
          {suffix}
        </span>
      )}
    </div>
  );
}
