import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Star, Trash2, Apple, Tag as TagIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { productsApi, tagsApi, getErrorMessage } from "@/lib/api";
import { formatNumber, formatPLN, cn } from "@/lib/utils";
import { ProductDialog } from "@/components/products/ProductDialog";
import { useToast } from "@/components/ui/toast";

export function ProductsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [tagId, setTagId] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const productsQ = useQuery({
    queryKey: ["products", { search, tagId }],
    queryFn: () =>
      productsApi.list({
        search: search.trim() || undefined,
        tagId: tagId ?? undefined,
      }),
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
    return [...productsQ.data].sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [productsQ.data]);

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
          <Button onClick={openAdd}>
            <Plus className="h-4 w-4" /> Nowy produkt
          </Button>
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
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setTagId(null)}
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
                onClick={() => setTagId(t.id)}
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
        <div className="text-sm text-muted-foreground">Ładowanie…</div>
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
                    className={cn("h-8 w-8", p.isFavorite ? "text-yellow-500" : "text-muted-foreground")}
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
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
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

      <ProductDialog open={open} onOpenChange={setOpen} productId={editingId} />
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
