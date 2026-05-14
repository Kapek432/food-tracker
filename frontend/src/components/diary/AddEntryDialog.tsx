import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { diaryApi, mealsApi, productsApi, getErrorMessage, type Product, type Meal, type DiaryEntry } from "@/lib/api";
import { ProductPicker } from "@/components/products/ProductPicker";
import { useToast } from "@/components/ui/toast";
import { formatNumber, formatPLN } from "@/lib/utils";

interface AddEntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: string;
  mealLabel: string;
  /** Ustawione przy edycji istniejącego wpisu (ad-hoc lub posiłek z bazy). */
  editEntry?: DiaryEntry | null;
}

type Mode = "meal" | "products";

export function AddEntryDialog({ open, onOpenChange, date, mealLabel, editEntry = null }: AddEntryDialogProps) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [mode, setMode] = useState<Mode>("meal");
  const [selectedMealId, setSelectedMealId] = useState<number | null>(null);
  const [portions, setPortions] = useState(1);
  const [addAs, setAddAs] = useState<"whole" | "ingredients">("whole");
  const [items, setItems] = useState<{ product: Product; grams: number }[]>([]);
  const hydratedEditId = useRef<number | null>(null);

  const mealsQ = useQuery({ queryKey: ["meals"], queryFn: () => mealsApi.list() });
  const productsQ = useQuery({
    queryKey: ["products"],
    queryFn: () => productsApi.list(),
    enabled: open && (mode === "products" || (!!editEntry && editEntry.items.length > 0)),
  });

  useEffect(() => {
    if (!open) {
      hydratedEditId.current = null;
      return;
    }
    if (!editEntry) {
      setMode("meal");
      setSelectedMealId(null);
      setPortions(1);
      setAddAs("whole");
      setItems([]);
      return;
    }
    if (editEntry.meal && editEntry.items.length === 0) {
      setMode("meal");
      setSelectedMealId(editEntry.meal.id);
      setPortions(editEntry.portions);
      setAddAs("whole");
      setItems([]);
    } else {
      setMode("products");
      setSelectedMealId(null);
      setPortions(1);
      setAddAs("whole");
      setItems([]);
    }
  }, [open, editEntry?.id]);

  useEffect(() => {
    if (!open || !editEntry || editEntry.items.length === 0 || !productsQ.data) return;
    if (hydratedEditId.current === editEntry.id) return;
    const mapped: { product: Product; grams: number }[] = [];
    for (const it of editEntry.items) {
      const p = productsQ.data.find((x) => x.id === it.productId);
      if (!p) {
        toast({
          title: "Nie można wczytać wpisu",
          description: `Brak produktu w bazie (id ${it.productId}).`,
          variant: "destructive",
        });
        onOpenChange(false);
        return;
      }
      mapped.push({ product: p, grams: it.grams });
    }
    setItems(mapped);
    hydratedEditId.current = editEntry.id;
  }, [open, editEntry, productsQ.data, toast, onOpenChange]);

  useEffect(() => {
    setAddAs("whole");
  }, [selectedMealId]);

  const isEdit = editEntry !== null;
  const modeLocked: Mode | null =
    isEdit && editEntry.meal && editEntry.items.length === 0 ? "meal" : isEdit && editEntry.items.length > 0 ? "products" : null;

  const save = useMutation({
    mutationFn: () => {
      const label = editEntry?.mealLabel ?? mealLabel;
      if (editEntry) {
        if (mode === "products") {
          if (items.length === 0) throw new Error("Dodaj co najmniej jeden produkt");
          return diaryApi.update(editEntry.id, {
            date,
            mealLabel: label,
            items: items.map((it) => ({ productId: it.product.id, grams: it.grams })),
          });
        }
        if (mode === "meal" && selectedMealId !== null) {
          return diaryApi.update(editEntry.id, {
            date,
            mealLabel: label,
            mealId: selectedMealId,
            portions,
          });
        }
        throw new Error("Wybierz posiłek");
      }
      if (mode === "meal") {
        if (addAs === "whole") {
          return diaryApi.add({
            date,
            mealLabel,
            mealId: selectedMealId,
            portions,
          });
        }
        const meal = mealsQ.data?.find((m) => m.id === selectedMealId);
        if (!meal) throw new Error("Nie znaleziono posiłku");
        const lines = expandMealToDiaryLines(meal, portions);
        if (lines.length === 0) throw new Error("Posiłek nie ma składników");
        return diaryApi.add({
          date,
          mealLabel,
          items: lines,
        });
      }
      return diaryApi.add({
        date,
        mealLabel,
        items: items.map((it) => ({ productId: it.product.id, grams: it.grams })),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["diary"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      qc.invalidateQueries({ queryKey: ["budget"] });
      toast({ title: isEdit ? "Zapisano zmiany" : "Dodano do dziennika" });
      onOpenChange(false);
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const canSave =
    (mode === "meal" && selectedMealId !== null) ||
    (mode === "products" && items.length > 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edytuj wpis" : `Dodaj do: ${mealLabel}`}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Zmień składniki, gramy albo — dla posiłku z bazy — porcję."
              : "Dodaj gotowy posiłek z bazy lub osobne produkty ad-hoc."}
          </DialogDescription>
        </DialogHeader>

        <div className="inline-flex gap-1 rounded-md bg-secondary p-1 self-start">
          <ModeBtn current={mode} value="meal" onClick={setMode} disabled={modeLocked !== null && modeLocked !== "meal"}>
            Z bazy posiłków
          </ModeBtn>
          <ModeBtn
            current={mode}
            value="products"
            onClick={setMode}
            disabled={modeLocked !== null && modeLocked !== "products"}
          >
            Produkty ad-hoc
          </ModeBtn>
        </div>

        {mode === "meal" ? (
          <div className="space-y-3">
            <div className="max-h-72 overflow-y-auto rounded-md border border-border divide-y divide-border">
              {mealsQ.data?.length === 0 && (
                <div className="p-3 text-sm text-muted-foreground text-center">
                  Brak posiłków — utwórz pierwszy w zakładce „Posiłki”.
                </div>
              )}
              {mealsQ.data?.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMealId(m.id)}
                  className={`w-full text-left px-3 py-2 transition-colors flex items-center justify-between gap-3 ${
                    selectedMealId === m.id ? "bg-primary/15 text-primary" : "hover:bg-accent"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate">{m.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatNumber(m.perPortion.macros.calories, 0)} kcal / porcja
                      {m.prepPortions > 1 && ` · ${m.prepPortions} porcji łącznie`}
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground shrink-0">
                    {m.perPortion.cost !== null ? formatPLN(m.perPortion.cost) : "—"}
                  </div>
                </button>
              ))}
            </div>
            {selectedMealId !== null && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="portions">Liczba porcji</Label>
                  <Input
                    id="portions"
                    type="number"
                    min="0.25"
                    step="0.25"
                    value={portions}
                    onChange={(e) => setPortions(Math.max(0.25, Number(e.target.value) || 1))}
                  />
                  <p className="text-xs text-muted-foreground">
                    Ułamki działają (np. 0.5, 1.5) — wartości makro i koszt zostaną przeliczone.
                  </p>
                </div>
                {!isEdit && (
                  <div className="space-y-2 rounded-md border border-border p-3">
                    <Label className="text-sm">Sposób dodania</Label>
                    <div className="flex flex-col gap-2">
                      <label className="flex items-start gap-2 text-sm cursor-pointer">
                        <input
                          type="radio"
                          name="addAs"
                          className="mt-1"
                          checked={addAs === "whole"}
                          onChange={() => setAddAs("whole")}
                        />
                        <span>
                          <span className="font-medium">Jako cały posiłek</span>
                          <span className="block text-xs text-muted-foreground">
                            Jeden wpis powiązany z przepisem — zmiana porcji przelicza całość.
                          </span>
                        </span>
                      </label>
                      <label className="flex items-start gap-2 text-sm cursor-pointer">
                        <input
                          type="radio"
                          name="addAs"
                          className="mt-1"
                          checked={addAs === "ingredients"}
                          onChange={() => setAddAs("ingredients")}
                        />
                        <span>
                          <span className="font-medium">Jako składniki</span>
                          <span className="block text-xs text-muted-foreground">
                            Osobne produkty w dzienniku (jak ad-hoc) — możesz potem edytować każdy gram osobno.
                          </span>
                        </span>
                      </label>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {items.length > 0 && (
              <ul className="space-y-1.5">
                {items.map((it, idx) => (
                  <li
                    key={`${it.product.id}-${idx}`}
                    className="flex items-center gap-3 rounded-md border border-border px-3 py-2"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate">{it.product.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {formatNumber(it.product.caloriesPer100g, 0)} kcal / 100 g
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        className="w-20 h-8"
                        value={it.grams}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setItems((arr) => arr.map((a, i) => (i === idx ? { ...a, grams: Number.isNaN(v) ? 0 : v } : a)));
                        }}
                      />
                      <span className="text-xs text-muted-foreground">g</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => setItems((arr) => arr.filter((_, i) => i !== idx))}
                    >
                      ×
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <ProductPicker
              onPick={(product) => {
                setItems((arr) => {
                  if (arr.some((a) => a.product.id === product.id)) return arr;
                  return [...arr, { product, grams: 100 }];
                });
              }}
              excludeIds={items.map((it) => it.product.id)}
            />
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Anuluj
          </Button>
          <Button onClick={() => save.mutate()} disabled={!canSave || save.isPending}>
            {save.isPending
              ? isEdit
                ? "Zapisywanie…"
                : "Dodawanie…"
              : isEdit
                ? "Zapisz zmiany"
                : mode === "meal" && addAs === "ingredients"
                  ? "Dodaj składniki"
                  : "Dodaj do dziennika"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ModeBtn({
  current,
  value,
  onClick,
  disabled,
  children,
}: {
  current: Mode;
  value: Mode;
  onClick: (v: Mode) => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const active = current === value;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onClick(value)}
      className={`px-3 py-1.5 text-sm rounded-md font-medium transition-colors ${
        active ? "bg-card text-foreground shadow" : "text-muted-foreground hover:text-foreground"
      } ${disabled ? "opacity-40 pointer-events-none" : ""}`}
    >
      {children}
    </button>
  );
}

/** Rozwija posiłek z bazy na linie produktów do wpisu ad-hoc w dzienniku. */
export function expandMealToDiaryLines(meal: Meal, portions: number): { productId: number; grams: number }[] {
  const prep = meal.prepPortions || 1;
  const factor = portions / prep;
  const map = new Map<number, number>();
  for (const it of meal.items) {
    const g = it.grams * factor;
    map.set(it.productId, (map.get(it.productId) ?? 0) + g);
  }
  return Array.from(map.entries())
    .map(([productId, grams]) => ({
      productId,
      grams: Math.round(grams * 10) / 10,
    }))
    .filter((x) => x.grams > 0);
}
