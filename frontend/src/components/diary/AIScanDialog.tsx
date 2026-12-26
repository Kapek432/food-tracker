import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Sparkles, AlertCircle, Trash2, ImagePlus, Loader2, PackagePlus } from "lucide-react";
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
import {
  aiApi,
  diaryApi,
  getErrorMessage,
  productsApi,
  type Product,
  type RecognizedItem,
} from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { cn, formatNumber, gramsToInput, parseGramsInput } from "@/lib/utils";
import { ProductDialog } from "@/components/products/ProductDialog";
import { MEAL_SLOT_IDS } from "@/lib/mealSlots";

interface AIScanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: string;
  mealLabel: string;
}

interface ReviewRow {
  id: string;
  recognizedName: string;
  confidence: number | null;
  productId: number | null;
  grams: string;
  suggestedMacros: {
    caloriesPer100g: number | null;
    proteinPer100g: number | null;
    fatPer100g: number | null;
    carbsPer100g: number | null;
  };
}

export function AIScanDialog({ open, onOpenChange, date, mealLabel }: AIScanDialogProps) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<"upload" | "review">("upload");
  const [preview, setPreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>("image/jpeg");
  const [review, setReview] = useState<ReviewRow[]>([]);
  const [chosenLabel, setChosenLabel] = useState<string>(mealLabel);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [creatingForRowId, setCreatingForRowId] = useState<string | null>(null);

  const productsQ = useQuery({ queryKey: ["products", "all"], queryFn: () => productsApi.all() });

  useEffect(() => {
    if (!open) {
      setStep("upload");
      setPreview(null);
      setImageBase64(null);
      setReview([]);
      setAnalysisError(null);
    } else {
      setChosenLabel(mealLabel);
    }
  }, [open, mealLabel]);

  const recognize = useMutation({
    mutationFn: () => {
      if (!imageBase64) throw new Error("Brak obrazu");
      return aiApi.recognize(imageBase64, mimeType);
    },
    onSuccess: (data) => {
      const rows: ReviewRow[] = data.recognized.map((r: RecognizedItem, i: number) => ({
        id: `${Date.now()}-${i}`,
        recognizedName: r.name,
        confidence: r.confidence,
        productId: r.match?.productId ?? null,
        grams: gramsToInput(r.estimatedGrams),
        suggestedMacros: r.suggestedMacros,
      }));
      setReview(rows);
      setStep("review");
      setAnalysisError(null);
      if (rows.length === 0) {
        toast({
          title: "AI nic nie rozpoznało",
          description: "Spróbuj zdjęcie w lepszym świetle.",
          variant: "destructive",
        });
      }
    },
    onError: (err) => {
      const msg = getErrorMessage(err);
      setAnalysisError(msg);
      toast({ title: "Błąd AI", description: msg, variant: "destructive" });
    },
  });

  const addToDiary = useMutation({
    mutationFn: () => {
      const items = review
        .filter((r) => r.productId !== null && parseGramsInput(r.grams) > 0)
        .map((r) => ({ productId: r.productId as number, grams: parseGramsInput(r.grams) }));
      if (items.length === 0) throw new Error("Brak prawidłowych produktów do dodania");
      return diaryApi.add({ date, mealLabel: chosenLabel, items });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["diary"] });
      qc.invalidateQueries({ queryKey: ["budget"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      toast({ title: "Dodano do dziennika" });
      onOpenChange(false);
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const handleFile = (file: File) => {
    if (file.size > 6 * 1024 * 1024) {
      toast({ title: "Zbyt duży plik", description: "Maks 6 MB", variant: "destructive" });
      return;
    }
    setMimeType(file.type || "image/jpeg");
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setPreview(dataUrl);
      const base64 = dataUrl.split(",")[1] ?? "";
      setImageBase64(base64);
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = () => {
    if (!imageBase64) return;
    recognize.mutate();
  };

  const products = productsQ.data ?? [];
  const validRowCount = review.filter((r) => r.productId !== null && parseGramsInput(r.grams) > 0).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" /> Skanuj zdjęcie posiłku
          </DialogTitle>
          <DialogDescription>
            Zrób zdjęcie talerza — AI rozpozna produkty i przygotuje wpis do dziennika.
          </DialogDescription>
        </DialogHeader>

        {step === "upload" && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ai-meal">Slot</Label>
              <select
                id="ai-meal"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={chosenLabel}
                onChange={(e) => setChosenLabel(e.target.value)}
              >
                {MEAL_SLOT_IDS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div
              className={cn(
                "rounded-lg border-2 border-dashed border-border p-6 text-center transition-colors",
                preview ? "border-primary/50" : "hover:border-primary/40 cursor-pointer",
              )}
              onClick={() => !preview && inputRef.current?.click()}
            >
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                }}
              />
              {preview ? (
                <div className="space-y-3">
                  <div className="relative mx-auto w-fit overflow-hidden rounded-lg" aria-busy={recognize.isPending}>
                    {recognize.isPending && <span className="scan-line" />}
                    <img
                    src={preview}
                    alt="Podgląd"
                    className="max-h-72 mx-auto rounded-lg shadow-md"
                    />
                  </div>
                  <div className="flex justify-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => inputRef.current?.click()}
                    >
                      <ImagePlus className="h-4 w-4" /> Zmień
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 py-6">
                  <Camera className="h-10 w-10 text-muted-foreground mx-auto" />
                  <div className="text-sm font-medium">Kliknij, by wybrać zdjęcie</div>
                  <div className="text-xs text-muted-foreground">
                    JPEG / PNG / WEBP, max 6 MB. Na telefonie otworzy się aparat.
                  </div>
                </div>
              )}
            </div>

            {analysisError && (
              <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <div>{analysisError}</div>
              </div>
            )}

            <DialogFooter>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Anuluj
              </Button>
              <Button onClick={handleAnalyze} disabled={!imageBase64 || recognize.isPending}>
                {recognize.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> AI analizuje…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" /> Analizuj zdjęcie
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === "review" && (
          <div className="space-y-4">
            {preview && (
              <div className="flex gap-3 items-start">
                <img src={preview} alt="" className="w-24 h-24 object-cover rounded-md border border-border" />
                <div className="flex-1 text-xs text-muted-foreground">
                  AI rozpoznało <strong className="text-foreground">{review.length}</strong>{" "}
                  {review.length === 1 ? "produkt" : "produktów"}. Skoryguj dopasowania i gramatury, a
                  potem dodaj do dziennika.
                </div>
              </div>
            )}

            {review.length === 0 ? (
              <div className="rounded-md border border-border bg-muted/30 p-4 text-center text-sm text-muted-foreground">
                Nic nie rozpoznano. Spróbuj wykonać ostrzejsze zdjęcie lub innym kątem.
              </div>
            ) : (
              <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
                {review.map((row, idx) => (
                  <ReviewItemRow
                    key={row.id}
                    row={row}
                    products={products}
                    onChange={(patch) =>
                      setReview((rs) =>
                        rs.map((r, i) => (i === idx ? { ...r, ...patch } : r)),
                      )
                    }
                    onRemove={() => setReview((rs) => rs.filter((_, i) => i !== idx))}
                    onAddToBase={() => setCreatingForRowId(row.id)}
                  />
                ))}
              </div>
            )}

            <DialogFooter>
              <Button variant="ghost" onClick={() => setStep("upload")}>
                Wstecz
              </Button>
              <Button
                onClick={() => addToDiary.mutate()}
                disabled={validRowCount === 0 || addToDiary.isPending}
              >
                {addToDiary.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Dodawanie…
                  </>
                ) : (
                  <>Dodaj {validRowCount} {validRowCount === 1 ? "produkt" : "produktów"}</>
                )}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>

      {creatingForRowId &&
        (() => {
          const row = review.find((r) => r.id === creatingForRowId);
          if (!row) return null;
          return (
            <ProductDialog
              open={true}
              onOpenChange={(o) => {
                if (!o) setCreatingForRowId(null);
              }}
              productId={null}
              initialName={row.recognizedName}
              initialMacros={row.suggestedMacros}
              onSaved={(saved) => {
                setReview((rs) =>
                  rs.map((r) => (r.id === row.id ? { ...r, productId: saved.id } : r)),
                );
                setCreatingForRowId(null);
                toast({
                  title: "Produkt dodany do bazy",
                  description: `${saved.name} został wybrany w wierszu.`,
                });
              }}
            />
          );
        })()}
    </Dialog>
  );
}

function ReviewItemRow({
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
  const product = products.find((p) => p.id === row.productId);
  const isMatched = !!product;
  const hasSuggestedMacros = row.suggestedMacros.caloriesPer100g !== null;
  return (
    <div
      className={cn(
        "rounded-md border p-2.5",
        isMatched ? "border-border bg-card" : "border-amber-500/40 bg-amber-500/5",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1 flex-wrap">
            <Sparkles className="h-3 w-3" /> AI:{" "}
            <span className="text-foreground font-medium">{row.recognizedName}</span>
            {row.confidence !== null && (
              <Badge variant="muted" className="text-[9px]">
                {formatNumber(row.confidence * 100, 0)}%
              </Badge>
            )}
            {hasSuggestedMacros && !isMatched && (
              <Badge variant="muted" className="text-[9px]">
                ~{formatNumber(row.suggestedMacros.caloriesPer100g ?? 0, 0)} kcal/100g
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
            <div className="mt-1.5 flex items-center justify-between gap-2 flex-wrap">
              <div className="text-[11px] text-amber-600 dark:text-amber-400">
                Brak w bazie — wybierz istniejący produkt albo dodaj nowy.
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={onAddToBase}
              >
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
