import { useDiaryActions } from "./QuickEntry";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Copy, Loader2 } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { diaryApi, getErrorMessage, type DiaryEntry } from "@/lib/api";
import { MEAL_SLOT_IDS } from "@/lib/mealSlots";
import { formatNumber, formatPLN, shiftDay } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

interface CopyFromDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Bieżąca data docelowa (z DiaryPage). */
  targetDate: string;
  /** Jeśli ustawione — skopiowane wpisy trafią do tego slotu w `targetDate`; inaczej zachowają oryginalny slot. */
  defaultTargetMealLabel?: string | null;
}

export function CopyFromDialog({
  open,
  onOpenChange,
  targetDate,
  defaultTargetMealLabel,
}: CopyFromDialogProps) {
  const {undoable}=useDiaryActions();
  const { toast } = useToast();
  const [fromDate, setFromDate] = useState<string>(() => shiftDay(targetDate, -1));
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [keepOriginalSlot, setKeepOriginalSlot] = useState<boolean>(!defaultTargetMealLabel);
  const [targetSlot, setTargetSlot] = useState<string>(defaultTargetMealLabel ?? "Śniadanie");

  useEffect(() => {
    if (!open) return;
    setFromDate(shiftDay(targetDate, -1));
    setSelectedIds(new Set());
    if (defaultTargetMealLabel) {
      setKeepOriginalSlot(false);
      setTargetSlot(defaultTargetMealLabel);
    } else {
      setKeepOriginalSlot(true);
      setTargetSlot("Śniadanie");
    }
  }, [open, targetDate, defaultTargetMealLabel]);

  const sourceQ = useQuery({
    queryKey: ["diary", fromDate],
    queryFn: () => diaryApi.get(fromDate),
    enabled: open && Boolean(fromDate),
  });

  const grouped = useMemo(() => {
    const entries = sourceQ.data?.entries ?? [];
    const map = new Map<string, DiaryEntry[]>();
    for (const slot of MEAL_SLOT_IDS) map.set(slot, []);
    map.set("(brak slotu)", []);
    for (const e of entries) {
      const key = e.mealLabel && MEAL_SLOT_IDS.includes(e.mealLabel as (typeof MEAL_SLOT_IDS)[number])
        ? e.mealLabel
        : "(brak slotu)";
      map.set(key, [...(map.get(key) ?? []), e]);
    }
    return map;
  }, [sourceQ.data]);

  const allSourceEntries = sourceQ.data?.entries ?? [];
  const allSelected = allSourceEntries.length > 0 && allSourceEntries.every((e) => selectedIds.has(e.id));

  const toggleEntry = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSlot = (entries: DiaryEntry[]) => {
    const ids = entries.map((e) => e.id);
    const allOn = ids.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOn) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  };

  const toggleAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(allSourceEntries.map((e) => e.id)));
  };

  const copyM = useMutation({
    mutationFn: () =>
      diaryApi.copy({
        fromDate,
        toDate: targetDate,
        entryIds: Array.from(selectedIds),
        targetMealLabel: keepOriginalSlot ? undefined : targetSlot,
      }),
    onSuccess: (data) => {
      if (data.copied) undoable("Skopiowano do "+targetDate,()=>diaryApi.undoAdd(data.entries.map(e=>e.id)));
      onOpenChange(false);
    },
    onError: (err) =>
      toast({ title: "Błąd kopiowania", description: getErrorMessage(err), variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Copy className="h-5 w-5 text-primary" /> Kopiuj wpisy z innego dnia
          </DialogTitle>
          <DialogDescription>
            Wybierz datę źródłową, zaznacz wpisy i ewentualnie zmień docelowy slot w bieżącym dniu ({targetDate}).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="copy-from-date">Data źródłowa</Label>
              <div className="flex gap-2">
                <Input
                  id="copy-from-date"
                  type="date"
                  value={fromDate}
                  onChange={(e) => e.target.value && setFromDate(e.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFromDate(shiftDay(targetDate, -1))}
                >
                  Wczoraj
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFromDate(shiftDay(targetDate, -7))}
                >
                  -7 dni
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Slot docelowy w {targetDate}</Label>
              <div className="flex flex-col gap-1.5">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    checked={keepOriginalSlot}
                    onChange={() => setKeepOriginalSlot(true)}
                  />
                  <span>Zachowaj oryginalne sloty</span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    checked={!keepOriginalSlot}
                    onChange={() => setKeepOriginalSlot(false)}
                  />
                  <span>Wszystko do:</span>
                  <select
                    className="rounded-md border border-input bg-background px-2 py-1 text-sm disabled:opacity-50"
                    disabled={keepOriginalSlot}
                    value={targetSlot}
                    onChange={(e) => setTargetSlot(e.target.value)}
                  >
                    {MEAL_SLOT_IDS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </div>

          {fromDate === targetDate && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              Wybierasz tę samą datę co docelowa — kopiowanie utworzy duplikaty.
            </div>
          )}

          <div className="rounded-lg border border-border">
            <div className="flex items-center justify-between border-b border-border px-3 py-2">
              <div className="text-sm font-medium">
                {sourceQ.isLoading
                  ? "Ładowanie wpisów…"
                  : allSourceEntries.length === 0
                    ? `Brak wpisów w dniu ${fromDate}`
                    : `Wpisy z ${fromDate} (${allSourceEntries.length})`}
              </div>
              {allSourceEntries.length > 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={toggleAll}>
                  {allSelected ? "Odznacz wszystko" : "Zaznacz wszystko"}
                </Button>
              )}
            </div>

            <div className="divide-y divide-border max-h-[40vh] overflow-y-auto">
              {Array.from(grouped.entries())
                .filter(([, list]) => list.length > 0)
                .map(([slotKey, list]) => {
                  const allSlotOn = list.every((e) => selectedIds.has(e.id));
                  return (
                    <div key={slotKey} className="p-2.5">
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {slotKey}
                        </div>
                        <button
                          type="button"
                          className="text-xs text-primary hover:underline"
                          onClick={() => toggleSlot(list)}
                        >
                          {allSlotOn ? "Odznacz slot" : "Zaznacz slot"}
                        </button>
                      </div>
                      <ul className="space-y-1.5">
                        {list.map((entry) => {
                          const checked = selectedIds.has(entry.id);
                          const title = entry.meal
                            ? `${entry.meal.name}${entry.portions !== 1 ? ` × ${formatNumber(entry.portions, 2)}` : ""}`
                            : entry.items.map((it) => it.product.name).join(", ");
                          return (
                            <li
                              key={entry.id}
                              className="flex items-start gap-2 rounded-md border border-border bg-card/50 px-2.5 py-2"
                            >
                              <input
                                type="checkbox"
                                className="mt-1"
                                checked={checked}
                                onChange={() => toggleEntry(entry.id)}
                              />
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium truncate">{title}</div>
                                <div className="text-xs text-muted-foreground tabular-nums">
                                  {formatNumber(entry.totals.macros.calories, 0)} kcal · B{" "}
                                  {formatNumber(entry.totals.macros.protein, 1)}g · T{" "}
                                  {formatNumber(entry.totals.macros.fat, 1)}g · W{" "}
                                  {formatNumber(entry.totals.macros.carbs, 1)}g
                                  {entry.totals.cost !== null && ` · ${formatPLN(entry.totals.cost)}`}
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Anuluj
          </Button>
          <Button
            type="button"
            onClick={() => copyM.mutate()}
            disabled={selectedIds.size === 0 || copyM.isPending}
          >
            {copyM.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Kopiuję…
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" /> Skopiuj {selectedIds.size > 0 ? `(${selectedIds.size})` : ""}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
