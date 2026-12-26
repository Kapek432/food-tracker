import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { normalizeFood } from "@/lib/dishes";
import { Apple, Beef, Carrot, Milk, Wheat, Check, ChevronLeft, ChevronRight, ClipboardCopy, ListPlus, PackageCheck, Plus, Printer, RefreshCw, ShoppingCart, Trash2, Warehouse } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { getErrorMessage, pantryApi, shoppingApi, storesApi, type SavedShoppingItem, type ShoppingUnit } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { endOfWeekISO, formatDateHuman, formatNumber, formatPLN, shiftDay, startOfWeekISO, todayISO } from "@/lib/utils";

const UNIT_LABEL: Record<ShoppingUnit, string> = { GRAM: "g", PIECE: "szt.", PACKAGE: "opak." };

export function ShoppingListPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const today = todayISO();
  const [from, setFrom] = useState(params.get("from") || startOfWeekISO(today));
  const [to, setTo] = useState(params.get("to") || endOfWeekISO(today));
  const listId = params.get("list") ? Number(params.get("list")) : null;

  const listsQ = useQuery({ queryKey: ["shopping-lists"], queryFn: shoppingApi.lists });
  const listQ = useQuery({
    queryKey: ["shopping-list", listId],
    queryFn: () => shoppingApi.getList(listId!),
    enabled: Boolean(listId),
  });
  const previewQ = useQuery({
    queryKey: ["shopping-preview", from, to],
    queryFn: () => shoppingApi.get(from, to),
    enabled: !listId,
  });
  const storesQ = useQuery({ queryKey: ["stores"], queryFn: storesApi.list });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["shopping-list", listId] });
    qc.invalidateQueries({ queryKey: ["shopping-lists"] });
  };

  const createM = useMutation({
    mutationFn: () => shoppingApi.createList({ from, to, name: `Zakupy ${from} – ${to}` }),
    onSuccess: (list) => {
      invalidate();
      const next = new URLSearchParams(params);
      next.set("list", String(list.id));
      next.set("from", from);
      next.set("to", to);
      setParams(next);
      toast({ title: "Utworzono roboczą listę zakupów" });
    },
    onError: (error) => toast({ title: "Błąd", description: getErrorMessage(error), variant: "destructive" }),
  });

  const itemM = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Parameters<typeof shoppingApi.updateItem>[1] }) => shoppingApi.updateItem(id, data),
    onSuccess: invalidate,
    onError: (error) => toast({ title: "Błąd zapisu", description: getErrorMessage(error), variant: "destructive" }),
  });
  const removeItemM = useMutation({ mutationFn: shoppingApi.removeItem, onSuccess: invalidate });
  const regenerateM = useMutation({ mutationFn: () => shoppingApi.regenerate(listId!), onSuccess: () => { invalidate(); toast({ title: "Odświeżono pozycje z planu" }); } });
  const clearM = useMutation({ mutationFn: () => shoppingApi.clearChecked(listId!), onSuccess: (data) => { invalidate(); toast({ title: `Usunięto ${data.removed} kupionych pozycji` }); } });
  const finishM = useMutation({
    mutationFn: () => pantryApi.completeShopping(listId!, true),
    onError: error=>toast({title:getErrorMessage(error),variant:"destructive"}),
    onSuccess: (data) => {
      invalidate();
      qc.invalidateQueries({ queryKey: ["pantry"] });
      qc.invalidateQueries({queryKey:["shopping-preview"]});
      toast({ title: "Zakupy zakończone", description: `Dodano ${formatNumber(data.addedGrams, 0)} g do spiżarni.` });
    },
  });

  const changeRange = (nextFrom: string, nextTo: string) => {
    setFrom(nextFrom); setTo(nextTo);
    const next = new URLSearchParams({ from: nextFrom, to: nextTo });
    setParams(next, { replace: true });
  };

  const activeItems = listQ.data?.items ?? [];
  const groups = useMemo(() => {
    const map = new Map<string, SavedShoppingItem[]>();
    for (const item of activeItems) {
      const key = item.store?.name ?? "Bez przypisanego sklepu";
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return Array.from(map.entries());
  }, [activeItems]);

  const copyText = async () => {
    if (!listQ.data) return;
    const lines = [`${listQ.data.name ?? "Lista zakupów"}`];
    for (const [store, items] of groups) {
      lines.push("", `## ${store}`);
      for (const item of items) lines.push(`- [${item.checked ? "x" : " "}] ${item.product?.name ?? item.manualName}: ${formatNumber(item.quantity, 1)} ${UNIT_LABEL[item.unit]}`);
    }
    await navigator.clipboard.writeText(lines.join("\n"));
    toast({ title: "Skopiowano listę" });
  };

  return (
    <>
      <PageHeader
        title="Lista zakupów"
        description="Zapisana lista pozostaje niezależna od późniejszych zmian planu."
        actions={<>
          <Button variant="outline" asChild><Link to="/pantry"><Warehouse className="h-4 w-4" /> Spiżarnia</Link></Button>
          {listQ.data && <Button variant="outline" onClick={copyText}><ClipboardCopy className="h-4 w-4" /> Kopiuj</Button>}
          {listQ.data && <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> Drukuj</Button>}
        </>}
      />

      <Card className="mb-5 p-4 print:hidden">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-2">
            <select
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              value={listId ? String(listId) : "new"}
              onChange={(event) => {
                if (event.target.value === "new") changeRange(startOfWeekISO(today), endOfWeekISO(today));
                else setParams({ list: event.target.value });
              }}
              aria-label="Wybierz zapisaną listę"
            >
              <option value="new">Nowa lista z planu…</option>
              {listsQ.data?.map((list) => <option key={list.id} value={list.id}>{list.name ?? `Lista #${list.id}`} · {list.status}</option>)}
            </select>
          </div>
          {!listId && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="icon" aria-label="Poprzedni tydzień" onClick={() => changeRange(shiftDay(from, -7), shiftDay(to, -7))}><ChevronLeft className="h-4 w-4" /></Button>
              <div className="min-w-[210px] text-center text-sm font-medium">{formatDateHuman(from)} → {formatDateHuman(to)}</div>
              <Button variant="outline" size="icon" aria-label="Następny tydzień" onClick={() => changeRange(shiftDay(from, 7), shiftDay(to, 7))}><ChevronRight className="h-4 w-4" /></Button>
              <Button onClick={() => createM.mutate()} disabled={createM.isPending || !previewQ.data?.items.length}><ListPlus className="h-4 w-4" /> Utwórz listę roboczą</Button>
            </div>
          )}
          {listQ.data && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => regenerateM.mutate()} disabled={regenerateM.isPending}><RefreshCw className="h-4 w-4" /> Wygeneruj ponownie</Button>
              <Button variant="outline" onClick={() => { if (confirm("Usunąć wszystkie odhaczone pozycje?")) clearM.mutate(); }}><Trash2 className="h-4 w-4" /> Usuń kupione</Button>
              <Button disabled={finishM.isPending || listQ.data?.status==="DONE"} onClick={() => { if (confirm("Dodać odhaczone zakupy do spiżarni i zakończyć listę?")) finishM.mutate(); }}><PackageCheck className="h-4 w-4" /> Zakończ zakupy</Button>
            </div>
          )}
        </div>
      </Card>

      {!listId ? (
        previewQ.isLoading ? <ShoppingSkeleton /> : !previewQ.data?.items.length ? (
          <EmptyState icon={<ShoppingCart className="h-10 w-10" />} title="Brak produktów w planie" description="Dodaj posiłki do planera lub dziennika w wybranym okresie." />
        ) : (
          <Card><CardHeader><CardTitle className="text-base">Podgląd przed utworzeniem</CardTitle></CardHeader><CardContent className="space-y-2">
            {previewQ.data.items.map((item) => (
              <div key={item.product.id} className="flex items-center justify-between gap-3 border-b border-border py-2 last:border-0">
                <ProductSymbol name={item.product.name} />
                <div className="min-w-0 flex-1"><div className="text-sm font-medium">{item.product.name}</div><div className="text-xs text-muted-foreground">potrzeba {formatNumber(item.totalGrams, 0)} g · w spiżarni {formatNumber(item.pantryGrams, 0)} g</div></div>
                <div className="text-right text-sm"><div className="font-semibold">{item.suggestedPackage ? `${item.suggestedPackage.count} × ${item.suggestedPackage.name}` : `${formatNumber(item.toBuyGrams, 0)} g`}</div><div className="text-xs text-muted-foreground">{item.estCost != null ? formatPLN(item.estCost) : "brak ceny"}</div></div>
              </div>
            ))}
          </CardContent></Card>
        )
      ) : listQ.isLoading ? <ShoppingSkeleton /> : listQ.isError ? (
        <EmptyState title="Nie udało się wczytać listy" description={getErrorMessage(listQ.error)} action={<Button onClick={() => listQ.refetch()}>Spróbuj ponownie</Button>} />
      ) : listQ.data ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant="muted">{listQ.data.status}</Badge>
            <span>{formatDateHuman(listQ.data.fromDate.slice(0, 10))} → {formatDateHuman(listQ.data.toDate.slice(0, 10))}</span>
            <span>· {activeItems.filter((item) => item.checked).length}/{activeItems.length} kupionych</span>
          </div>
          <ManualItemForm listId={listQ.data.id} onSaved={invalidate} />
          {activeItems.length === 0 ? <EmptyState title="Lista jest pusta" description="Dodaj ręczną pozycję lub wygeneruj listę ponownie." /> : groups.map(([store, items]) => (
            <Card key={store}>
              <CardHeader><CardTitle className="text-base">{store} <Badge variant="muted">{items.length}</Badge></CardTitle></CardHeader>
              <CardContent className="space-y-1">
                {items.map((item) => (
                  <ShoppingRow key={item.id} item={item} stores={storesQ.data ?? []} onUpdate={(data) => itemM.mutate({ id: item.id, data })} onRemove={() => removeItemM.mutate(item.id)} />
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}
    </>
  );
}

function ShoppingRow({ item, stores, onUpdate, onRemove }: { item: SavedShoppingItem; stores: { id: number; name: string }[]; onUpdate: (data: Parameters<typeof shoppingApi.updateItem>[1]) => void; onRemove: () => void }) {
  return (
    <div className={`grid grid-cols-[auto_1fr] gap-3 rounded-md border border-border p-3 sm:grid-cols-[auto_1fr_110px_110px_150px_auto] sm:items-center ${item.checked ? "opacity-60" : ""}`}>
      <button className={`grid min-h-11 min-w-11 place-items-center rounded-full border transition-colors ${item.checked ? "border-primary bg-primary text-primary-foreground" : "border-border"}`} onClick={() => onUpdate({ checked: !item.checked })} aria-label={item.checked ? "Oznacz jako niekupione" : "Oznacz jako kupione"}>{item.checked ? <Check className="size-5 animate-fade-in" /> : <ProductSymbol name={item.product?.name ?? item.manualName ?? ""} />}</button>
      <div className="min-w-0"><div className={`font-medium ${item.checked ? "line-through" : ""}`}>{item.product?.name ?? item.manualName}</div><div className="text-xs text-muted-foreground">{item.requiredGrams != null ? `plan: ${formatNumber(item.requiredGrams, 0)} g` : "pozycja ręczna"}{item.product?.pantryStock ? ` · zapas ${formatNumber(item.product.pantryStock.quantityG, 0)} g` : ""}</div></div>
      <Input aria-label="Ilość" type="number" min="0.01" step="0.1" defaultValue={item.quantity} onBlur={(event) => { const value = Number(event.target.value); if (value > 0 && value !== item.quantity) onUpdate({ quantity: value }); }} />
      <select className="h-10 rounded-md border border-input bg-background px-2 text-sm" aria-label="Jednostka" value={item.unit} onChange={(event) => onUpdate({ unit: event.target.value as ShoppingUnit })}><option value="GRAM">gramy</option><option value="PIECE">sztuki</option><option value="PACKAGE">opakowania</option></select>
      <select className="h-10 rounded-md border border-input bg-background px-2 text-sm" aria-label="Sklep" value={item.storeId ?? ""} onChange={(event) => onUpdate({ storeId: event.target.value ? Number(event.target.value) : null })}><option value="">Bez sklepu</option>{stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}</select>
      <Button variant="ghost" size="icon" onClick={onRemove} aria-label="Usuń pozycję" className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
    </div>
  );
}

function ManualItemForm({ listId, onSaved }: { listId: number; onSaved: () => void }) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const addM = useMutation({
    mutationFn: () => shoppingApi.addItem(listId, { manualName: name.trim(), quantity: Number(quantity), unit: "PIECE" }),
    onSuccess: () => { setName(""); setQuantity("1"); onSaved(); },
    onError: (error) => toast({ title: "Błąd", description: getErrorMessage(error), variant: "destructive" }),
  });
  return <Card className="p-3 print:hidden"><form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); if (name.trim() && Number(quantity) > 0) addM.mutate(); }}><Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ręczna pozycja, np. worki na śmieci" aria-label="Nazwa nowej pozycji" /><Input className="sm:w-28" type="number" min="0.01" step="0.1" value={quantity} onChange={(event) => setQuantity(event.target.value)} aria-label="Ilość" /><Button type="submit" disabled={!name.trim() || addM.isPending}><Plus className="h-4 w-4" /> Dodaj</Button></form></Card>;
}

function ShoppingSkeleton() {
  return <div className="space-y-3" aria-label="Ładowanie listy zakupów">{[1, 2, 3].map((item) => <div key={item} className="h-24 animate-pulse rounded-lg bg-muted" />)}</div>;
}

function ProductSymbol({ name }: { name: string }) {
  const product = normalizeFood(name);
  const [Icon, color] = /kurcz|schab|mieso|szynk|poledwic|losos|ryba|wieprz/.test(product) ? [Beef, "text-rose-500"]
    : /mleko|twarog|kefir|jogurt|ser|gouda|skyr/.test(product) ? [Milk, "text-macro-protein"]
    : /maka|makaron|platki|tortilla|ryz|chleb|kasza|bulka/.test(product) ? [Wheat, "text-macro-fat"]
    : /jablko|banan|gruszka|malin|sliwk/.test(product) ? [Apple, "text-primary"]
    : /marchew|pomidor|ogorek|kapusta|cukini|burak|ziemniak|cebula/.test(product) ? [Carrot, "text-orange-500"]
    : [ShoppingCart, "text-muted-foreground"];
  return <Icon className={"size-5 shrink-0 " + color} aria-hidden />;
}
