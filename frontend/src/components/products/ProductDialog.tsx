import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Trash2, Plus } from "lucide-react";
import {
  productsApi,
  tagsApi,
  storesApi,
  type Product,
} from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/api";
import { formatNumber, formatPLN } from "@/lib/utils";

interface ProductDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productId: number | null;
  initialName?: string;
  initialMacros?: {
    caloriesPer100g?: number | null;
    proteinPer100g?: number | null;
    fatPer100g?: number | null;
    carbsPer100g?: number | null;
  };
  onSaved?: (product: Product) => void;
}

interface FormState {
  name: string;
  caloriesPer100g: string;
  proteinPer100g: string;
  fatPer100g: string;
  carbsPer100g: string;
  fiberPer100g: string;
  sugarsPer100g: string;
  saturatedFatPer100g: string;
  saltPer100g: string;
  allergens: string;
  barcode: string;
  tagIds: number[];
}

const EMPTY: FormState = {
  name: "",
  caloriesPer100g: "",
  proteinPer100g: "",
  fatPer100g: "",
  carbsPer100g: "",
  fiberPer100g: "",
  sugarsPer100g: "",
  saturatedFatPer100g: "",
  saltPer100g: "",
  allergens: "",
  barcode: "",
  tagIds: [],
};

export function ProductDialog({
  open,
  onOpenChange,
  productId,
  initialName,
  initialMacros,
  onSaved,
}: ProductDialogProps) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [tab, setTab] = useState<"info" | "portions" | "prices">("info");

  const tagsQ = useQuery({ queryKey: ["tags"], queryFn: tagsApi.list });
  const storesQ = useQuery({ queryKey: ["stores"], queryFn: storesApi.list });
  const productQ = useQuery({
    queryKey: ["product", productId],
    queryFn: () => productsApi.get(productId!),
    enabled: Boolean(productId),
  });

  useEffect(() => {
    if (!open) return;
    if (productId && productQ.data) {
      const p = productQ.data;
      setForm({
        name: p.name,
        caloriesPer100g: String(p.caloriesPer100g),
        proteinPer100g: String(p.proteinPer100g),
        fatPer100g: String(p.fatPer100g),
        carbsPer100g: String(p.carbsPer100g),
        fiberPer100g: p.fiberPer100g != null ? String(p.fiberPer100g) : "",
        sugarsPer100g: p.sugarsPer100g != null ? String(p.sugarsPer100g) : "",
        saturatedFatPer100g: p.saturatedFatPer100g != null ? String(p.saturatedFatPer100g) : "",
        saltPer100g: p.saltPer100g != null ? String(p.saltPer100g) : "",
        allergens: p.allergens ?? "",
        barcode: p.barcode ?? "",
        tagIds: p.tags.map((t) => t.id),
      });
    } else if (!productId) {
      setForm({
        ...EMPTY,
        name: initialName ?? "",
        caloriesPer100g:
          initialMacros?.caloriesPer100g != null ? String(initialMacros.caloriesPer100g) : "",
        proteinPer100g:
          initialMacros?.proteinPer100g != null ? String(initialMacros.proteinPer100g) : "",
        fatPer100g:
          initialMacros?.fatPer100g != null ? String(initialMacros.fatPer100g) : "",
        carbsPer100g:
          initialMacros?.carbsPer100g != null ? String(initialMacros.carbsPer100g) : "",
      });
      setTab("info");
    }
  }, [open, productId, productQ.data, initialName, initialMacros]);

  const upsert = useMutation({
    mutationFn: async () => {
      const optionalNumber = (value: string) => value.trim() ? Number(value) : null;
      const payload = {
        name: form.name.trim(),
        caloriesPer100g: Number(form.caloriesPer100g) || 0,
        proteinPer100g: Number(form.proteinPer100g) || 0,
        fatPer100g: Number(form.fatPer100g) || 0,
        carbsPer100g: Number(form.carbsPer100g) || 0,
        fiberPer100g: optionalNumber(form.fiberPer100g),
        sugarsPer100g: optionalNumber(form.sugarsPer100g),
        saturatedFatPer100g: optionalNumber(form.saturatedFatPer100g),
        saltPer100g: optionalNumber(form.saltPer100g),
        allergens: form.allergens.trim() || null,
        barcode: form.barcode.trim() || null,
        tagIds: form.tagIds,
      };
      if (productId) return productsApi.update(productId, payload);
      return productsApi.create(payload);
    },
    onSuccess: (saved: Product) => {
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["product", saved.id] });
      toast({ title: productId ? "Zapisano zmiany" : "Dodano produkt", description: saved.name });
      onSaved?.(saved);
      if (!productId) {
        onOpenChange(false);
      }
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const toggleTag = (id: number) => {
    setForm((f) => ({
      ...f,
      tagIds: f.tagIds.includes(id) ? f.tagIds.filter((x) => x !== id) : [...f.tagIds, id],
    }));
  };

  const tabBtn = (id: typeof tab, label: string, enabled = true) => (
    <button
      type="button"
      disabled={!enabled}
      onClick={() => setTab(id)}
      className={`px-3 py-1.5 text-sm rounded-md font-medium transition-colors ${
        tab === id
          ? "bg-card text-foreground shadow"
          : enabled
            ? "text-muted-foreground hover:text-foreground"
            : "text-muted-foreground/40 cursor-not-allowed"
      }`}
    >
      {label}
    </button>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{productId ? "Edytuj produkt" : "Nowy produkt"}</DialogTitle>
          <DialogDescription>
            Makra podawaj na 100 g. Porcje i ceny dostępne po zapisaniu produktu.
          </DialogDescription>
        </DialogHeader>

        <div className="inline-flex gap-1 rounded-md bg-secondary p-1 self-start">
          {tabBtn("info", "Informacje")}
          {tabBtn("portions", "Porcje", Boolean(productId))}
          {tabBtn("prices", "Ceny", Boolean(productId))}
        </div>

        {tab === "info" && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              upsert.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="name">Nazwa</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                placeholder="np. Pierś z kurczaka"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="kcal">Kcal/100g</Label>
                <Input
                  id="kcal"
                  type="number"
                  step="0.1"
                  min="0"
                  value={form.caloriesPer100g}
                  onChange={(e) => setForm({ ...form, caloriesPer100g: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="protein">Białko (g)</Label>
                <Input
                  id="protein"
                  type="number"
                  step="0.1"
                  min="0"
                  value={form.proteinPer100g}
                  onChange={(e) => setForm({ ...form, proteinPer100g: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fat">Tłuszcz (g)</Label>
                <Input
                  id="fat"
                  type="number"
                  step="0.1"
                  min="0"
                  value={form.fatPer100g}
                  onChange={(e) => setForm({ ...form, fatPer100g: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="carbs">Węglow. (g)</Label>
                <Input
                  id="carbs"
                  type="number"
                  step="0.1"
                  min="0"
                  value={form.carbsPer100g}
                  onChange={(e) => setForm({ ...form, carbsPer100g: e.target.value })}
                  required
                />
              </div>
            </div>
            <details className="rounded-md border border-border p-3" open={Boolean(form.barcode || form.fiberPer100g || form.allergens)}>
              <summary className="cursor-pointer text-sm font-medium">Dodatkowe wartości i EAN</summary>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {([
                  ["fiber", "Błonnik (g)", "fiberPer100g"],
                  ["sugars", "Cukry (g)", "sugarsPer100g"],
                  ["sat-fat", "Tł. nasycone (g)", "saturatedFatPer100g"],
                  ["salt", "Sól (g)", "saltPer100g"],
                ] as const).map(([id, label, key]) => (
                  <div key={id} className="space-y-1.5">
                    <Label htmlFor={id}>{label}</Label>
                    <Input id={id} type="number" step="0.01" min="0" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
                  </div>
                ))}
                <div className="col-span-2 space-y-1.5">
                  <Label htmlFor="barcode">Kod EAN</Label>
                  <Input id="barcode" inputMode="numeric" pattern="[0-9]*" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value.replace(/\D/g, "") })} placeholder="np. 5901234123457" />
                </div>
                <div className="col-span-2 space-y-1.5">
                  <Label htmlFor="allergens">Alergeny</Label>
                  <Input id="allergens" value={form.allergens} onChange={(e) => setForm({ ...form, allergens: e.target.value })} placeholder="np. mleko, gluten" />
                </div>
              </div>
            </details>
            <div className="space-y-1.5">
              <Label>Tagi</Label>
              <div className="flex flex-wrap gap-1.5">
                {tagsQ.data?.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTag(t.id)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                      form.tagIds.includes(t.id)
                        ? "bg-primary/15 border-primary text-primary"
                        : "border-border text-muted-foreground hover:bg-accent"
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Anuluj
              </Button>
              <Button type="submit" disabled={upsert.isPending || !form.name.trim()}>
                {upsert.isPending ? "Zapisywanie…" : productId ? "Zapisz" : "Dodaj"}
              </Button>
            </DialogFooter>
          </form>
        )}

        {tab === "portions" && productId && (
          <PortionsPanel productId={productId} />
        )}

        {tab === "prices" && productId && (
          <PricesPanel productId={productId} stores={storesQ.data ?? []} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PortionsPanel({ productId }: { productId: number }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const productQ = useQuery({
    queryKey: ["product", productId],
    queryFn: () => productsApi.get(productId),
  });
  const [name, setName] = useState("");
  const [grams, setGrams] = useState("");

  const addM = useMutation({
    mutationFn: () =>
      productsApi.addPortion(productId, { name: name.trim(), grams: Number(grams) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["product", productId] });
      qc.invalidateQueries({ queryKey: ["products"] });
      setName("");
      setGrams("");
      toast({ title: "Dodano porcję" });
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const removeM = useMutation({
    mutationFn: (portionId: number) => productsApi.removePortion(productId, portionId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["product", productId] });
      qc.invalidateQueries({ queryKey: ["products"] });
    },
  });

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {productQ.data?.portions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Brak zdefiniowanych porcji.</p>
        ) : (
          <ul className="space-y-1.5">
            {productQ.data?.portions.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm"
              >
                <span>
                  {p.name} — <span className="text-muted-foreground">{formatNumber(p.grams, 0)} g</span>
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => removeM.mutate(p.id)}
                  className="text-muted-foreground hover:text-destructive h-7 w-7"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <form
        className="grid grid-cols-[1fr_120px_auto] gap-2 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || !grams) return;
          addM.mutate();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="pname">Nazwa porcji</Label>
          <Input
            id="pname"
            value={name}
            placeholder="np. 1 opakowanie"
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pgrams">Gramy</Label>
          <Input
            id="pgrams"
            type="number"
            min="0"
            step="1"
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={addM.isPending}>
          <Plus className="h-4 w-4" /> Dodaj
        </Button>
      </form>
    </div>
  );
}

function PricesPanel({ productId, stores }: { productId: number; stores: { id: number; name: string }[] }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const productQ = useQuery({
    queryKey: ["product", productId],
    queryFn: () => productsApi.get(productId),
  });
  const [storeId, setStoreId] = useState<number | "">("");
  const [price, setPrice] = useState("");
  const [weightG, setWeightG] = useState("");

  const addM = useMutation({
    mutationFn: () =>
      productsApi.addPrice(productId, {
        storeId: Number(storeId),
        price: Number(price),
        weightG: Number(weightG),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["product", productId] });
      qc.invalidateQueries({ queryKey: ["products"] });
      setStoreId("");
      setPrice("");
      setWeightG("");
      toast({ title: "Dodano cenę" });
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const removeM = useMutation({
    mutationFn: (priceId: number) => productsApi.removePrice(productId, priceId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["product", productId] });
      qc.invalidateQueries({ queryKey: ["products"] });
    },
  });

  const prices = productQ.data?.prices ?? [];

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {prices.length === 0 ? (
          <p className="text-sm text-muted-foreground">Brak cen — dodaj poniżej.</p>
        ) : (
          <div className="overflow-hidden rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="text-left px-3 py-2 font-medium">Sklep</th>
                  <th className="text-right px-3 py-2 font-medium">Cena</th>
                  <th className="text-right px-3 py-2 font-medium">Waga</th>
                  <th className="text-right px-3 py-2 font-medium">/ 100 g</th>
                  <th className="text-right px-3 py-2 font-medium">Data</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {prices.map((p) => (
                  <tr key={p.id} className="border-t border-border">
                    <td className="px-3 py-2">
                      <Badge variant="outline">{p.store.name}</Badge>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatPLN(p.price)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                      {formatNumber(p.weightG, 0)} g
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatPLN((p.price / p.weightG) * 100)}
                    </td>
                    <td className="px-3 py-2 text-right text-xs text-muted-foreground">
                      {new Date(p.recordedAt).toLocaleDateString("pl-PL")}
                    </td>
                    <td className="px-2 py-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => removeM.mutate(p.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <form
        className="grid grid-cols-2 sm:grid-cols-[1fr_120px_120px_auto] gap-2 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (!storeId || !price || !weightG) return;
          addM.mutate();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="store">Sklep</Label>
          <select
            id="store"
            value={storeId}
            onChange={(e) => setStoreId(e.target.value ? Number(e.target.value) : "")}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Wybierz…</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="price">Cena (zł)</Label>
          <Input id="price" type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="weight">Waga (g)</Label>
          <Input id="weight" type="number" min="0" step="1" value={weightG} onChange={(e) => setWeightG(e.target.value)} />
        </div>
        <Button type="submit" disabled={addM.isPending}>
          <Plus className="h-4 w-4" /> Dodaj
        </Button>
      </form>
    </div>
  );
}
