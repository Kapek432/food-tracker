import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PackagePlus, Trash2, CalendarClock, Warehouse } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getErrorMessage, pantryApi, type Product, type PantryStock } from "@/lib/api";
import { ProductPicker } from "@/components/products/ProductPicker";
import { useToast } from "@/components/ui/toast";
import { formatNumber, formatPLN, shiftDay, todayISO } from "@/lib/utils";
import { PlanAssistant } from "@/components/meals/PlanAssistant";

export function PantryPage() {
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<Product | null>(null);
  const stocks = useQuery({ queryKey: ["pantry"], queryFn: pantryApi.list });
  const waste = useQuery({ queryKey: ["pantry", "waste"], queryFn: pantryApi.waste });
  const today = todayISO();
  const urgent = (s: PantryStock) => !!s.expiresOn && s.quantityG > 0 && s.expiresOn <= shiftDay(today, 3);
  const low = (s: PantryStock) => s.quantityG <= s.minimumG;
  const items = stocks.data ?? [];
  const filtered = items
    .filter(
      (s) =>
        s.product.name.toLowerCase().includes(search.trim().toLowerCase()) &&
        (filter === "all" || (filter === "low" ? low(s) : urgent(s))),
    )
    .sort((a, b) => (a.expiresOn || "9999").localeCompare(b.expiresOn || "9999"));
  const logs = waste.data ?? [];
  return (
    <>
      <PageHeader
        title="Spiżarnia"
        description="Zapasy, terminy i straty. Minimum to rezerwa przy obliczaniu zakupów."
        actions={<PlanAssistant date={today} mode="pantry" />}
      />
      <Button
        className="mb-4"
        onClick={() => {
          setSelected(null);
          setAdding(!adding);
        }}
      >
        <PackagePlus size={16} /> {adding ? "Anuluj" : "Dodaj zapas"}
      </Button>
      {adding && (
        <Card className="mb-5 p-4">
          {!selected ? (
            <ProductPicker
              openFoodFacts={false}
              excludeIds={items.map((s) => s.productId)}
              onPick={setSelected}
              placeholder="Wyszukaj produkt do spiżarni…"
            />
          ) : (
            <StockEditor product={selected} close={() => setSelected(null)} />
          )}
        </Card>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          type="search"
          className="w-full sm:w-56"
          aria-label="Szukaj w spiżarni"
          placeholder="Szukaj w spiżarni…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {(
          [
            ["all", "Wszystkie", items.length],
            ["soon", "Termin do 3 dni", items.filter(urgent).length],
            ["low", "Niski stan", items.filter(low).length],
          ] as const
        ).map(([id, label, n]) => (
          <Button
            key={id}
            size="sm"
            variant={filter === id ? "default" : "outline"}
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
          >
            {label} · {n}
          </Button>
        ))}
      </div>
      {!filtered.length && (
        <Card className="flex items-center gap-3 p-6 text-sm">
          <Warehouse />
          {stocks.isPending
            ? "Ładowanie…"
            : stocks.isError
              ? getErrorMessage(stocks.error)
              : items.length
                ? "Brak pasujących produktów."
                : "Spiżarnia jest pusta. Dodaj produkt lub zakończ zakupy."}
        </Card>
      )}
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {filtered.map((s) => (
          <Card key={s.id} className="min-w-0 p-4">
            <div className="mb-2 flex flex-wrap gap-2 text-xs">
              {urgent(s) && (
                <span className="flex items-center gap-1 font-bold text-macro-fat">
                  <CalendarClock size={15} />
                  {s.expiresOn! < today ? "Po terminie" : s.expiresOn === today ? "Termin dziś" : "Krótki termin"}
                </span>
              )}
              {low(s) && <b className="text-macro-fat">Niski stan</b>}
            </div>
            <StockEditor key={s.updatedAt} product={s.product} stock={s} />
          </Card>
        ))}
      </div>
      <Card className="mt-5 space-y-3 p-5">
        <h2 className="text-lg font-bold">Wyrzucone produkty</h2>
        {waste.isError ? (
          <p role="alert">Nie udało się odczytać strat.</p>
        ) : !logs.length ? (
          <p className="text-sm text-muted-foreground">Brak zarejestrowanych strat.</p>
        ) : (
          <>
            <p>
              {formatNumber(logs.reduce((sum, w) => sum + w.grams, 0))} g ·{" "}
              {logs.some((w) => w.cost === null) ? "Niepełna wycena · " : ""}
              {logs.every((w) => w.cost === null)
                ? "Brak cen"
                : formatPLN(logs.reduce((sum, w) => sum + (w.cost ?? 0), 0))}
            </p>
            <div className="max-h-60 divide-y overflow-auto">
              {logs.map((w) => (
                <p key={w.id} className="py-2 text-sm">
                  {new Date(w.createdAt).toLocaleDateString("pl-PL")} · {w.name} · {formatNumber(w.grams)} g ·{" "}
                  {formatPLN(w.cost)}
                </p>
              ))}
            </div>
          </>
        )}
      </Card>
    </>
  );
}

