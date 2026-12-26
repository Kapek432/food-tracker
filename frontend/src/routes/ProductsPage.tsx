import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Star, Trash2, Apple, Tag as TagIcon, Sparkles, Barcode } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { productsApi, tagsApi, getErrorMessage } from "@/lib/api";
import { formatNumber, formatPLN, cn } from "@/lib/utils";
import { ProductDialog } from "@/components/products/ProductDialog";
import { AIProductDialog } from "@/components/products/AIProductDialog";
import { BarcodeProductDialog } from "@/components/products/BarcodeProductDialog";
import { useToast } from "@/components/ui/toast";
import { useDebouncedValue } from "@/lib/hooks";

export function ProductsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [tagId, setTagId] = useState<number | null>(() => params.get("tag") ? Number(params.get("tag")) : null);
  const page = Math.max(1, Number(params.get("page") ?? 1) || 1);
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const [open, setOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  useEffect(() => {
    const id = Number(params.get("edit"));
    if (!Number.isInteger(id) || id <= 0) return;
    setEditingId(id);
    setOpen(true);
    const next = new URLSearchParams(params);
    next.delete("edit");
    setParams(next, {replace:true});
  }, [params, setParams]);

  const productsQ = useQuery({
    queryKey: ["products", { search: debouncedSearch, tagId, page }],
    queryFn: () =>
      productsApi.list({
        search: debouncedSearch || undefined,
        tagId: tagId ?? undefined,
        page,
        pageSize: 24,
      }),
    placeholderData: (previous) => previous,
  });
  const tagsQ = useQuery({ queryKey: ["tags"], queryFn: tagsApi.list });

  const favoriteM = useMutation({
    mutationFn: (id: number) => productsApi.favorite(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["products"] }),
  });

  const removeM = useMutation({
    mutationFn: (id: number) => productsApi.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      toast({ title: "Usunięto produkt" });
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const sorted = useMemo(() => {
    if (!productsQ.data) return [];
    return [...productsQ.data.items].sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [productsQ.data]);

  const updateFilters = (next: { search?: string; tagId?: number | null; page?: number }) => {
    const nextSearch = next.search ?? search;
    const nextTag = next.tagId === undefined ? tagId : next.tagId;
    const nextPage = next.page ?? 1;
    const query = new URLSearchParams();
    if (nextSearch.trim()) query.set("q", nextSearch.trim());
    if (nextTag) query.set("tag", String(nextTag));
    if (nextPage > 1) query.set("page", String(nextPage));
    setParams(query, { replace: true });
  };

  const openAdd = () => {
    setEditingId(null);
    setOpen(true);
  };
  const openEdit = (id: number) => {
    setEditingId(id);
    setOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Produkty"
        description="Baza produktów z makrami, tagami, porcjami i cenami."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setBarcodeOpen(true)}>
              <Barcode className="h-4 w-4" /> Skanuj EAN
            </Button>
            <Button variant="outline" onClick={() => setAiOpen(true)}>
              <Sparkles className="h-4 w-4" /> Dodaj z AI
            </Button>
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" /> Nowy produkt
            </Button>
          </div>
        }
      />

      <Card className="p-4 mb-5">
        <div className="flex flex-col md:flex-row gap-3 md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Szukaj produktów…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                updateFilters({ search: e.target.value, page: 1 });
              }}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => { setTagId(null); updateFilters({ tagId: null, page: 1 }); }}
              className={cn(
                "px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
                tagId === null
                  ? "bg-primary/15 border-primary text-primary"
                  : "border-border text-muted-foreground hover:bg-accent",
              )}
            >
              Wszystkie
            </button>
            {tagsQ.data?.map((t) => (
              <button
                key={t.id}
                onClick={() => { setTagId(t.id); updateFilters({ tagId: t.id, page: 1 }); }}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
                  tagId === t.id
                    ? "bg-primary/15 border-primary text-primary"
                    : "border-border text-muted-foreground hover:bg-accent",
                )}
              >
                {t.name}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {productsQ.isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Ładowanie produktów">{Array.from({ length: 6 }, (_, index) => <div key={index} className="h-44 animate-pulse rounded-lg bg-muted" />)}</div>
      ) : productsQ.isError ? (
        <EmptyState title="Nie udało się wczytać produktów" description={getErrorMessage(productsQ.error)} action={<Button onClick={() => productsQ.refetch()}>Spróbuj ponownie</Button>} />
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={<Apple className="h-10 w-10" />}
          title="Brak produktów"
          description={search || tagId ? "Spróbuj zmienić filtry." : "Dodaj swój pierwszy produkt."}
          action={
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" /> Nowy produkt
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {sorted.map((p) => (
            <Card
              key={p.id}
              className="p-4 hover:shadow-md transition-shadow cursor-pointer"
              onClick={() => openEdit(p.id)}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="min-w-0">
                  <div className="font-semibold leading-tight truncate">{p.name}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {formatNumber(p.caloriesPer100g, 0)} kcal / 100 g
                  </div>
                </div>
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn("min-h-11 min-w-11", p.isFavorite ? "text-yellow-500" : "text-muted-foreground")}
                    aria-label={p.isFavorite ? `Usuń ${p.name} z ulubionych` : `Dodaj ${p.name} do ulubionych`}
                    onClick={(e) => {
                      e.stopPropagation();
                      favoriteM.mutate(p.id);
                    }}
                  >
                    <Star className={cn("h-4 w-4", p.isFavorite && "fill-current")} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                    aria-label={`Usuń produkt ${p.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Usunąć produkt "${p.name}"?`)) removeM.mutate(p.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 mb-3">
                <Macro label="Białko" value={p.proteinPer100g} colorVar="var(--macro-protein)" />
                <Macro label="Tłuszcz" value={p.fatPer100g} colorVar="var(--macro-fat)" />
                <Macro label="Węglow." value={p.carbsPer100g} colorVar="var(--macro-carbs)" />
              </div>

              {p.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 mb-3">
                  {p.tags.map((t) => (
                    <Badge key={t.id} variant="secondary" className="text-[10px]">
                      <TagIcon className="h-2.5 w-2.5" />
                      {t.name}
                    </Badge>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border">
                <span>
                  {p.portions.length > 0
                    ? `${p.portions.length} ${p.portions.length === 1 ? "porcja" : "porcje"}`
                    : "Brak porcji"}
                </span>
                <span>
                  {p.pricePer100g !== null ? `${formatPLN(p.pricePer100g)} / 100 g` : "Brak ceny"}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {productsQ.data && productsQ.data.total > productsQ.data.pageSize && (
        <div className="mt-5 flex items-center justify-center gap-3" aria-label="Paginacja produktów">
          <Button variant="outline" disabled={page <= 1} onClick={() => updateFilters({ page: page - 1 })}>
            Poprzednia
          </Button>
          <span className="text-sm text-muted-foreground">
            Strona {page} z {Math.ceil(productsQ.data.total / productsQ.data.pageSize)}
          </span>
          <Button
            variant="outline"
            disabled={page * productsQ.data.pageSize >= productsQ.data.total}
            onClick={() => updateFilters({ page: page + 1 })}
          >
            Następna
          </Button>
        </div>
      )}

      <ProductDialog open={open} onOpenChange={setOpen} productId={editingId} />
      <AIProductDialog open={aiOpen} onOpenChange={setAiOpen} />
      <BarcodeProductDialog
        open={barcodeOpen}
        onOpenChange={setBarcodeOpen}
        onLocalProduct={(product) => { setEditingId(product.id); setOpen(true); }}
      />
    </>
  );
}

function Macro({ label, value, colorVar }: { label: string; value: number; colorVar: string }) {
  return (
    <div className="rounded-md bg-muted/50 px-2 py-1.5">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold tabular-nums" style={{ color: `hsl(${colorVar})` }}>
        {formatNumber(value, 1)} g
      </div>
    </div>
  );
}
