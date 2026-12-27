import { usePreferences } from "@/lib/preferences";
import { todayISO,shortDate } from "@/lib/utils";
import { useDiaryActions } from "./QuickEntry";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Star } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { GramsInput } from "@/components/ui/grams-input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { DayPreview } from "./DayPreview";
import { diaryApi, mealsApi, productsApi, getErrorMessage, type Product, type Meal, type DiaryEntry } from "@/lib/api";
import { ProductPicker } from "@/components/products/ProductPicker";
import { useToast } from "@/components/ui/toast";
import { useDebouncedValue } from "@/lib/hooks";
import { formatNumber, formatPLN, gramsToInput, parseGramsInput } from "@/lib/utils";

interface AddEntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: string;
  mealLabel: string;
  /** Ustawione przy edycji istniejącego wpisu (ad-hoc lub posiłek z bazy). */
  allowStock?: boolean;
  editEntry?: DiaryEntry | null;
}

type Mode = "meal" | "products";

export function AddEntryDialog({ open, onOpenChange, date, mealLabel, allowStock=false, editEntry = null }: AddEntryDialogProps) {
  const {prefs}=usePreferences();
  const {undoable,fail}=useDiaryActions();
  const [deduct,setDeduct]=useState(false);
  const allowDeduction=allowStock && date<=todayISO() && !editEntry;
  const useStock=deduct && allowDeduction;
  const [showRecent,setShowRecent]=useState(false);
  const recent=useQuery({queryKey:["diary","recent"],queryFn:diaryApi.recent,enabled:open && showRecent});
  const repeat=useMutation({
    mutationFn:(e:DiaryEntry)=>diaryApi.add({date,mealLabel,mealId:e.mealId,portions:e.portions,useStock,
      items:e.items.map(({productId,grams})=>({productId,grams}))}),
    onSuccess:e=>{undoable("Dodano do dziennika",()=>diaryApi.remove(e.id));onOpenChange(false)},onError:fail,
  });
  const qc = useQueryClient();
  const { toast } = useToast();
  const [mode, setMode] = useState<Mode>("products");
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [mealSearch, setMealSearch] = useState("");
  const [selectedMealId, setSelectedMealId] = useState<number | null>(null);
  const [portions, setPortions] = useState(1);
  const [mealGrams, setMealGrams] = useState("");
  const [addAs, setAddAs] = useState<"whole" | "ingredients">("whole");
  const [items, setItems] = useState<{ product: Product; grams: string }[]>([]);
  const hydratedEditId = useRef<number | null>(null);

  const search = mealSearch.trim();
  const debouncedSearch = useDebouncedValue(search);
  const mealsQ = useQuery({
    queryKey: ["meals", "picker", debouncedSearch],
    queryFn: () => mealsApi.list({ search: debouncedSearch || undefined, page: 1, pageSize: 50 }),
    enabled: open && mode === "meal" && search === debouncedSearch,
  });
  const mealsLoading = search !== debouncedSearch || mealsQ.isPending;
  const visibleMeals = mealsLoading || mealsQ.isError ? [] : mealsQ.data?.items ?? [];
  const productsQ = useQuery({
    queryKey: ["products"],
    queryFn: () => productsApi.all(),
    enabled: open && !!editEntry && editEntry.items.length > 0,
  });

  useEffect(() => {
    if (!open) {
      setShowRecent(false);
      hydratedEditId.current = null;
      setPreviewId(null);
      setMealSearch("");
      return;
    }
    setDeduct(prefs.stock);
    setMealGrams("");
    if (!editEntry) {
      setMode("products");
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
    const mapped: { product: Product; grams: string }[] = [];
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
      mapped.push({ product: p, grams: gramsToInput(it.grams) });
    }
    setItems(mapped);
    hydratedEditId.current = editEntry.id;
  }, [open, editEntry, productsQ.data, toast, onOpenChange]);

  useEffect(() => {
    setAddAs("whole");
    setMealGrams("");
  }, [selectedMealId]);

  const selectedMeal = mealsQ.data?.items.find((meal) => meal.id === selectedMealId);
  const selectedMealQ = useQuery({
    queryKey: ["meal", selectedMealId],
    queryFn: () => mealsApi.get(selectedMealId!),
    enabled: open && selectedMealId !== null && !selectedMeal,
  });
  const meal = selectedMeal ?? selectedMealQ.data;
  const hovered = selectedMealId === null ? visibleMeals.find(m => m.id === previewId) : undefined;
  const gramsPerPortion = meal ? meal.weightG / (meal.prepPortions || 1) : 0;
  const loggedPortions = mealGrams === "" ? portions : parseGramsInput(mealGrams) / gramsPerPortion;
  const loggedPortionsValid = Number.isFinite(loggedPortions) && loggedPortions > 0;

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
            items: items.map((it) => ({ productId: it.product.id, grams: parseGramsInput(it.grams) })),
          });
        }
        if (mode === "meal" && selectedMealId !== null) {
          return diaryApi.update(editEntry.id, {
            date,
            mealLabel: label,
            mealId: selectedMealId,
            portions: loggedPortions,
          });
        }
        throw new Error("Wybierz posiłek");
      }
      if (mode === "meal") {
        if (addAs === "whole") {
          return diaryApi.add({ useStock,
            date,
            mealLabel,
            mealId: selectedMealId,
            portions: loggedPortions,
          });
        }
        if (!meal) throw new Error("Nie znaleziono posiłku");
        const lines = expandMealToDiaryLines(meal, loggedPortions);
        if (lines.length === 0) throw new Error("Posiłek nie ma składników");
        return diaryApi.add({ useStock,
          date,
          mealLabel,
          items: lines,
        });
      }
      return diaryApi.add({ useStock,
        date,
        mealLabel,
        items: items.map((it) => ({ productId: it.product.id, grams: parseGramsInput(it.grams) })),
      });
    },
    onSuccess: e => {
      if(editEntry) undoable("Zapisano zmiany",()=>diaryApi.update(e.id,editEntry.meal?{mealId:editEntry.mealId,portions:editEntry.portions}:{items:editEntry.items.map(({productId,grams})=>({productId,grams}))}));
      else undoable(useStock && !e.stockUsed?"Dodano do dziennika. Brak zapasów do odliczenia.":"Dodano do dziennika",()=>diaryApi.remove(e.id));
      onOpenChange(false);
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const canSave =
    (mode === "meal" && selectedMealId !== null && loggedPortionsValid) ||
    (mode === "products" && items.length > 0 && items.every((it) => parseGramsInput(it.grams) > 0));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edytuj wpis" : `Dodaj do: ${mealLabel}`}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Zmień składniki, gramy albo — dla posiłku z bazy — porcję."
              : "Dodaj osobne produkty ad-hoc lub gotowy posiłek z bazy."}
          </DialogDescription>
        </DialogHeader>

        {allowDeduction && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={deduct} onChange={e=>setDeduct(e.target.checked)}/> Odlicz dostępne składniki ze spiżarni</label>}
        {!isEdit && <div>
          <Button type="button" variant="outline" aria-expanded={showRecent} onClick={()=>setShowRecent(!showRecent)}>Ostatnio jedzone</Button>
          {showRecent && <div className="mt-2 max-h-52 divide-y overflow-auto rounded-xl border">
            {recent.data?.slice(0,12).map(e=><button type="button" key={e.id} disabled={repeat.isPending} onClick={()=>repeat.mutate(e)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-accent">
              <span>{e.meal?e.meal.name+" × "+formatNumber(e.portions,2):e.items.map(i=>i.product.name+" "+formatNumber(i.grams)+" g").join(", ")}<small className="block text-muted-foreground">{shortDate(e.date.slice(0,10))} · {formatNumber(e.totals.macros.calories,0)} kcal</small></span><b className="text-primary">Dodaj</b>
            </button>)}
            {!recent.data?.length && <p className="p-3 text-sm">{recent.isPending?"Ładowanie…":recent.isError?"Błąd odczytu":"Brak historii."}</p>}
          </div>}
        </div>}
        <div className="inline-flex gap-1 rounded-md bg-secondary p-1 self-start">
          <ModeBtn
            current={mode}
            value="products"
            onClick={setMode}
            disabled={modeLocked !== null && modeLocked !== "products"}
          >
            Produkty ad-hoc
          </ModeBtn>
          <ModeBtn current={mode} value="meal" onClick={setMode} disabled={modeLocked !== null && modeLocked !== "meal"}>
            Z bazy posiłków
          </ModeBtn>
        </div>

        {open && (
          <DayPreview date={date} original={editEntry}
            meal={mode === "meal" ? hovered ?? meal : undefined}
            portions={loggedPortionsValid ? loggedPortions : 0}
            items={mode === "products" ? items : []} />
        )}

        {mode === "meal" ? (
          <div className="space-y-3">
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label="Szukaj posiłku po nazwie"
                placeholder="Szukaj posiłku po nazwie…"
                className="pl-9"
                value={mealSearch}
                onChange={(e) => setMealSearch(e.target.value)}
              />
            </div>
            <div aria-busy={mealsLoading} className="max-h-72 overflow-y-auto rounded-md border border-border divide-y divide-border">
              {visibleMeals.length === 0 && (
                <div role="status" className="p-3 text-center text-sm text-muted-foreground">
                  {mealsLoading
                    ? "Ładowanie posiłków…"
                    : mealsQ.isError
                      ? "Nie udało się wczytać posiłków."
                      : search
                        ? "Brak posiłków o tej nazwie."
                        : "Brak posiłków. Utwórz pierwszy w zakładce „Posiłki”."}
                </div>
              )}
              {visibleMeals.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={selectedMealId === m.id}
                  onPointerEnter={e => { if (e.pointerType === "mouse") setPreviewId(m.id); }}
                  onPointerLeave={() => setPreviewId(null)}
                  onFocus={() => setPreviewId(m.id)}
                  onBlur={() => setPreviewId(null)}
                  onClick={() => {
                    qc.setQueryData(["meal", m.id], m);
                    setSelectedMealId(m.id);
                  }}
                  className={`w-full text-left px-3 py-2 transition-colors flex items-center justify-between gap-3 ${
                    selectedMealId === m.id ? "bg-primary/15 text-primary" : "hover:bg-accent"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-medium">
                      {m.isFavorite && <Star aria-label="Ulubiony posiłek" role="img" className="h-3.5 w-3.5 shrink-0 fill-current text-amber-500" />}
                      <span className="truncate">{m.name}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatNumber(m.perPortion.macros.calories, 0)} kcal / porcja
                      {m.prepPortions !== 1 &&
                        ` · ${formatNumber(m.prepPortions, 2)} porcji łącznie`}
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
                {meal && !visibleMeals.some((result) => result.id === meal.id) && (
                  <p className="text-sm">Wybrany posiłek: <span className="font-medium">{meal.name}</span></p>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="portions">Liczba porcji</Label>
                  <Input
                    id="portions"
                    type="number"
                    min="0.01"
                    step="any"
                    value={loggedPortionsValid ? loggedPortions : ""}
                    disabled={mealGrams !== ""}
                    onChange={(e) => setPortions(Math.max(0.01, Number(e.target.value) || 1))}
                  />
                  {gramsPerPortion > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Jedna porcja waży {formatNumber(gramsPerPortion, 2)} g po przygotowaniu.
                    </p>
                  )}
                </div>
                {gramsPerPortion > 0 && (
                  <div className="space-y-1.5">
                    <Label htmlFor="logged-meal-grams">Waga gotowego posiłku (g)</Label>
                    <GramsInput
                      id="logged-meal-grams"
                      value={mealGrams}
                      onChange={setMealGrams}
                      className="w-full h-9"
                      placeholder={formatNumber(portions * gramsPerPortion, 2)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Wpisz zważoną ilość lub zostaw puste pole, aby podać porcje.
                    </p>
                  </div>
                )}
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
                      <GramsInput
                        value={it.grams}
                        onChange={(grams) =>
                          setItems((arr) => arr.map((a, i) => (i === idx ? { ...a, grams } : a)))
                        }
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
                  return [...arr, { product, grams: "" }];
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
