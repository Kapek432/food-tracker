import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock3, Star, Trash2 } from "lucide-react";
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
import { ProductPicker } from "@/components/products/ProductPicker";
import { DishImage, PhotoPicker, useDishPhoto, uploadDishPhoto } from "@/components/meals/DishPhoto";
import { identifyDish } from "@/lib/dishes";
import { MealInstructions } from "@/components/meals/MealInstructions";
import { PreparedWeightInput } from "@/components/meals/PreparedWeightInput";
import { mealsApi, type Product, getErrorMessage } from "@/lib/api";
import { formatNumber, formatPLN, gramsToInput, parseGramsInput } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

interface MealDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mealId: number | null;
}

interface BuilderItem {
  productId: number;
  product: Product;
  grams: string;
}

export function MealDialog({ open, onOpenChange, mealId }: MealDialogProps) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [photoFile,setPhotoFile]=useState<File|null>(null);
  const [name, setName] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [prepTimeMin, setPrepTimeMin] = useState<string>("");
  const [prepPortions, setPrepPortions] = useState(1);
  const [preparedWeight, setPreparedWeight] = useState("");
  const [instructions, setInstructions] = useState("");
  const [instructionMode, setInstructionMode] = useState("write");
  const [items, setItems] = useState<BuilderItem[]>([]);

  const match = identifyDish(name, items.map(item => item.product.name));
  const photoState = useDishPhoto("meal-" + mealId, match);

  const mealQ = useQuery({
    queryKey: ["meal", mealId],
    queryFn: () => mealsApi.get(mealId!),
    enabled: Boolean(mealId),
  });

  useEffect(() => {
    if (!open) return;
    if (mealId && mealQ.data) {
      setName(mealQ.data.name);
      setRating(mealQ.data.rating);
      setPrepTimeMin(mealQ.data.prepTimeMin?.toString() ?? "");
      setPrepPortions(mealQ.data.prepPortions);
      setPreparedWeight(gramsToInput(mealQ.data.preparedWeightG ?? 0));
      setInstructions(mealQ.data.instructions ?? "");
      setInstructionMode(mealQ.data.instructions ? "preview" : "write");
      setItems(
        mealQ.data.items.map((it) => ({
          productId: it.productId,
          product: it.product,
          grams: gramsToInput(it.grams),
        })),
      );
    } else if (!mealId) {
      setPhotoFile(null);
      setName("");
      setRating(null);
      setPrepTimeMin("");
      setPrepPortions(1);
      setPreparedWeight("");
      setInstructions("");
      setInstructionMode("write");
      setItems([]);
    }
  }, [open, mealId, mealQ.data]);

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        rating,
        prepTimeMin: prepTimeMin ? Number(prepTimeMin) : null,
        prepPortions,
        preparedWeightG: preparedWeight === "" ? null : parseGramsInput(preparedWeight),
        instructions,
        items: items.map((it) => ({ productId: it.productId, grams: parseGramsInput(it.grams) })),
      };
      if (mealId) return mealsApi.update(mealId, payload);
      return mealsApi.create(payload);
    },
    onSuccess: async saved => {
      if(!mealId && photoFile){
        try { await uploadDishPhoto("meal-"+saved.id, photoFile); }
        catch {toast({title:"Nie udało się dodać zdjęcia. Możesz wybrać je w edycji przepisu.",variant:"destructive"})}
      }
      qc.invalidateQueries({queryKey:["stats"]});
      qc.invalidateQueries({ queryKey: ["meals"] });
      qc.invalidateQueries({ queryKey: ["diary"] });
      qc.invalidateQueries({ queryKey: ["meal", mealId] });
      toast({ title: mealId ? "Zapisano posiłek" : "Utworzono posiłek" });
      onOpenChange(false);
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const totals = items.reduce(
    (acc, it) => {
      const g = parseGramsInput(it.grams);
      const f = g / 100;
      acc.weightG += g;
      acc.calories += it.product.caloriesPer100g * f;
      acc.protein += it.product.proteinPer100g * f;
      acc.fat += it.product.fatPer100g * f;
      acc.carbs += it.product.carbsPer100g * f;
      if (it.product.pricePerGram !== null) {
        acc.cost += it.product.pricePerGram * g;
      } else {
        acc.costKnown = false;
      }
      return acc;
    },
    { weightG: 0, calories: 0, protein: 0, fat: 0, carbs: 0, cost: 0, costKnown: true },
  );

  const portionFactor = prepPortions > 0 ? 1 / prepPortions : 1;
  const allGramsValid = items.length > 0 && items.every((it) => parseGramsInput(it.grams) > 0);
  const preparedWeightValid = preparedWeight === "" || parseGramsInput(preparedWeight) > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <div className="flex items-center gap-3 pr-7">
            {mealId ? (
              <PhotoPicker state={photoState} label={name} className="h-14 w-20" />
            ) : match && photoState.visible && <DishImage dish={match} className="h-14 w-20 rounded-xl" />}
            <DialogTitle>{mealId ? "Edytuj posiłek" : "Nowy posiłek"}</DialogTitle>
          </div>
          <DialogDescription>
            Dodaj składniki w gramach i ustaw liczbę porcji (meal-prep).
          </DialogDescription>
        </DialogHeader>
        {!mealId && photoState.visible && <label className="grid gap-1 text-sm font-medium">
          Własne zdjęcie (opcjonalne, do 15 MB)
          <Input type="file" accept="image/jpeg,image/png,image/webp" onChange={event=>setPhotoFile(event.target.files?.[0]??null)}/>
        </label>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="mname">Nazwa posiłku</Label>
            <Input
              id="mname"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="np. Kurczak z ryżem"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Ocena</Label>
            <div className="flex items-center gap-1" role="radiogroup" aria-label="Ocena posiłku">
              {[1, 2, 3, 4, 5].map((value) => (
                <Button
                  key={value}
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9"
                  aria-label={`${value} ${value === 1 ? "gwiazdka" : "gwiazdki"}`}
                  aria-pressed={rating === value}
                  onClick={() => setRating(rating === value ? null : value)}
                >
                  <Star className={`h-5 w-5 ${rating !== null && value <= rating ? "fill-yellow-400 text-yellow-500" : "text-muted-foreground"}`} />
                </Button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prepTime">Czas przygotowania</Label>
            <div className="relative">
              <Clock3 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="prepTime"
                className="pl-9"
                type="number"
                min="1"
                max="1440"
                placeholder="np. 30 min"
                value={prepTimeMin}
                onChange={(e) => setPrepTimeMin(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prep">Porcje (meal-prep)</Label>
            <Input
              id="prep"
              type="number"
              min="0.01"
              step="any"
              value={prepPortions}
              onChange={(e) => setPrepPortions(Math.max(0.01, Number(e.target.value) || 1))}
            />
            <p className="text-xs text-muted-foreground">
              Dowolny ułamek (np. 0.5, 1.25, 4) — makra „na porcję” dzielą się przez tę liczbę.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Składniki</Label>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground rounded-md border border-dashed border-border px-3 py-4 text-center">
              Brak składników — wybierz z bazy poniżej.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {items.map((it, idx) => (
                <li
                  key={`${it.productId}-${idx}`}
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
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-1.5">
          <Label>Dodaj składnik</Label>
          <ProductPicker
            onPick={(product) => {
              setItems((arr) => {
                const existing = arr.find((it) => it.productId === product.id);
                if (existing) return arr;
                return [...arr, { productId: product.id, product, grams: "" }];
              });
            }}
            excludeIds={items.map((it) => it.productId)}
          />
        </div>

        {items.length > 0 && (
          <PreparedWeightInput
            value={preparedWeight}
            onChange={setPreparedWeight}
            ingredientWeightG={totals.weightG}
            calories={allGramsValid ? totals.calories : undefined}
          />
        )}

        <MealInstructions
          value={instructions}
          onChange={setInstructions}
          mode={instructionMode}
          onModeChange={setInstructionMode}
        />

        {items.length > 0 && (
          <div className="rounded-lg border border-border p-3 grid grid-cols-2 sm:grid-cols-5 gap-3 bg-muted/30">
            <Stat label="Kalorie" value={`${formatNumber(totals.calories * portionFactor, 0)} kcal`} sub={`razem ${formatNumber(totals.calories, 0)}`} />
            <Stat label="Białko" value={`${formatNumber(totals.protein * portionFactor, 1)} g`} sub={`razem ${formatNumber(totals.protein, 1)}`} />
            <Stat label="Tłuszcz" value={`${formatNumber(totals.fat * portionFactor, 1)} g`} sub={`razem ${formatNumber(totals.fat, 1)}`} />
            <Stat label="Węglow." value={`${formatNumber(totals.carbs * portionFactor, 1)} g`} sub={`razem ${formatNumber(totals.carbs, 1)}`} />
            <Stat
              label="Koszt / porcja"
              value={totals.costKnown ? formatPLN(totals.cost * portionFactor) : "—"}
              sub={totals.costKnown ? `razem ${formatPLN(totals.cost)}` : "brak cen"}
            />
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Anuluj
          </Button>
          <Button
            type="button"
            onClick={() => save.mutate()}
            disabled={(mealId !== null && !mealQ.data) || !name.trim() || !allGramsValid || !preparedWeightValid || save.isPending}
          >
            {save.isPending ? "Zapisywanie…" : mealId ? "Zapisz" : "Utwórz posiłek"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-[10px] text-muted-foreground tabular-nums">{sub}</div>}
    </div>
  );
}

export function StatPlaceholder() {
  return null;
}
