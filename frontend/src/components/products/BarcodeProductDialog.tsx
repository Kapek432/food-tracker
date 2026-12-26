import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Barcode, Camera, Loader2, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage, openFoodFactsApi, productsApi, type Product } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { formatNumber } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLocalProduct: (product: Product) => void;
}

type BarcodeResult = { rawValue: string };
type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => { detect(source: ImageBitmapSource): Promise<BarcodeResult[]> };

export function BarcodeProductDialog({ open, onOpenChange, onLocalProduct }: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [offProduct, setOffProduct] = useState<(Awaited<ReturnType<typeof openFoodFactsApi.barcode>>) | null>(null);

  const lookup = useMutation({
    mutationFn: async (barcode: string) => {
      const clean = barcode.replace(/\D/g, "");
      if (clean.length < 6) throw new Error("Podaj prawidłowy kod EAN");
      try {
        return { local: await productsApi.byBarcode(clean), off: null };
      } catch {
        return { local: null, off: await openFoodFactsApi.barcode(clean) };
      }
    },
    onSuccess: ({ local, off }) => {
      if (local) {
        onOpenChange(false);
        onLocalProduct(local);
      } else {
        setOffProduct(off);
        setCode(off?.code ?? code);
      }
    },
    onError: (error) => toast({ title: "Nie znaleziono produktu", description: getErrorMessage(error), variant: "destructive" }),
  });

  const create = useMutation({
    mutationFn: () => {
      if (!offProduct) throw new Error("Brak produktu");
      return productsApi.create({
        name: offProduct.name,
        barcode: offProduct.code,
        caloriesPer100g: offProduct.caloriesPer100g,
        proteinPer100g: offProduct.proteinPer100g,
        fatPer100g: offProduct.fatPer100g,
        carbsPer100g: offProduct.carbsPer100g,
        fiberPer100g: offProduct.fiberPer100g ?? null,
        sugarsPer100g: offProduct.sugarsPer100g ?? null,
        saturatedFatPer100g: offProduct.saturatedFatPer100g ?? null,
        saltPer100g: offProduct.saltPer100g ?? null,
        allergens: offProduct.allergens ?? null,
      });
    },
    onSuccess: (product) => {
      qc.invalidateQueries({ queryKey: ["products"] });
      toast({ title: "Dodano produkt z Open Food Facts", description: product.name });
      onOpenChange(false);
      onLocalProduct(product);
    },
    onError: (error) => toast({ title: "Błąd zapisu", description: getErrorMessage(error), variant: "destructive" }),
  });

  const scanFile = async (file: File) => {
    const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (!Detector) {
      toast({ title: "Skanowanie niedostępne", description: "Wpisz cyfry kodu EAN ręcznie." });
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const results = await new Detector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] }).detect(bitmap);
      bitmap.close();
      const value = results[0]?.rawValue;
      if (!value) throw new Error("Nie udało się odczytać kodu ze zdjęcia");
      setCode(value);
      lookup.mutate(value);
    } catch (error) {
      toast({ title: "Nie odczytano kodu", description: getErrorMessage(error), variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { onOpenChange(next); if (!next) setOffProduct(null); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Barcode className="h-5 w-5 text-primary" /> Kod kreskowy</DialogTitle>
          <DialogDescription>Najpierw przeszukamy lokalną bazę, a następnie Open Food Facts.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ean-code">EAN / UPC</Label>
            <div className="flex gap-2">
              <Input id="ean-code" value={code} inputMode="numeric" pattern="[0-9]*" onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="5901234123457" />
              <Button variant="outline" onClick={() => lookup.mutate(code)} disabled={lookup.isPending || code.length < 6} aria-label="Wyszukaj kod">
                {lookup.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              </Button>
            </div>
          </div>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void scanFile(file);
            event.target.value = "";
          }} />
          <Button variant="outline" onClick={() => fileRef.current?.click()} className="w-full min-h-11">
            <Camera className="h-4 w-4" /> Zrób zdjęcie kodu
          </Button>
          {offProduct && (
            <div className="rounded-lg border border-border p-3 text-sm">
              <div className="font-semibold">{offProduct.name}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                {formatNumber(offProduct.caloriesPer100g, 0)} kcal · B {formatNumber(offProduct.proteinPer100g, 1)} g · T {formatNumber(offProduct.fatPer100g, 1)} g · W {formatNumber(offProduct.carbsPer100g, 1)} g
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Anuluj</Button>
          {offProduct && <Button onClick={() => create.mutate()} disabled={create.isPending}>{create.isPending ? "Dodawanie…" : "Dodaj do bazy"}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
