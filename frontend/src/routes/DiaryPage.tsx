import { PlanAssistant } from "@/components/meals/PlanAssistant";
import { QuickEntry, useDiaryActions } from "@/components/diary/QuickEntry";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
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
  Copy,
  GripVertical,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { budgetApi } from "@/lib/api";
import { ActivityCard } from "@/components/activities/ActivityCard";
import { PhotoPicker, PhotoToggle, useDishPhoto } from "@/components/meals/DishPhoto";
import { slotDish } from "@/lib/dishes";
import { DateNav } from "@/components/diary/DateNav";
import { WaterTracker } from "@/components/diary/WaterTracker";
import { AddEntryDialog } from "@/components/diary/AddEntryDialog";
import { AIScanDialog } from "@/components/diary/AIScanDialog";
import {
  SaveMealFromEntryDialog,
  type SaveMealFromSlotPayload,
} from "@/components/diary/SaveMealFromEntryDialog";
import { CopyFromDialog } from "@/components/diary/CopyFromDialog";
import { useAchievement } from "@/components/diary/useAchievement";
import { MacroBar } from "@/components/diary/MacroRing";
import { diaryApi, profileApi, getErrorMessage, type DiaryEntry } from "@/lib/api";
import { aggregateKnownCosts, slotTotals, mergeIngredientLines, MEAL_SLOTS_DIARY } from "@/lib/mealSlots";
import { cn, formatNumber, formatPLN, todayISO } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

const MEAL_SLOTS = MEAL_SLOTS_DIARY;

interface EntryDragData {
  entry: DiaryEntry;
}
interface SlotDropData {
  mealLabel: string;
}

function entryDisplayName(entry: DiaryEntry): string {
  if (entry.meal) return entry.meal.name;
  return entry.items.map((it) => it.product.name).join(", ") || "Wpis";
}