function StockEditor({ product, stock, close }: { product: Product; stock?: PantryStock; close?: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [amount, setAmount] = useState(stock ? String(stock.quantityG) : "");
  const [min, setMin] = useState(String(stock?.minimumG ?? 0));
  const [date, setDate] = useState(stock?.expiresOn ?? "");
  const [loss, setLoss] = useState("");
  const change = useMutation({
    mutationFn: async (action: "save" | "remove" | "discard") => {
      if (action === "discard") await pantryApi.discard(product.id, Number(loss));
      else if (action === "remove") await pantryApi.remove(product.id);
      else await pantryApi.set(product.id, Number(amount), { expiresOn: date || null, minimumG: Number(min) });
    },
    onSuccess: async (_, action) => {
      close?.();
      await Promise.all(
        ["pantry", "shopping-list", "shopping-lists", "shopping-preview"].map((key) =>
          qc.invalidateQueries({ queryKey: [key] }),
        ),
      );
      toast({
        title:
          action === "discard" ? "Zapisano stratę" : action === "save" ? "Zapisano stan spiżarni" : "Usunięto zapas",
      });
    },
    onError: (e) => toast({ title: getErrorMessage(e), variant: "destructive" }),
  });
  const dirty =
    !stock || Number(amount) !== stock.quantityG || Number(min) !== stock.minimumG || date !== (stock.expiresOn ?? "");
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <strong className="break-words">{product.name}</strong>
        {stock ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={"Usuń zapas: " + product.name}
            disabled={change.isPending}
            onClick={() => {
              if (confirm("Usunąć zapas produktu " + product.name + "?")) change.mutate("remove");
            }}
          >
            <Trash2 size={16} />
          </Button>
        ) : (
          <Button variant="ghost" onClick={close}>
            Zmień
          </Button>
        )}
      </div>
      <form
        className="flex flex-wrap items-end gap-2 text-xs"
        onSubmit={(e) => {
          e.preventDefault();
          change.mutate("save");
        }}
      >
        <label className="min-w-0 flex-[1_1_100px]">
          Ilość (g)
          <Input
            type="number"
            step="any"
            min={0}
            required
            aria-label={"Ilość " + product.name + " w gramach"}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label className="min-w-0 flex-[1_1_100px]">
          Minimum (g)
          <Input type="number" step="any" min={0} required value={min} onChange={(e) => setMin(e.target.value)} />
        </label>
        <label className="min-w-0 flex-[1_1_150px]">
          Termin ważności
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <Button disabled={!dirty || change.isPending}>
          {stock ? (
            "Zapisz"
          ) : (
            <>
              <PackagePlus size={16} /> Dodaj zapas
            </>
          )}
        </Button>
      </form>
      {stock && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Zarejestruj stratę</summary>
          <div className="mt-2 flex flex-wrap gap-2">
            <Input
              type="number"
              min="0"
              step="any"
              aria-label="Wyrzucona ilość w gramach"
              placeholder="Gramy"
              className="w-28"
              value={loss}
              onChange={(e) => setLoss(e.target.value)}
            />
            <Button
              variant="outline"
              disabled={dirty || change.isPending || !(Number(loss) > 0 && Number(loss) <= stock.quantityG)}
              onClick={() => change.mutate("discard")}
            >
              Odlicz i zapisz stratę
            </Button>
          </div>
        </details>
      )}
    </div>
  );
}
