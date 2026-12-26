import { PlanAssistant } from "@/components/meals/PlanAssistant";
import { useDiaryActions } from "@/components/diary/QuickEntry";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { ChevronLeft, ChevronRight, Copy, GripVertical, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { AddEntryDialog } from "@/components/diary/AddEntryDialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DishImage, useDishPhoto } from "@/components/meals/DishPhoto";
import { slotDish } from "@/lib/dishes";
import { profileApi, diaryApi, getErrorMessage, type DiaryDay, type DiaryEntry } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { aggregateKnownCosts, MEAL_SLOT_IDS, slotTotals, type MealSlotId } from "@/lib/mealSlots";
import { cn, formatDateHuman, formatNumber, formatPLN, shiftDay, shortDate, shortWeekday, startOfWeekISO, todayISO } from "@/lib/utils";

interface DropData {
  date: string;
  mealLabel?: MealSlotId;
}

interface CopyRequest {
  fromDate: string;
  toDate: string;
  slot?: { label: MealSlotId; targetLabel: MealSlotId; entryIds: number[] };
}

const entryName = (entry: DiaryEntry) =>
  entry.meal?.name ?? (entry.items.map((item) => item.product.name).join(", ") || "Wpis bez nazwy");

export function PlannerPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const today = todayISO();
  const [params, setParams] = useSearchParams();
  const selected = params.get("date") ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(selected) && Number.isFinite(Date.parse(selected)) ? selected : today;
  const setDate = (nextDate: string) => setParams(nextDate === today ? {} : {date:nextDate}, {replace:true});
  const [addSlot, setAddSlot] = useState<MealSlotId | null>(null);
  const [copyRequest, setCopyRequest] = useState<CopyRequest | null>(null);
  const [activeEntry, setActiveEntry] = useState<DiaryEntry | null>(null);
  const weekStrip = useRef<HTMLDivElement>(null);

  const weekStart = startOfWeekISO(date);
  const weekEnd = shiftDay(weekStart, 6);
  const weekStartYear = weekStart.slice(0, 4);
  const weekEndYear = weekEnd.slice(0, 4);
  const weekDates = Array.from({ length: 7 }, (_, index) => shiftDay(weekStart, index));
  const profile = useQuery({ queryKey: ["profile"], queryFn: profileApi.get });
  const weekQ = useQuery({
    queryKey: ["diary", "week", weekStart],
    queryFn: () => diaryApi.week(weekStart),
  });
  const selectedDay = weekQ.data?.days.find((day) => day.date === date);
  const entries = selectedDay?.entries ?? [];
  const otherEntries = entries.filter((entry) => !MEAL_SLOT_IDS.some((slot) => slot === entry.mealLabel));

  useEffect(() => {
    const strip = weekStrip.current;
    const selected = strip?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!strip || !selected || strip.scrollWidth <= strip.clientWidth) return;
    if (selected.offsetLeft < strip.scrollLeft || selected.offsetLeft + selected.offsetWidth > strip.scrollLeft + strip.clientWidth) {
      strip.scrollLeft = selected.offsetLeft - (strip.clientWidth - selected.offsetWidth) / 2;
    }
  }, [date]);

  const refreshDiary = () => Promise.all([
    qc.invalidateQueries({ queryKey: ["diary"] }),
    qc.invalidateQueries({ queryKey: ["budget"] }),
    qc.invalidateQueries({ queryKey: ["pantry"] }),
    qc.invalidateQueries({ queryKey: ["shopping-preview"] }),
    qc.invalidateQueries({ queryKey: ["stats"] }),
  ]);

  const moveEntry = useMutation({
    mutationFn: ({ id, date, mealLabel }: { id: number; date: string; mealLabel?: MealSlotId }) =>
      diaryApi.update(id, { date, mealLabel }),
    onMutate:({id})=>entries.find(e=>e.id===id),
    onSuccess: (_, {id},old)=>{
      if(!old) return refreshDiary();
      undoable("Przeniesiono wpis",async()=>{
        const restored=await diaryApi.update(id,{date:old.date.slice(0,10),mealLabel:old.mealLabel});
        if(old.stockUsed&&!restored.stockUsed)await diaryApi.stock(id,true);
      });
    },
    onError: (err) => toast({ title: "Nie udało się przenieść wpisu", description: getErrorMessage(err), variant: "destructive" }),
  });

  const {remove:removeEntry,undoable}=useDiaryActions();

  const copyEntries = useMutation({
    mutationFn: ({ fromDate, toDate, slot }: CopyRequest) =>
      diaryApi.copy({ fromDate, toDate, entryIds: slot?.entryIds, targetMealLabel: slot?.targetLabel }),
    onSuccess: (data, { slot, toDate }) => {
      if (data.copied === 0) {
        toast({ title: "Brak wpisów do skopiowania", variant: "destructive" });
        return refreshDiary();
      }
      setCopyRequest(null);
      setDate(toDate);
      undoable(slot?"Skopiowano posiłek":"Skopiowano dzień",()=>diaryApi.undoAdd(data.entries.map(e=>e.id)));
    },
    onError: (err) => toast({ title: "Nie udało się skopiować wpisów", description: getErrorMessage(err), variant: "destructive" }),
  });

  const canCopy = Boolean(copyRequest?.toDate && (copyRequest.slot || copyRequest.fromDate !== copyRequest.toDate));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveEntry(null);
    const entry = active.data.current?.entry as DiaryEntry | undefined;
    const target = over?.data.current as DropData | undefined;
    if (!entry || !target || moveEntry.isPending) return;
    if (entry.date.slice(0, 10) === target.date && (!target.mealLabel || entry.mealLabel === target.mealLabel)) return;
    moveEntry.mutate({ id: entry.id, ...target });
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={(args) => args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args)}
      onDragStart={({ active }) => setActiveEntry(active.data.current?.entry ?? null)}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveEntry(null)}
    >
      <PageHeader
        title="Planer tygodnia"
        actions={(
          <>
            <PlanAssistant date={date} mode="week"/>
            <Button variant="outline" onClick={() => setDate(today)}>Ten tydzień</Button>
            <Button asChild>
              <Link to={`/shopping-list?from=${weekStart}&to=${weekEnd}`}>
                <ShoppingCart className="h-4 w-4" /> Lista zakupów
              </Link>
            </Button>
          </>
        )}
      />

      <Card className="mb-6 space-y-3 p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2 sm:justify-center sm:gap-4">
          <Button variant="outline" size="icon" aria-label="Poprzedni tydzień" onClick={() => setDate(shiftDay(date, -7))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <p className="text-center text-sm font-medium tabular-nums">
            {shortDate(weekStart)}{weekStartYear !== weekEndYear && ` ${weekStartYear}`} - {shortDate(weekEnd)} {weekEndYear}
          </p>
          <Button variant="outline" size="icon" aria-label="Następny tydzień" onClick={() => setDate(shiftDay(date, 7))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div ref={weekStrip} role="group" aria-label="Dni tygodnia" className="relative flex gap-2 overflow-x-auto px-1 pb-2 pt-1">
          {weekDates.map((day) => (
            <WeekDay
              key={day}
              date={day}
              goal={profile.data?.calorieGoal}
              data={weekQ.data?.days.find((item) => item.date === day)}
              today={day === today}
              selected={date === day}
              onSelect={() => setDate(day)}
            />
          ))}
        </div>
      </Card>

      <section aria-labelledby="planner-day">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="planner-day" className="text-lg font-semibold first-letter:uppercase sm:text-xl">{formatDateHuman(date)}</h2>
          <Button variant="outline" disabled={entries.length === 0 || copyEntries.isPending} onClick={() => setCopyRequest({ fromDate: date, toDate: shiftDay(date, 1) })}>
            <Copy className="h-4 w-4" /> Kopiuj dzień na…
          </Button>
        </div>

        {weekQ.isError ? (
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p role="alert" className="text-sm">Nie udało się wczytać planu tygodnia.</p>
            <Button variant="outline" onClick={() => weekQ.refetch()}>Spróbuj ponownie</Button>
          </Card>
        ) : weekQ.isPending ? (
          <p role="status" className="text-sm text-muted-foreground">Ładowanie planu…</p>
        ) : (
          <div className="grid items-start gap-3 lg:grid-cols-2">
            {MEAL_SLOT_IDS.map((slot) => (
              <SlotDropzone
                key={slot}
                date={date}
                mealLabel={slot}
                entries={entries.filter((entry) => entry.mealLabel === slot)}
                onAdd={() => setAddSlot(slot)}
                onCopy={(entryIds) => setCopyRequest({ fromDate: date, toDate: today, slot: { label: slot, targetLabel: slot, entryIds } })}
                onRemove={removeEntry.mutate}
              />
            ))}
            {otherEntries.length > 0 && (
              <Card className="space-y-2 p-3">
                <h3 className="text-sm font-semibold">Pozostałe wpisy</h3>
                <SlotSummary entries={otherEntries} />
                {otherEntries.map((entry) => <PlannerEntryCard key={entry.id} entry={entry} onRemove={() => removeEntry.mutate(entry.id)} />)}
              </Card>
            )}
          </div>
        )}
      </section>

      <AddEntryDialog open={addSlot !== null} onOpenChange={(open) => { if (!open) setAddSlot(null); }} date={date} mealLabel={addSlot ?? MEAL_SLOT_IDS[0]} />

      <Dialog open={copyRequest !== null} onOpenChange={(open) => { if (!open && !copyEntries.isPending) setCopyRequest(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{copyRequest?.slot ? `Kopiuj posiłek: ${copyRequest.slot.label}` : "Kopiuj dzień na…"}</DialogTitle>
            <DialogDescription>
              {copyRequest?.slot
                ? `Wybierz dzień i sekcję, do których dopisać wpisy z sekcji „${copyRequest.slot.label}”.`
                : `Wpisy z ${shortDate(copyRequest?.fromDate ?? date)} zostaną dopisane do wybranego dnia.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="planner-copy-date">Data docelowa</Label>
            <Input
              id="planner-copy-date"
              type="date"
              value={copyRequest?.toDate ?? ""}
              onChange={(event) => {
                const toDate = event.target.value;
                setCopyRequest((current) => current && { ...current, toDate });
              }}
              disabled={copyEntries.isPending}
            />
          </div>
          {copyRequest?.slot && (
            <div className="space-y-1.5">
              <Label htmlFor="planner-copy-slot">Sekcja docelowa</Label>
              <select
                id="planner-copy-slot"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                value={copyRequest.slot.targetLabel}
                disabled={copyEntries.isPending}
                onChange={(event) => {
                  const targetLabel = event.target.value as MealSlotId;
                  setCopyRequest((current) => current?.slot ? { ...current, slot: { ...current.slot, targetLabel } } : current);
                }}
              >
                {MEAL_SLOT_IDS.map((slot) => <option key={slot} value={slot}>{slot}</option>)}
              </select>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={copyEntries.isPending} onClick={() => setCopyRequest(null)}>Anuluj</Button>
            <Button disabled={!canCopy || copyEntries.isPending} onClick={() => { if (copyRequest && canCopy) copyEntries.mutate(copyRequest); }}>
              {copyEntries.isPending ? "Kopiowanie…" : copyRequest?.slot ? "Kopiuj posiłek" : "Kopiuj wpisy"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DragOverlay dropAnimation={null}>
        {activeEntry && <div className="drag-meal max-w-72 rounded-md border border-primary bg-card px-3 py-2 text-sm shadow-lg">{entryName(activeEntry)}</div>}
      </DragOverlay>
    </DndContext>
  );
}

function WeekDay({ date, data, today, selected, onSelect, goal }: {
  goal?: number | null;
  date: string;
  data?: DiaryDay;
  today: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `day-${date}`,
    data: { date } satisfies DropData,
  });
  const totals = data?.totals;

  return (
    <button
      type="button"
      ref={setNodeRef}
      aria-pressed={selected}
      aria-current={today ? "date" : undefined}
      onClick={onSelect}
      className={cn(
        "min-w-24 flex-1 rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected || isOver ? "border-primary bg-primary/10" : "border-border bg-background/40 hover:bg-accent",
      )}
    >
      <span className="flex flex-wrap items-baseline gap-x-1.5">
        <span className={cn("text-sm font-semibold", (today || selected) && "text-primary")}>{shortWeekday(date)}</span>
        <span className="text-xs tabular-nums text-muted-foreground">{shortDate(date)}</span>
      </span>
      {totals && (
        <span className="mt-1 block text-xs tabular-nums text-muted-foreground">
          <span className="block whitespace-nowrap">{formatNumber(totals.macros.calories, 0)} kcal</span>
          {goal && goal > 0 && <span className="my-1.5 block h-1 overflow-hidden rounded-full bg-muted">
            <span className={cn("block h-full rounded-full", totals.macros.calories > goal ? "bg-macro-fat" : "bg-primary")}
              style={{ width: Math.min(100, totals.macros.calories / goal * 100) + "%" }} />
          </span>}
          <span className="block whitespace-nowrap">{totals.cost === null ? "Brak wyceny" : formatPLN(totals.cost)}</span>
        </span>
      )}
    </button>
  );
}

function SlotDropzone({ date, mealLabel, entries, onAdd, onCopy, onRemove }: {
  date: string;
  mealLabel: MealSlotId;
  entries: DiaryEntry[];
  onAdd: () => void;
  onCopy: (entryIds: number[]) => void;
  onRemove: (id: number) => void;
}) {
  const match = slotDish(entries);
  const { visible, photo } = useDishPhoto(match.key, match.dish);
  const { setNodeRef, isOver } = useDroppable({
    id: `slot-${date}-${mealLabel}`,
    data: { date, mealLabel } satisfies DropData,
  });

  return (
    <section
      ref={setNodeRef}
      aria-label={mealLabel}
      className={cn("rounded-lg border border-border bg-card p-3 transition-colors sm:p-4", isOver && "border-primary bg-primary/10")}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1 sm:gap-2">
          {entries.length > 0 && visible && <DishImage dish={photo} className="size-10 shrink-0 rounded-xl sm:size-14" />}
          <h3 className="text-sm font-bold sm:text-base">{mealLabel}</h3>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0 text-muted-foreground"
            disabled={entries.length === 0}
            onClick={() => onCopy(entries.map((entry) => entry.id))}
            title="Kopiuj posiłek"
            aria-label={`Kopiuj posiłek: ${mealLabel}`}
          >
            <Copy className="h-4 w-4" />
          </Button>
        </div>
        <Button size="sm" variant="outline" className="min-h-11 shrink-0" aria-label={`Dodaj do: ${mealLabel}`} onClick={onAdd}>
          <Plus className="h-4 w-4" /> Dodaj
        </Button>
      </div>
      {entries.length > 0 && (
        <>
          <SlotSummary entries={entries} />
          <div className="divide-y divide-border">
            {entries.map((entry) => <PlannerEntryCard key={entry.id} entry={entry} onRemove={() => onRemove(entry.id)} />)}
          </div>
        </>
      )}
    </section>
  );
}

function SlotSummary({ entries }: { entries: DiaryEntry[] }) {
  const macros = slotTotals(entries);
  const cost = aggregateKnownCosts(entries).display;
  return (
    <div className="mb-1 mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl bg-muted/60 px-3 py-2.5 text-xs font-semibold tabular-nums">
      <span className="whitespace-nowrap">
        Razem <strong className="ml-1 text-macro-calories">{formatNumber(macros.calories, 0)} kcal</strong>
      </span>
      <span className="whitespace-nowrap sm:order-last">{cost ?? "Brak wyceny"}</span>
      <div className="flex basis-full flex-wrap justify-between gap-x-3 gap-y-1 sm:basis-auto">
        <span className="text-macro-protein" title="Białko">B {formatNumber(macros.protein)} g</span>
        <span className="text-macro-fat" title="Tłuszcz">T {formatNumber(macros.fat)} g</span>
        <span className="text-macro-carbs" title="Węglowodany">W {formatNumber(macros.carbs)} g</span>
      </div>
    </div>
  );
}

function PlannerEntryCard({ entry, onRemove }: { entry: DiaryEntry; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: `entry-${entry.id}`,
    data: { entry },
  });
  const name = entryName(entry);
  return (
    <div ref={setNodeRef} className={cn("meal-arrival flex items-center gap-1 py-2 sm:gap-2", isDragging && "opacity-50")}>
      <Button ref={setActivatorNodeRef} {...attributes} {...listeners} type="button" variant="ghost" size="icon" className="touch-none cursor-grab text-muted-foreground active:cursor-grabbing" aria-label={`Przenieś wpis: ${name}`}>
        <GripVertical className="h-4 w-4" />
      </Button>
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-medium">{name}</p>
        <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
          {entry.meal && <>Porcje: {formatNumber(entry.portions, 2)} · </>}
          {formatNumber(entry.totals.macros.calories, 0)} kcal
          {entry.totals.cost !== null && ` · ${formatPLN(entry.totals.cost)}`}
        </p>
      </div>
      <Button type="button" variant="ghost" size="icon" className="shrink-0 text-muted-foreground hover:text-destructive" onClick={onRemove} aria-label={`Usuń wpis z planera: ${name}`}>
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}