export function DiaryPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [date, setDate] = useState<string>(() => searchParams.get("date") || todayISO());
  const [addOpen, setAddOpen] = useState(false);
  const [addLabel, setAddLabel] = useState("Śniadanie");
  const [editEntry, setEditEntry] = useState<DiaryEntry | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanLabel, setScanLabel] = useState("Śniadanie");
  const [saveSlotPayload, setSaveSlotPayload] = useState<SaveMealFromSlotPayload | null>(null);
  /** Zwinięte sloty posiłków (id slotu z MEAL_SLOTS). Brak wpisu = rozwinięty. */
  const [collapsedSlots, setCollapsedSlots] = useState<Set<string>>(() => new Set());
  /** Dialog "Kopiuj z innego dnia" — jeśli mealLabel ustawiony, kopiuje do tego slotu; jeśli null, użytkownik wybiera. */
  const [copyFromState, setCopyFromState] = useState<{ open: boolean; mealLabel: string | null }>({
    open: false,
    mealLabel: null,
  });
  const [activeDrag, setActiveDrag] = useState<EntryDragData | null>(null);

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

  const {remove:removeM,undoable}=useDiaryActions();

  const moveEntry = useMutation({
    mutationFn: (vars: { id: number; mealLabel: string }) =>
      diaryApi.update(vars.id, { mealLabel: vars.mealLabel }),
    onMutate: ({id})=>diaryQ.data?.entries.find(e=>e.id===id),
    onSuccess: (_, {id}, old) => {
      if(old)undoable("Przeniesiono wpis",()=>diaryApi.update(id,{mealLabel:old.mealLabel}));
      else qc.invalidateQueries({queryKey:["diary"]});
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragStart = (e: DragStartEvent) => {
    const data = e.active.data.current as EntryDragData | undefined;
    if (data?.entry) setActiveDrag(data);
  };

  const handleDragEnd = (e: DragEndEvent) => {
    setActiveDrag(null);
    const over = e.over;
    const data = e.active.data.current as EntryDragData | undefined;
    if (!over || !data?.entry) return;
    const target = over.data.current as SlotDropData | undefined;
    if (!target?.mealLabel) return;
    if (data.entry.mealLabel === target.mealLabel) return;
    moveEntry.mutate({ id: data.entry.id, mealLabel: target.mealLabel });
  };

  const openAdd = (label: string) => {
    setEditEntry(null);
    setAddLabel(label);
    setAddOpen(true);
  };
  const openScan = (label: string) => {
    setScanLabel(label);
    setScanOpen(true);
  };

  useEffect(() => {
    if (searchParams.get("action") !== "add") return;
    const requestedSlot = searchParams.get("slot") ?? "Śniadanie";
    const slot = MEAL_SLOTS.some((item) => item.id === requestedSlot) ? requestedSlot : "Śniadanie";
    const requestedDate = searchParams.get("date");
    if (requestedDate) setDate(requestedDate);
    openAdd(slot);
    const next = new URLSearchParams(searchParams);
    next.delete("action");
    next.delete("slot");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const changeDate = (nextDate: string) => {
    setDate(nextDate);
    const next = new URLSearchParams(searchParams);
    if (nextDate === todayISO()) next.delete("date");
    else next.set("date", nextDate);
    setSearchParams(next, { replace: true });
  };

  const entries = diaryQ.data?.entries ?? [];
  const totals = diaryQ.data?.totals ?? { macros: { calories: 0, protein: 0, fat: 0, carbs: 0 }, cost: null };
  const dayCostDisplay = totals.cost === null ? aggregateKnownCosts(entries).display : formatPLN(totals.cost);
  const goals = profileQ.data;
  useAchievement(date, diaryQ.data?.totals.macros.protein, goals?.proteinGoal, "Dzienny cel białka osiągnięty!");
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
          <div className="flex flex-wrap items-center gap-2">
            <PlanAssistant date={date} mode="day"/>
            <PhotoToggle />
            <Button
              variant="outline"
              onClick={() => setCopyFromState({ open: true, mealLabel: null })}
            >
              <Copy className="h-4 w-4" /> Kopiuj z…
            </Button>
            <Button onClick={() => openScan("Śniadanie")}>
              <Sparkles className="h-4 w-4" /> Skanuj zdjęcie
            </Button>
          </div>
        }
      />

      <Card className="mb-5 flex flex-col justify-between gap-3 p-3 sm:p-4 xl:flex-row xl:items-center">
        <DateNav date={date} onChange={changeDate} />
        <div className="flex flex-wrap items-center gap-3 text-sm">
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

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-5">
        <DndContext sensors={sensors} onDragCancel={() => setActiveDrag(null)} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
          <div className="diary-timeline min-w-0 space-y-4">
            {diaryQ.isLoading && (
              <div className="space-y-3" aria-label="Ładowanie dziennika">
                {[1, 2, 3].map((item) => <div key={item} className="h-28 animate-pulse rounded-lg bg-muted" />)}
              </div>
            )}
            {diaryQ.isError && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
                <p className="font-medium text-destructive">Nie udało się wczytać dziennika.</p>
                <Button className="mt-3" variant="outline" size="sm" onClick={() => diaryQ.refetch()}>Spróbuj ponownie</Button>
              </div>
            )}

            {MEAL_SLOTS.map((slot) => {
              const slotEntries = entries.filter((e) => e.mealLabel === slot.id);
              const slotMacros = slotTotals(slotEntries);
              const slotKcal = slotMacros.calories;
              const slotCostInfo = aggregateKnownCosts(slotEntries);

              const slotLines = mergeIngredientLines(
                slotEntries.flatMap((e) => e.ingredientLines),
              );

              return (
                <MealSlotCard
                  key={slot.id}
                  slotId={slot.id}
                  slotLabel={slot.label}
                  slotEntries={slotEntries}
                  slotMacros={slotMacros}
                  slotKcal={slotKcal}
                  slotCostDisplay={slotCostInfo.display}
                  slotLines={slotLines}
                  collapsed={isSlotCollapsed(slot.id)}
                  onToggleCollapsed={() => toggleSlotCollapsed(slot.id)}
                  onSaveAsMeal={() =>
                    setSaveSlotPayload({
                      ingredientLines: slotLines,
                      defaultName: `${slot.label} (z dziennika)`,
                    })
                  }
                  onCopy={() => setCopyFromState({ open: true, mealLabel: slot.id })}
                  onScan={() => openScan(slot.id)}
                  onAdd={() => openAdd(slot.id)}
                  onEdit={(entry) => {
                    setEditEntry(entry);
                    setAddLabel(entry.mealLabel || slot.id);
                    setAddOpen(true);
                  }}
                  onRemove={(id) => {
                    if (confirm("Usunąć ten wpis z dziennika?")) removeM.mutate(id);
                  }}
                />
              );
            })}
          </div>

          <DragOverlay dropAnimation={null}>
            {activeDrag && (
              <div className="drag-meal max-w-72 rounded-md border border-primary bg-card px-3 py-2 text-sm font-medium shadow-lg pointer-events-none">
                {entryDisplayName(activeDrag.entry)}
              </div>
            )}
          </DragOverlay>
        </DndContext>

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

          <WaterTracker date={date} />
          <ActivityCard key={date} date={date} />
        </aside>
      </div>

      <AddEntryDialog allowStock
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
      <CopyFromDialog
        open={copyFromState.open}
        onOpenChange={(o) => setCopyFromState((prev) => ({ ...prev, open: o }))}
        targetDate={date}
        defaultTargetMealLabel={copyFromState.mealLabel}
      />
    </>
  );
}

function MealSlotCard({
  slotId,
  slotLabel,
  slotEntries,
  slotMacros,
  slotKcal,
  slotCostDisplay,
  slotLines,
  collapsed,
  onToggleCollapsed,
  onSaveAsMeal,
  onCopy,
  onScan,
  onAdd,
  onEdit,
  onRemove,
}: {
  slotId: string;
  slotLabel: string;
  slotEntries: DiaryEntry[];
  slotMacros: { calories: number; protein: number; fat: number; carbs: number };
  slotKcal: number;
  slotCostDisplay: string | null;
  slotLines: { productId: number; grams: number }[];
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onSaveAsMeal: () => void;
  onCopy: () => void;
  onScan: () => void;
  onAdd: () => void;
  onEdit: (entry: DiaryEntry) => void;
  onRemove: (id: number) => void;
}) {
  const match = slotDish(slotEntries);
  const photoState = useDishPhoto(match.key, match.dish);
  const { setNodeRef, isOver } = useDroppable({
    id: `slot-${slotId}`,
    data: { mealLabel: slotId } satisfies SlotDropData,
  });

  return (
    <Card
      ref={setNodeRef}
      className={cn(isOver && "ring-2 ring-primary/50 border-primary")}
    >
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 p-3 sm:p-5">
        <div className="flex min-w-0 flex-auto basis-64 items-center gap-2">
          {slotEntries.length > 0 && <PhotoPicker state={photoState} label={slotLabel} className="h-16 w-16 sm:h-[76px] sm:w-24" />}
          {slotEntries.length > 0 ? (
            <button
              type="button"
              onClick={onToggleCollapsed}
              className="flex min-w-0 flex-1 items-start gap-2 rounded-md text-left outline-none ring-offset-background hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring -m-1.5 p-1.5 sm:-m-2 sm:p-2"
              aria-expanded={!collapsed}
              aria-label={collapsed ? `Rozwiń: ${slotLabel}` : `Zwiń: ${slotLabel}`}
            >
              <span className="mt-0.5 shrink-0 text-muted-foreground">
                {collapsed ? (
                  <ChevronRight className="h-5 w-5" aria-hidden />
                ) : (
                  <ChevronDown className="h-5 w-5" aria-hidden />
                )}
              </span>
              <div className="min-w-0">
                <CardTitle className="text-base">{slotLabel}</CardTitle>
                <div className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                  {formatNumber(slotKcal, 0)} kcal · B {formatNumber(slotMacros.protein, 1)}g · T{" "}
                  {formatNumber(slotMacros.fat, 1)}g · W {formatNumber(slotMacros.carbs, 1)}g
                  {slotCostDisplay !== null && ` · ${slotCostDisplay}`}
                  {slotEntries.length > 1 && (
                    <span className="text-muted-foreground/80"> · {slotEntries.length} wpisy</span>
                  )}
                </div>
              </div>
            </button>
          ) : (
            <div className="min-w-0 flex-1 pl-1 pt-0.5">
              <CardTitle className="text-base">{slotLabel}</CardTitle>
              <div className="text-xs text-muted-foreground mt-0.5">Brak wpisów</div>
            </div>
          )}
        </div>
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1">
          {slotLines.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="min-h-11 text-xs"
              aria-label="Zapisz jako posiłek"
              title="Zapisz jako posiłek"
              onClick={onSaveAsMeal}
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Zapisz jako posiłek</span>
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={onCopy}
            title="Kopiuj wpisy z innego dnia do tego slotu"
            aria-label={`Kopiuj wpisy do: ${slotLabel}`}
            className="min-h-11 min-w-11"
          >
            <Copy className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={onScan}
            title="Skanuj zdjęcie AI"
            aria-label={`Skanuj zdjęcie dla: ${slotLabel}`}
            className="min-h-11 min-w-11"
          >
            <Camera className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="outline" onClick={onAdd} className="min-h-11">
            <Plus className="h-3.5 w-3.5" />
            Dodaj
          </Button>
        </div>
      </CardHeader>
      {slotEntries.length > 0 && !collapsed && (
        <CardContent className="divide-y border-t px-3 pb-0 sm:px-5">
          {slotEntries.map((entry) => (
            <DiaryEntryRow
              key={entry.id}
              entry={entry}
              onEdit={() => onEdit(entry)}
              onRemove={() => onRemove(entry.id)}
            />
          ))}
        </CardContent>
      )}
    </Card>
  );
}

function DiaryEntryRow({
  entry,
  onEdit,
  onRemove,
}: {
  entry: DiaryEntry;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `entry-${entry.id}`,
    data: { entry } satisfies EntryDragData,
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "meal-arrival flex items-start gap-1 py-3 sm:gap-2",
        isDragging && "opacity-50",
      )}
    >
      <button
        type="button"
        className="mt-0.5 shrink-0 cursor-grab active:cursor-grabbing touch-none text-muted-foreground hover:text-foreground min-h-11 min-w-11 grid place-items-center -ml-1.5 -mt-1.5"
        aria-label={`Przenieś wpis: ${entryDisplayName(entry)}`}
        title="Przeciągnij do innego posiłku"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" aria-hidden />
      </button>
      <div className="flex-1 min-w-0">
        {entry.meal ? (
          <div className="break-words text-sm font-semibold">
            {entry.meal.name}
            {entry.portions !== 1 && (
              <Badge variant="muted" className="ml-2">
                × {entry.portions}
              </Badge>
            )}
          </div>
        ) : (
          <div className="break-words text-sm font-semibold">
            {entry.items.map((it) => it.product.name).join(", ")}
          </div>
        )}
        <div className="text-xs text-muted-foreground mt-0.5 tabular-nums">
          {formatNumber(entry.totals.macros.calories, 0)} kcal · B{" "}
          {formatNumber(entry.totals.macros.protein, 1)}g · T {formatNumber(entry.totals.macros.fat, 1)}g · W{" "}
          {formatNumber(entry.totals.macros.carbs, 1)}g
        </div>
        {entry.items.length>1 && !entry.meal ? (
          <details className="mt-1 text-xs text-muted-foreground">
            <summary className="cursor-pointer select-none py-1">Składniki</summary>
            <QuickEntry entry={entry}/>
          </details>
        ) : <QuickEntry entry={entry} />}
      </div>
      <div className="text-right flex flex-col items-end gap-1">
        {entry.totals.cost !== null && (
          <div className="text-sm font-medium tabular-nums">{formatPLN(entry.totals.cost)}</div>
        )}
        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            className="min-h-11 min-w-11 text-muted-foreground"
            title="Edytuj wpis"
            aria-label="Edytuj wpis"
            onClick={onEdit}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
            title="Usuń wpis"
            aria-label="Usuń wpis"
            onClick={onRemove}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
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
