import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Sparkles,
  Loader2,
  Trash2,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  PackagePlus,
  AlertCircle,
} from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { ProductDialog } from "@/components/products/ProductDialog";
import {
  aiApi,
  mealsApi,
  productsApi,
  getErrorMessage,
  type Product,
  type SuggestMealRequest,
  type SuggestMealItem,
  type SuggestMealTaste,
} from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { cn, formatNumber, gramsToInput, parseGramsInput } from "@/lib/utils";

interface SuggestMealDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ReviewRow {
  id: string;
  aiName: string;
  productId: number | null;
  grams: string;
  isFromDatabase: boolean;
  suggestedMacros: SuggestMealItem["suggestedMacros"];
}

const TASTE_OPTIONS: { value: SuggestMealTaste; label: string }[] = [
  { value: "any", label: "Bez preferencji" },
  { value: "salty", label: "Słono" },
  { value: "sweet", label: "Słodko" },
  { value: "both", label: "Mix" },
];

export function SuggestMealDialog({ open, onOpenChange }: SuggestMealDialogProps) {
  const qc = useQueryClient();
  const { toast } = useToast();

  const [step, setStep] = useState<"preferences" | "review">("preferences");
  const [taste, setTaste] = useState<SuggestMealTaste>("any");
  const [ingredientHints, setIngredientHints] = useState("");
  const [notes, setNotes] = useState("");
  const [suggestionId, setSuggestionId] = useState<string | null>(null);
  const [mealName, setMealName] = useState("");
  const [description, setDescription] = useState("");
  const [prepPortions, setPrepPortions] = useState(1);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [lastRequest, setLastRequest] = useState<SuggestMealRequest | null>(null);
  const [feedbackRating, setFeedbackRating] = useState<"up" | "down" | null>(null);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [creatingForRowId, setCreatingForRowId] = useState<string | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const productsQ = useQuery({
    queryKey: ["products"],
    queryFn: () => productsApi.list(),
    enabled: open,
  });

  useEffect(() => {
    if (!open) {
      setStep("preferences");
      setTaste("any");
      setIngredientHints("");
      setNotes("");
      setSuggestionId(null);
      setMealName("");
      setDescription("");
      setPrepPortions(1);
      setRows([]);
      setLastRequest(null);
      setFeedbackRating(null);
      setFeedbackComment("");
      setFeedbackSent(false);
      setGenerateError(null);
    }
  }, [open]);

  const applySuggestion = (data: Awaited<ReturnType<typeof aiApi.suggestMeal>>) => {
    setSuggestionId(data.suggestionId);
    setMealName(data.suggestion.name);
    setDescription(data.suggestion.description);
    setRows(
      data.suggestion.items.map((it, i) => ({
        id: `${data.suggestionId}-${i}`,
        aiName: it.name,
        productId: it.match?.productId ?? null,
        grams: gramsToInput(it.grams),
        isFromDatabase: it.isFromDatabase,
        suggestedMacros: it.suggestedMacros,
      })),
    );
    setFeedbackRating(null);
    setFeedbackComment("");
    setFeedbackSent(false);
    setStep("review");
  };

  const buildRequest = (extra?: Partial<SuggestMealRequest>): SuggestMealRequest => ({
    taste,
    ingredientHints: ingredientHints.trim() || undefined,
    notes: notes.trim() || undefined,
    ...extra,
  });

  const suggest = useMutation({
    mutationFn: (req: SuggestMealRequest) => aiApi.suggestMeal(req),
    onSuccess: (data, variables) => {
      setLastRequest(variables);
      setGenerateError(null);
      applySuggestion(data);
    },
    onError: (err) => {
      const msg = getErrorMessage(err);
      setGenerateError(msg);
      toast({ title: "Błąd AI", description: msg, variant: "destructive" });
    },
  });

  const sendFeedback = useMutation({
    mutationFn: () => {
      if (!suggestionId || !feedbackRating || !lastRequest) {
        throw new Error("Brak danych feedbacku");
      }
      return aiApi.suggestMealFeedback({
        suggestionId,
        rating: feedbackRating,
        comment: feedbackComment.trim() || undefined,
        request: lastRequest as unknown as Record<string, unknown>,
        suggestion: {
          name: mealName,
          description,
          items: rows.map((r) => ({
            name: r.aiName,
            grams: parseGramsInput(r.grams),
            productId: r.productId,
          })),
        },
      });
    },
    onSuccess: () => setFeedbackSent(true),
    onError: (err) =>
      toast({ title: "Nie zapisano opinii", description: getErrorMessage(err), variant: "destructive" }),
  });

  const createMeal = useMutation({
    mutationFn: () => {
      const items = rows
        .filter((r) => r.productId !== null && parseGramsInput(r.grams) > 0)
        .map((r) => ({
          productId: r.productId as number,
          grams: parseGramsInput(r.grams),
        }));
      if (!mealName.trim()) throw new Error("Podaj nazwę posiłku");
      if (items.length === 0) throw new Error("Dodaj co najmniej jeden składnik z wagą");
      return mealsApi.create({
        name: mealName.trim(),
        prepPortions: Math.max(0.01, prepPortions),
        items,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["meals"] });
      toast({ title: "Utworzono posiłek", description: mealName.trim() });
      onOpenChange(false);
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const handleGenerate = () => {
    const req = buildRequest();
    setLastRequest(req);
    suggest.mutate(req);
  };

  const handleRegenerate = async () => {
    if (feedbackRating === "down" && !feedbackSent && suggestionId) {
      await sendFeedback.mutateAsync().catch(() => undefined);
    }
    const prevItems = rows
      .map((r) => ({ name: r.aiName, grams: parseGramsInput(r.grams) || 0 }))
      .filter((i) => i.grams > 0);
    const req = buildRequest({
      previousFeedback: feedbackComment.trim() || (feedbackRating === "down" ? "Nie podoba mi się propozycja" : undefined),
      previousSuggestion: {
        name: mealName,
        description,
        items: prevItems,
      },
    });
    setLastRequest(req);
    suggest.mutate(req);
  };

  const handleFeedback = (rating: "up" | "down") => {
    setFeedbackRating(rating);
    if (rating === "up" && suggestionId && lastRequest && !feedbackSent) {
      sendFeedback.mutate();
    }
  };

  const products = productsQ.data ?? [];
  const validCount = rows.filter((r) => r.productId !== null && parseGramsInput(r.grams) > 0).length;

  const totals = rows.reduce(
    (acc, r) => {
      const g = parseGramsInput(r.grams);
      const p = products.find((x) => x.id === r.productId);
      if (!p || g <= 0) return acc;
      const f = g / 100;
      acc.calories += p.caloriesPer100g * f;
      acc.protein += p.proteinPer100g * f;
      return acc;
    },
    { calories: 0, protein: 0 },
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" /> Zaproponuj posiłek z AI
          </DialogTitle>
          <DialogDescription>
            AI zna Twoją bazę i posiłki, ale może też zaproponować nowe, kreatywne składniki — dodasz je do
            bazy jednym kliknięciem.
          </DialogDescription>
        </DialogHeader>

        {step === "preferences" && (
          <PreferencesStep
            taste={taste}
            setTaste={setTaste}
            ingredientHints={ingredientHints}
            setIngredientHints={setIngredientHints}
            notes={notes}
            setNotes={setNotes}
            generateError={generateError}
            isPending={suggest.isPending}
            onCancel={() => onOpenChange(false)}
            onGenerate={handleGenerate}
          />
        )}

        {step === "review" && (
          <ReviewStep
            mealName={mealName}
            setMealName={setMealName}
            description={description}
            setDescription={setDescription}
            prepPortions={prepPortions}
            setPrepPortions={setPrepPortions}
            rows={rows}
            setRows={setRows}
            products={products}
            totals={totals}
            validCount={validCount}
            feedbackRating={feedbackRating}
            feedbackComment={feedbackComment}
            setFeedbackComment={setFeedbackComment}
            onFeedback={handleFeedback}
            onRegenerate={handleRegenerate}
            isRegenerating={suggest.isPending}
            isCreating={createMeal.isPending}
            onBack={() => setStep("preferences")}
            onCreate={() => createMeal.mutate()}
            onAddToBase={setCreatingForRowId}
          />
        )}
      </DialogContent>

      {creatingForRowId &&
        (() => {
          const row = rows.find((r) => r.id === creatingForRowId);
          if (!row) return null;
          return (
            <ProductDialog
              open={true}
              onOpenChange={(o) => {
                if (!o) setCreatingForRowId(null);
              }}
              productId={null}
              initialName={row.aiName}
              initialMacros={row.suggestedMacros}
              onSaved={(saved) => {
                setRows((rs) =>
                  rs.map((r) => (r.id === row.id ? { ...r, productId: saved.id } : r)),
                );
                setCreatingForRowId(null);
                toast({
                  title: "Produkt dodany",
                  description: `${saved.name} przypisany do składnika.`,
                });
              }}
            />
          );
        })()}
    </Dialog>
  );
}

function PreferencesStep({
  taste,
  setTaste,
  ingredientHints,
  setIngredientHints,
  notes,
  setNotes,
  generateError,
  isPending,
  onCancel,
  onGenerate,
}: {
  taste: SuggestMealTaste;
  setTaste: (t: SuggestMealTaste) => void;
  ingredientHints: string;
  setIngredientHints: (s: string) => void;
  notes: string;
  setNotes: (s: string) => void;
  generateError: string | null;
  isPending: boolean;
  onCancel: () => void;
  onGenerate: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Smak</Label>
        <p className="text-xs text-muted-foreground">
          AI może mieszać produkty z Twojej bazy z nowymi pomysłami — nie musisz mieć wszystkiego w katalogu.
        </p>
        <div className="flex flex-wrap gap-2">
          {TASTE_OPTIONS.map((opt) => (
            <Button
              key={opt.value}
              type="button"
              size="sm"
              variant={taste === opt.value ? "default" : "outline"}
              onClick={() => setTaste(opt.value)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ai-ingredients">Składniki / produkty (opcjonalnie)</Label>
        <textarea
          id="ai-ingredients"
          className="w-full min-h-[72px] rounded-md border border-input bg-background px-3 py-2 text-sm"
          placeholder="np. kurczak, ryż, brokuł…"
          value={ingredientHints}
          onChange={(e) => setIngredientHints(e.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ai-notes">Dodatkowe uwagi (opcjonalnie)</Label>
        <textarea
          id="ai-notes"
          className="w-full min-h-[56px] rounded-md border border-input bg-background px-3 py-2 text-sm"
          placeholder="np. wysokobiałkowe, tanie, 4 porcje meal-prep…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      {generateError && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <div>{generateError}</div>
        </div>
      )}

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Anuluj
        </Button>
        <Button type="button" onClick={onGenerate} disabled={isPending}>
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Generuję…
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" /> Generuj propozycję
            </>
          )}
        </Button>
      </DialogFooter>
    </div>
  );
}

function ReviewStep({
  mealName,
  setMealName,
  description,
  setDescription,
  prepPortions,
  setPrepPortions,
  rows,
  setRows,
  products,
  totals,
  validCount,
  feedbackRating,
  feedbackComment,
  setFeedbackComment,
  onFeedback,
  onRegenerate,
  isRegenerating,
  isCreating,
  onBack,
  onCreate,
  onAddToBase,
}: {
  mealName: string;
  setMealName: (s: string) => void;
  description: string;
  setDescription: (s: string) => void;
  prepPortions: number;
  setPrepPortions: (n: number) => void;
  rows: ReviewRow[];
  setRows: React.Dispatch<React.SetStateAction<ReviewRow[]>>;
  products: Product[];
  totals: { calories: number; protein: number };
  validCount: number;
  feedbackRating: "up" | "down" | null;
  feedbackComment: string;
  setFeedbackComment: (s: string) => void;
  onFeedback: (r: "up" | "down") => void;
  onRegenerate: () => void;
  isRegenerating: boolean;
  isCreating: boolean;
  onBack: () => void;
  onCreate: () => void;
  onAddToBase: (rowId: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="meal-name-ai">Nazwa posiłku</Label>
        <Input id="meal-name-ai" value={mealName} onChange={(e) => setMealName(e.target.value)} />
        <Label htmlFor="meal-desc-ai">Opis (AI)</Label>
        <textarea
          id="meal-desc-ai"
          className="w-full min-h-[48px] rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="flex items-center gap-3">
          <Label htmlFor="prep-portions" className="shrink-0">
            Porcje (meal-prep)
          </Label>
          <Input
            id="prep-portions"
            type="number"
            min="0.01"
            step="any"
            className="w-24"
            value={prepPortions}
            onChange={(e) => setPrepPortions(Math.max(0.01, Number(e.target.value) || 1))}
          />
          <p className="text-xs text-muted-foreground">
            Dowolny ułamek (np. 0.5, 2.5).
          </p>
        </div>
        {validCount > 0 && (
          <p className="text-xs text-muted-foreground">
            Szacunkowo: {formatNumber(totals.calories, 0)} kcal · B {formatNumber(totals.protein, 1)} g
          </p>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4">Brak składników w propozycji.</p>
      ) : (
        <div className="space-y-2 max-h-[40vh] overflow-y-auto pr-1">
          {rows.map((row, idx) => (
            <SuggestRow
              key={row.id}
              row={row}
              products={products}
              onChange={(patch) =>
                setRows((rs) => rs.map((r, i) => (i === idx ? { ...r, ...patch } : r)))
              }
              onRemove={() => setRows((rs) => rs.filter((_, i) => i !== idx))}
              onAddToBase={() => onAddToBase(row.id)}
            />
          ))}
        </div>
      )}

      <div className="rounded-md border border-border p-3 space-y-2 bg-muted/20">
        <Label className="text-sm">Opinia o propozycji</Label>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={feedbackRating === "up" ? "default" : "outline"}
            onClick={() => onFeedback("up")}
          >
            <ThumbsUp className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant={feedbackRating === "down" ? "default" : "outline"}
            onClick={() => onFeedback("down")}
          >
            <ThumbsDown className="h-4 w-4" />
          </Button>
        </div>
        <textarea
          className="w-full min-h-[48px] rounded-md border border-input bg-background px-3 py-2 text-sm"
          placeholder="Co zmienić przy kolejnej propozycji? (opcjonalnie)"
          value={feedbackComment}
          onChange={(e) => setFeedbackComment(e.target.value)}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onRegenerate}
          disabled={isRegenerating}
        >
          {isRegenerating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Generuj ponownie
        </Button>
      </div>

      <DialogFooter className="flex-wrap gap-2">
        <Button type="button" variant="ghost" onClick={onBack}>
          Wróć do ustawień
        </Button>
        <Button type="button" variant="outline" onClick={onRegenerate} disabled={isRegenerating}>
          {isRegenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Inna propozycja
        </Button>
        <Button type="button" onClick={onCreate} disabled={validCount === 0 || !mealName.trim() || isCreating}>
          {isCreating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Zapisuję…
            </>
          ) : (
            "Utwórz posiłek"
          )}
        </Button>
      </DialogFooter>
    </div>
  );
}

function SuggestRow({
  row,
  products,
  onChange,
  onRemove,
  onAddToBase,
}: {
  row: ReviewRow;
  products: Product[];
  onChange: (patch: Partial<ReviewRow>) => void;
  onRemove: () => void;
  onAddToBase: () => void;
}) {
  const isMatched = row.productId !== null && products.some((p) => p.id === row.productId);
  return (
    <div
      className={cn(
        "rounded-md border p-2.5",
        isMatched ? "border-border bg-card" : "border-amber-500/40 bg-amber-500/5",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5 flex-wrap">
            <Sparkles className="h-3 w-3" /> AI:{" "}
            <span className="text-foreground font-medium">{row.aiName}</span>
            {isMatched ? (
              <Badge variant="muted" className="text-[9px]">
                w bazie
              </Badge>
            ) : (
              <Badge variant="muted" className="text-[9px] border-primary/30 text-primary">
                nowy pomysł
              </Badge>
            )}
            {!isMatched && row.suggestedMacros.caloriesPer100g !== null && (
              <Badge variant="muted" className="text-[9px]">
                ~{formatNumber(row.suggestedMacros.caloriesPer100g, 0)} kcal/100g
              </Badge>
            )}
          </div>
          <div className="grid grid-cols-[1fr_90px_auto] gap-2 items-center">
            <select
              className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm"
              value={row.productId ?? ""}
              onChange={(e) =>
                onChange({ productId: e.target.value ? Number(e.target.value) : null })
              }
            >
              <option value="">— wybierz produkt —</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <GramsInput value={row.grams} onChange={(grams) => onChange({ grams })} />
            <span className="text-xs text-muted-foreground">g</span>
          </div>
          {!isMatched && (
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] text-amber-600 dark:text-amber-400">
                Nowy składnik AI — dodaj do bazy z szacowanymi makrami lub wybierz inny produkt.
              </span>
              <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={onAddToBase}>
                <PackagePlus className="h-3.5 w-3.5" /> Dodaj do bazy
              </Button>
            </div>
          )}
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={onRemove} className="h-7 w-7 -mr-1">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

