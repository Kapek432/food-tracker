import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ImagePlus, Loader2, Sparkles, Trash2 } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { aiApi, getErrorMessage, productsApi, storesApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { cn, formatNumber } from "@/lib/utils";

interface AIProductDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type InputMode = "photo" | "text" | "both";

interface ReviewForm {
  name: string;
  caloriesPer100g: string;
  proteinPer100g: string;
  fatPer100g: string;
  carbsPer100g: string;
  price: string;
  weightG: string;
  storeName: string;
  notes: string;
  confidence: number | null;
  existingMatch: { productId: number; productName: string; score: number } | null;
}

export function AIProductDialog({ open, onOpenChange }: AIProductDialogProps) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);

  const storesQ = useQuery({ queryKey: ["stores"], queryFn: storesApi.list, enabled: open });
  const [includePrice, setIncludePrice] = useState(false);

  const [step, setStep] = useState<"input" | "review">("input");
  const [mode, setMode] = useState<InputMode>("photo");
  const [description, setDescription] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState("image/jpeg");
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [form, setForm] = useState<ReviewForm>({
    name: "",
    caloriesPer100g: "",
    proteinPer100g: "",
    fatPer100g: "",
    carbsPer100g: "",
    price: "",
    weightG: "",
    storeName: "",
    notes: "",
    confidence: null,
    existingMatch: null,
  });

  useEffect(() => {
    if (!open) {
      setIncludePrice(false);
      setStep("input");
      setMode("photo");
      setDescription("");
      setPreview(null);
      setImageBase64(null);
      setAnalysisError(null);
    }
  }, [open]);

  const macroStr = (v: number | null | undefined) => (v != null ? String(v) : "");

  const suggest = useMutation({
    mutationFn: () => {
      const desc = mode === "photo" ? undefined : description.trim() || undefined;
      const img = mode === "text" ? undefined : imageBase64 ?? undefined;
      if (!desc && !img) throw new Error("Dodaj zdjęcie lub opis produktu");
      return aiApi.suggestProduct({
        description: desc,
        image: img,
        mimeType: img ? mimeType : undefined,
      });
    },
    onSuccess: (data) => {
      const m = data.product.suggestedMacros;
      setForm({
        name: data.product.name,
        caloriesPer100g: macroStr(m.caloriesPer100g),
        proteinPer100g: macroStr(m.proteinPer100g),
        fatPer100g: macroStr(m.fatPer100g),
        carbsPer100g: macroStr(m.carbsPer100g),
        price: macroStr(data.product.suggestedPrice?.price),
        weightG: macroStr(data.product.suggestedPrice?.weightG),
        storeName: data.product.suggestedPrice?.storeName ?? "",
        notes: data.product.notes,
        confidence: data.product.confidence,
        existingMatch: data.match,
      });
      setIncludePrice(Boolean(data.product.suggestedPrice?.price || data.product.suggestedPrice?.storeName));
      setStep("review");
      setAnalysisError(null);
    },
    onError: (err) => {
      const msg = getErrorMessage(err);
      setAnalysisError(msg);
      toast({ title: "Błąd AI", description: msg, variant: "destructive" });
    },
  });

  const save = useMutation({
    mutationFn: () =>
      productsApi.create({
        name: form.name.trim(),
        ...(includePrice ? { initialPrice: {
          storeName: form.storeName.trim(),
          price: Number(form.price),
          weightG: Number(form.weightG),
        } } : {}),
        caloriesPer100g: Number(form.caloriesPer100g) || 0,
        proteinPer100g: Number(form.proteinPer100g) || 0,
        fatPer100g: Number(form.fatPer100g) || 0,
        carbsPer100g: Number(form.carbsPer100g) || 0,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["stores"] });
      toast({ title: "Dodano produkt do bazy" });
      onOpenChange(false);
    },
    onError: (err) =>
      toast({ title: "Błąd zapisu", description: getErrorMessage(err), variant: "destructive" }),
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
      setImageBase64(dataUrl.split(",")[1] ?? "");
    };
    reader.readAsDataURL(file);
  };

  const canAnalyze =
    mode === "photo"
      ? Boolean(imageBase64)
      : mode === "text"
        ? description.trim().length >= 3
        : Boolean(imageBase64) || description.trim().length >= 3;

  const validPrice = form.storeName.trim().length > 0 && form.storeName.trim().length <= 60
    && Number.isFinite(Number(form.price)) && Number(form.price) > 0
    && Number.isFinite(Number(form.weightG)) && Number(form.weightG) > 0;
  const canSave = form.name.trim().length > 0 && (!includePrice || validPrice);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" /> Dodaj produkt z AI
          </DialogTitle>
          <DialogDescription>
            Wyślij zdjęcie opakowania/etykiety albo opisz produkt — AI uzupełni makra na 100 g oraz zasugeruje cenę i sklep. Wszystkie dane możesz edytować.
          </DialogDescription>
        </DialogHeader>

        {step === "input" && (
          <div className="space-y-4">
            <div className="flex rounded-lg border border-border p-1 gap-1">
              {(
                [
                  ["photo", "Zdjęcie"],
                  ["text", "Opis"],
                  ["both", "Oba"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={cn(
                    "flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                    mode === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {(mode === "photo" || mode === "both") && (
              <div className="space-y-2">
                <Label>Zdjęcie produktu</Label>
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f);
                    e.target.value = "";
                  }}
                />
                {preview ? (
                  <div className="relative rounded-lg border border-border overflow-hidden">
                    {suggest.isPending && <span className="scan-line" />}
                    <img src={preview} alt="Podgląd" className="w-full max-h-48 object-contain bg-muted/30" />
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      className="absolute top-2 right-2 h-8 w-8"
                      onClick={() => {
                        setPreview(null);
                        setImageBase64(null);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border py-10 text-muted-foreground hover:border-primary/50 hover:bg-muted/30 transition-colors"
                  >
                    <ImagePlus className="h-8 w-8" />
                    <span className="text-sm">Wybierz zdjęcie (max 6 MB)</span>
                  </button>
                )}
              </div>
            )}

            {(mode === "text" || mode === "both") && (
              <div className="space-y-1.5">
                <Label htmlFor="ai-product-desc">Opis produktu</Label>
                <textarea
                  id="ai-product-desc"
                  rows={3}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none"
                  placeholder='np. "Jogurt grecki naturalny 10%, ok. 97 kcal/100g" lub "Masło Lurpak 82%"'
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            )}

            {analysisError && (
              <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                {analysisError}
              </div>
            )}

            <DialogFooter className="sm:justify-between gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Anuluj
              </Button>
              <Button type="button" onClick={() => suggest.mutate()} disabled={!canAnalyze || suggest.isPending}>
                {suggest.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Analizuję…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" /> Rozpoznaj produkt
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === "review" && (
          <div className="space-y-4">
            {form.existingMatch && (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm">
                Podobny produkt już jest w bazie:{" "}
                <strong>{form.existingMatch.productName}</strong>
                <Badge variant="muted" className="ml-2">
                  dopasowanie {Math.round(form.existingMatch.score * 100)}%
                </Badge>
              </div>
            )}

            {form.confidence !== null && (
              <div className="text-xs text-muted-foreground">
                Pewność AI: {formatNumber(form.confidence * 100, 0)}%
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="ai-prod-name">Nazwa</Label>
              <Input
                id="ai-prod-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <MacroField
                id="ai-kcal"
                label="Kalorie / 100 g"
                value={form.caloriesPer100g}
                onChange={(v) => setForm((f) => ({ ...f, caloriesPer100g: v }))}
              />
              <MacroField
                id="ai-prot"
                label="Białko / 100 g"
                value={form.proteinPer100g}
                onChange={(v) => setForm((f) => ({ ...f, proteinPer100g: v }))}
              />
              <MacroField
                id="ai-fat"
                label="Tłuszcz / 100 g"
                value={form.fatPer100g}
                onChange={(v) => setForm((f) => ({ ...f, fatPer100g: v }))}
              />
              <MacroField
                id="ai-carbs"
                label="Węglowodany / 100 g"
                value={form.carbsPer100g}
                onChange={(v) => setForm((f) => ({ ...f, carbsPer100g: v }))}
              />
            </div>

            <div className="space-y-3 rounded-md border border-border p-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={includePrice} onChange={(e) => setIncludePrice(e.target.checked)} />
                Dodaj cenę i sklep
              </label>
              <p className="text-xs text-muted-foreground">
                Cena i sklep to sugestie AI, nie potwierdzona oferta. Sprawdź je i popraw przed zapisem.
              </p>
              {includePrice && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="ai-prod-store">Sklep</Label>
                    <Input id="ai-prod-store" list="ai-product-stores" maxLength={60}
                      placeholder="Wybierz lub wpisz sklep" value={form.storeName}
                      onChange={(e) => setForm((f) => ({ ...f, storeName: e.target.value }))} />
                    <datalist id="ai-product-stores">
                      {storesQ.data?.map((store) => <option key={store.id} value={store.name} />)}
                    </datalist>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <MacroField id="ai-prod-price" label="Cena opakowania (zł)" value={form.price}
                      onChange={(price) => setForm((f) => ({ ...f, price }))} />
                    <MacroField id="ai-prod-weight" label="Waga opakowania (g)" value={form.weightG}
                      onChange={(weightG) => setForm((f) => ({ ...f, weightG }))} />
                  </div>
                  {!validPrice && <p className="text-xs text-muted-foreground">Podaj sklep oraz cenę i wagę większe od zera lub odznacz dodawanie ceny.</p>}
                </>
              )}
            </div>

            {form.notes && (
              <p className="text-xs text-muted-foreground rounded-md bg-muted/40 px-3 py-2">{form.notes}</p>
            )}

            <DialogFooter className="sm:justify-between gap-2">
              <Button type="button" variant="ghost" onClick={() => setStep("input")}>
                Wstecz
              </Button>
              <Button type="button" onClick={() => save.mutate()} disabled={!canSave || save.isPending}>
                {save.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Zapisuję…
                  </>
                ) : (
                  "Zapisz do bazy"
                )}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function MacroField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        min="0"
        step="any"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
