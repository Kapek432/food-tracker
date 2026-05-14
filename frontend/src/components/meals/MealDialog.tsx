import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, Plus } from "lucide-react";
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
import { ProductPicker } from "@/components/products/ProductPicker";
import { mealsApi, type Product, getErrorMessage } from "@/lib/api";
import { formatNumber, formatPLN } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

interface MealDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mealId: number | null;
}

interface BuilderItem {
  productId: number;
  product: Product;
  grams: number;
}

export function MealDialog({ open, onOpenChange, mealId }: MealDialogProps) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [prepPortions, setPrepPortions] = useState(1);
  const [items, setItems] = useState<BuilderItem[]>([]);

  const mealQ = useQuery({
    queryKey: ["meal", mealId],
    queryFn: () => mealsApi.get(mealId!),
    enabled: Boolean(mealId),
  });

  useEffect(() => {
    if (!open) return;
    if (mealId && mealQ.data) {
      setName(mealQ.data.name);
      setPrepPortions(mealQ.data.prepPortions);
      setItems(
        mealQ.data.items.map((it) => ({
          productId: it.productId,
          product: it.product,
          grams: it.grams,
        })),
      );
    } else if (!mealId) {
      setName("");
      setPrepPortions(1);
      setItems([]);
    }
  }, [open, mealId, mealQ.data]);

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        prepPortions,
        items: items.map((it) => ({ productId: it.productId, grams: it.grams })),
      };
      if (mealId) return mealsApi.update(mealId, payload);
      return mealsApi.create(payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["meals"] });
      qc.invalidateQueries({ queryKey: ["meal", mealId] });
      toast({ title: mealId ? "Zapisano posiłek" : "Utworzono posiłek" });
      onOpenChange(false);
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const totals = items.reduce(
    (acc, it) => {
      const f = it.grams / 100;
      acc.calories += it.product.caloriesPer100g * f;
      acc.protein += it.product.proteinPer100g * f;
      acc.fat += it.product.fatPer100g * f;
      acc.carbs += it.product.carbsPer100g * f;
      if (it.product.pricePerGram !== null) {
        acc.cost += it.product.pricePerGram * it.grams;
      } else {
        acc.costKnown = false;
      }
      return acc;
    },
    { calories: 0, protein: 0, fat: 0, carbs: 0, cost: 0, costKnown: true },
  );

  const portionFactor = prepPortions > 0 ? 1 / prepPortions : 1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{mealId ? "Edytuj posiłek" : "Nowy posiłek"}</DialogTitle>
          <DialogDescription>
            Dodaj składniki w gramach i ustaw liczbę porcji (meal-prep).
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-3">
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
            <Label htmlFor="prep">Porcje (meal-prep)</Label>
            <Input
              id="prep"
              type="number"
              min="1"
              step="1"
              value={prepPortions}
              onChange={(e) => setPrepPortions(Math.max(1, Number(e.target.value) || 1))}
            />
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
                return [...arr, { productId: product.id, product, grams: 100 }];
              });
            }}
            excludeIds={items.map((it) => it.productId)}
          />
        </div>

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
            disabled={!name.trim() || items.length === 0 || save.isPending}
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
