import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  GripVertical,
  ShoppingCart,
  Star,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { diaryApi, getErrorMessage, mealsApi, type DiaryEntry, type Meal } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import {
  cn,
  endOfWeekISO,
  formatDateHuman,
  formatNumber,
  formatPLN,
  shiftDay,
  shortDate,
  shortWeekday,
  startOfWeekISO,
  todayISO,
} from "@/lib/utils";

import { MEAL_SLOT_IDS, type MealSlotId } from "@/lib/mealSlots";

type SlotLabel = MealSlotId;

interface PaletteDragData {
  source: "palette";
  meal: Meal;
}
interface EntryDragData {
  source: "entry";
  entry: DiaryEntry;
}
type DragData = PaletteDragData | EntryDragData;

interface DropData {
  date: string;
  mealLabel: SlotLabel;
}

export function PlannerPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const today = todayISO();
  const [weekStart, setWeekStart] = useState(() => startOfWeekISO(today));
  const weekEnd = endOfWeekISO(weekStart);
  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => shiftDay(weekStart, i)),
    [weekStart],
  );

  const favoritesQ = useQuery({
    queryKey: ["meals", { favorite: true }],
    queryFn: () => mealsApi.list({ favorite: true }),
  });

  const dayQueries = useQueries({
    queries: weekDates.map((d) => ({
      queryKey: ["diary", d],
      queryFn: () => diaryApi.get(d),
    })),
  });

  const [activeDrag, setActiveDrag] = useState<DragData | null>(null);
  const [copySource, setCopySource] = useState<string | null>(null);

  const addEntry = useMutation({
    mutationFn: (vars: { date: string; mealLabel: SlotLabel; mealId: number }) =>
      diaryApi.add({
        date: vars.date,
        mealLabel: vars.mealLabel,
        mealId: vars.mealId,
        portions: 1,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["diary"] });
      qc.invalidateQueries({ queryKey: ["budget"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const moveEntry = useMutation({
    mutationFn: (vars: { id: number; date: string; mealLabel: SlotLabel }) =>
      diaryApi.update(vars.id, { date: vars.date, mealLabel: vars.mealLabel }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["diary"] });
      qc.invalidateQueries({ queryKey: ["budget"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const removeEntry = useMutation({
    mutationFn: (id: number) => diaryApi.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["diary"] });
      qc.invalidateQueries({ queryKey: ["budget"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  const copyDayMutation = useMutation({
    mutationFn: (vars: { fromDate: string; toDate: string }) =>
      diaryApi.copy({ fromDate: vars.fromDate, toDate: vars.toDate }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["diary"] });
      qc.invalidateQueries({ queryKey: ["budget"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      toast({ title: `Skopiowano ${data.copied} wpisów` });
      setCopySource(null);
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const handleDragStart = (e: DragStartEvent) => {
    const data = e.active.data.current as DragData | undefined;
    if (data) setActiveDrag(data);
  };

  const handleDragEnd = (e: DragEndEvent) => {
    setActiveDrag(null);
    const over = e.over;
    const data = e.active.data.current as DragData | undefined;
    if (!over || !data) return;
    const target = over.data.current as DropData | undefined;
    if (!target) return;
    if (data.source === "palette") {
      addEntry.mutate({ date: target.date, mealLabel: target.mealLabel, mealId: data.meal.id });
    } else if (data.source === "entry") {
      if (data.entry.date.slice(0, 10) === target.date && data.entry.mealLabel === target.mealLabel) {
        return;
      }
      moveEntry.mutate({ id: data.entry.id, date: target.date, mealLabel: target.mealLabel });
    }
  };

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <PageHeader
        title="Planer tygodnia"
        description="Przeciągaj ulubione posiłki na dni tygodnia, kopiuj dzień, generuj listę zakupów."
        actions={
          <>
            <Button variant="outline" onClick={() => setWeekStart(startOfWeekISO(today))}>
              Ten tydzień
            </Button>
            <Button asChild>
              <Link to={`/shopping-list?from=${weekStart}&to=${weekEnd}`}>
                <ShoppingCart className="h-4 w-4" /> Lista zakupów
              </Link>
            </Button>
          </>
        }
      />

      <Card className="p-4 mb-5 flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setWeekStart(shiftDay(weekStart, -7))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="text-sm font-medium min-w-[240px] text-center">
            {formatDateHuman(weekStart).split(",")[1]?.trim()} – {formatDateHuman(weekEnd).split(",")[1]?.trim()}
          </div>
          <Button variant="outline" size="icon" onClick={() => setWeekStart(shiftDay(weekStart, 7))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Przeciągnij posiłek z lewego panelu na slot dnia. Wpisy można też przesuwać między slotami.
        </p>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5">
        <aside className="space-y-3 lg:sticky lg:top-4 self-start">
          <Card>
            <CardContent className="p-3">
              <div className="flex items-center gap-2 mb-3">
                <Star className="h-4 w-4 text-yellow-500" />
                <span className="text-sm font-semibold">Ulubione posiłki</span>
              </div>
              {favoritesQ.isLoading ? (
                <div className="text-xs text-muted-foreground">Ładowanie…</div>
              ) : !favoritesQ.data || favoritesQ.data.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Brak ulubionych. Oznacz posiłki gwiazdką w zakładce Posiłki.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-[600px] overflow-y-auto">
                  {favoritesQ.data.map((meal) => (
                    <PaletteMealCard key={meal.id} meal={meal} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          {(!favoritesQ.data || favoritesQ.data.length === 0) && (
            <EmptyState
              title="Wskazówka"
              description="Bez ulubionych nie możesz przeciągać. Otwórz Posiłki i kliknij gwiazdkę."
              className="text-xs p-4"
            />
          )}
        </aside>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-7 gap-3">
          {weekDates.map((d, idx) => {
            const dq = dayQueries[idx];
            const entries = dq.data?.entries ?? [];
            return (
              <DayColumn
                key={d}
                date={d}
                isToday={d === today}
                entries={entries}
                isCopying={copySource === d}
                copySource={copySource}
                onCopyClick={() => {
                  if (copySource && copySource !== d) {
                    copyDayMutation.mutate({ fromDate: copySource, toDate: d });
                  } else if (copySource === d) {
                    setCopySource(null);
                  } else {
                    setCopySource(d);
                  }
                }}
                onRemove={(id) => removeEntry.mutate(id)}
              />
            );
          })}
        </div>
      </div>

      <DragOverlay>
        {activeDrag && (
          <div className="rounded-md border border-primary bg-primary/15 px-3 py-2 text-xs font-medium shadow-lg pointer-events-none">
            {activeDrag.source === "palette"
              ? activeDrag.meal.name
              : activeDrag.entry.meal?.name ?? "Wpis ad-hoc"}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function PaletteMealCard({ meal }: { meal: Meal }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `palette-${meal.id}`,
    data: { source: "palette", meal } satisfies PaletteDragData,
  });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={cn(
        "rounded-md border border-border bg-card px-2.5 py-2 cursor-grab active:cursor-grabbing text-xs",
        "hover:border-primary/60 hover:bg-accent transition-colors",
        isDragging && "opacity-50",
      )}
    >
      <div className="flex items-center gap-1.5">
        <GripVertical className="h-3 w-3 text-muted-foreground shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="font-medium truncate">{meal.name}</div>
          <div className="text-[10px] text-muted-foreground">
            {formatNumber(meal.perPortion.macros.calories, 0)} kcal · {meal.perPortion.cost !== null ? formatPLN(meal.perPortion.cost) : "—"}
          </div>
        </div>
      </div>
    </div>
  );
}

function DayColumn({
  date,
  isToday,
  entries,
  isCopying,
  copySource,
  onCopyClick,
  onRemove,
}: {
  date: string;
  isToday: boolean;
  entries: DiaryEntry[];
  isCopying: boolean;
  copySource: string | null;
  onCopyClick: () => void;
  onRemove: (id: number) => void;
}) {
  const dayTotal = entries.reduce(
    (acc, e) => {
      acc.calories += e.totals.macros.calories;
      if (e.totals.cost !== null && acc.cost !== null) acc.cost += e.totals.cost;
      else if (e.totals.cost === null) acc.cost = null;
      return acc;
    },
    { calories: 0, cost: 0 as number | null },
  );

  return (
    <Card className={cn("flex flex-col", isToday && "ring-2 ring-primary/40")}>
      <div className="p-3 border-b border-border flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide">
            {shortWeekday(date)} <span className="text-muted-foreground font-normal">· {shortDate(date)}</span>
          </div>
          <div className="text-[10px] text-muted-foreground tabular-nums">
            {formatNumber(dayTotal.calories, 0)} kcal
            {dayTotal.cost !== null && ` · ${formatPLN(dayTotal.cost)}`}
          </div>
        </div>
        <Button
          variant={isCopying ? "default" : "ghost"}
          size="icon"
          className="h-7 w-7"
          onClick={onCopyClick}
          title={
            copySource && !isCopying
              ? `Wklej tu zawartość z ${copySource}`
              : isCopying
                ? "Anuluj kopiowanie"
                : "Skopiuj ten dzień"
          }
        >
          <Copy className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="flex-1 flex flex-col gap-1.5 p-2">
        {MEAL_SLOT_IDS.map((slot) => {
          const slotEntries = entries.filter((e) => e.mealLabel === slot);
          return (
            <SlotDropzone key={slot} date={date} mealLabel={slot} entries={slotEntries} onRemove={onRemove} />
          );
        })}
      </div>
    </Card>
  );
}

function SlotDropzone({
  date,
  mealLabel,
  entries,
  onRemove,
}: {
  date: string;
  mealLabel: SlotLabel;
  entries: DiaryEntry[];
  onRemove: (id: number) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `slot-${date}-${mealLabel}`,
    data: { date, mealLabel } satisfies DropData,
  });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-md border border-dashed border-border min-h-[56px] p-1.5 transition-colors",
        isOver && "border-primary bg-primary/10",
        entries.length > 0 && "border-solid bg-muted/30",
      )}
    >
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1 px-1">
        {mealLabel}
      </div>
      {entries.length === 0 ? (
        <div className="text-[10px] text-muted-foreground/60 px-1 italic">— upuść posiłek —</div>
      ) : (
        <div className="space-y-1">
          {entries.map((e) => (
            <PlannerEntryCard key={e.id} entry={e} onRemove={() => onRemove(e.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

function PlannerEntryCard({ entry, onRemove }: { entry: DiaryEntry; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `entry-${entry.id}`,
    data: { source: "entry", entry } satisfies EntryDragData,
  });
  const name = entry.meal?.name ?? entry.items.map((it) => it.product.name).join(", ");
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-md border border-border bg-card px-2 py-1.5 text-xs group relative",
        isDragging && "opacity-50",
      )}
    >
      <div className="flex items-center gap-1.5">
        <span
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing -ml-1"
        >
          <GripVertical className="h-3 w-3 text-muted-foreground" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-medium truncate text-[11px]">
            {name}
            {entry.portions !== 1 && (
              <Badge variant="muted" className="ml-1 text-[9px] px-1 py-0">
                ×{entry.portions}
              </Badge>
            )}
          </div>
          <div className="text-[9px] text-muted-foreground tabular-nums">
            {formatNumber(entry.totals.macros.calories, 0)} kcal
            {entry.totals.cost !== null && ` · ${formatPLN(entry.totals.cost)}`}
          </div>
        </div>
        <button
          onClick={onRemove}
          className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive p-0.5"
          title="Usuń"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
