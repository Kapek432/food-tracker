import { useEffect, useState } from "react";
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
import { PreparedWeightInput } from "@/components/meals/PreparedWeightInput";
import { getErrorMessage, mealsApi, productsApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { formatNumber, parseGramsInput } from "@/lib/utils";

export interface SaveMealFromSlotPayload {
  ingredientLines: { productId: number; grams: number }[];
  defaultName: string;
}

interface SaveMealFromEntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = zamknięte; składniki z całego slotu (np. wszystkie wpisy kolacji razem) */
  payload: SaveMealFromSlotPayload | null;
}

export function SaveMealFromEntryDialog({ open, onOpenChange, payload }: SaveMealFromEntryDialogProps) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [preparedWeight, setPreparedWeight] = useState("");

  const lines = payload?.ingredientLines ?? [];

  const productsQ = useQuery({
    queryKey: ["products"],
    queryFn: () => productsApi.all(),
    enabled: open && lines.length > 0,
  });

  useEffect(() => {
    if (!open || !payload) return;
    setName(payload.defaultName);
    setPreparedWeight("");
  }, [open, payload]);

  const save = useMutation({
    mutationFn: () => {
      if (lines.length === 0) throw new Error("Brak składników do zapisania");
      return mealsApi.create({
        name: name.trim(),
        prepPortions: 1,
        preparedWeightG: preparedWeight === "" ? null : parseGramsInput(preparedWeight),
        isFavorite: false,
        items: lines.map((l) => ({
          productId: l.productId,
          grams: Math.max(0.1, l.grams),
        })),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["meals"] });
      toast({ title: "Zapisano posiłek w bazie", description: name.trim() });
      onOpenChange(false);
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const products = productsQ.data ?? [];
  const ingredientWeightG = lines.reduce((sum, line) => sum + Math.max(0.1, line.grams), 0);
  const preparedWeightValid = preparedWeight === "" || parseGramsInput(preparedWeight) > 0;
  const nameById = (id: number) => products.find((p) => p.id === id)?.name ?? `#${id}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Zapisz jako posiłek w bazie</DialogTitle>
          <DialogDescription>
            Zapiszesz <strong>wszystkie składniki z tego slotu</strong> (wszystkie wpisy pod tą samą nazwą dnia)
            jako jeden przepis z jedną porcją = suma tego, co dziś dodałeś w tym slocie.
          </DialogDescription>
        </DialogHeader>

        {lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">Brak składników do zapisania.</p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="meal-name">Nazwa posiłku</Label>
              <Input
                id="meal-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
              />
            </div>
            <PreparedWeightInput
              value={preparedWeight}
              onChange={setPreparedWeight}
              ingredientWeightG={ingredientWeightG}
            />
            <div>
              <Label className="text-xs text-muted-foreground">Składniki ({lines.length})</Label>
              <ul className="mt-1.5 max-h-40 overflow-y-auto rounded-md border border-border divide-y divide-border text-sm">
                {lines.map((l) => (
                  <li key={l.productId} className="px-3 py-1.5 flex justify-between gap-2">
                    <span className="truncate">{nameById(l.productId)}</span>
                    <span className="text-muted-foreground tabular-nums shrink-0">
                      {formatNumber(l.grams, 1)} g
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Anuluj
          </Button>
          <Button
            onClick={() => save.mutate()}
            disabled={!name.trim() || lines.length === 0 || !preparedWeightValid || save.isPending}
          >
            {save.isPending ? "Zapisywanie…" : "Zapisz w bazie"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
