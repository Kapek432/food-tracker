import { useQuery } from "@tanstack/react-query";
import { useState, useSyncExternalStore } from "react";
import { Check, ImageIcon, ImageOff, Utensils } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dishes, normalizeFood, type Dish } from "@/lib/dishes";
import { cn } from "@/lib/utils";

const event = "food:photos";
function subscribe(refresh: () => void) {
  window.addEventListener(event, refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener(event, refresh);
    window.removeEventListener("storage", refresh);
  };
}

function usePreference(key: string) {
  const value = useSyncExternalStore(subscribe, () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const save = (next: string | null) => {
    try {
      if (next === null) localStorage.removeItem(key);
      else localStorage.setItem(key, next);
      window.dispatchEvent(new Event(event));
    } catch {
      return false;
    }
    return true;
  };
  return [value, save] as const;
}

export function usePhotos() {
  const [mode, setMode] = usePreference("food:hidePhotos");
  return { visible: mode !== "yes", toggle: () => setMode(mode === "yes" ? null : "yes") };
}

export function PhotoToggle() {
  const { visible, toggle } = usePhotos();
  const label = visible ? "Ukryj zdjęcia" : "Pokaż zdjęcia";
  return (
    <Button size="icon" variant="outline" type="button" onClick={toggle} title={label} aria-label={label}>
      {visible ? <ImageOff size={16} /> : <ImageIcon size={16} />}
    </Button>
  );
}

function photoStore(key: string, value?: string | null) {
  return new Promise<string | null>((resolve, reject) => {
    const db = indexedDB.open("food-photos", 1);
    db.onupgradeneeded = () => db.result.createObjectStore("images");
    db.onerror = () => reject(db.error);
    db.onsuccess = () => {
      const tx = db.result.transaction("images", value === undefined ? "readonly" : "readwrite");
      const store = tx.objectStore("images");
      const request = value === undefined ? store.get(key) : value === null ? store.delete(key) : store.put(value, key);
      tx.oncomplete = () => resolve(request.result ?? null);
      tx.onabort = () => reject(tx.error);
      db.result.close();
    };
  });
}

async function resize(file: File) {
  if (file.size > 15 * 1024 * 1024 || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error();
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.85);
}

export async function uploadDishPhoto(key: string, file: File) {
  await photoStore(key, await resize(file));
  localStorage.setItem("food:dish:" + key, "local-" + Date.now());
  window.dispatchEvent(new Event(event));
}

export function useDishPhoto(key: string, automatic: Dish | null) {
  const [value, setPhoto] = usePreference("food:dish:" + key);
  const selected = value && Object.hasOwn(dishes, value) ? (value as Dish) : null;
  const { visible } = usePhotos();
  const custom = value?.startsWith("local-") ?? false;
  const image = useQuery({
    queryKey: ["local-photo", key, value],
    queryFn: () => photoStore(key),
    enabled: custom,
    staleTime: Infinity,
    gcTime: 30000,
  });
  async function upload(file: File) {
    await uploadDishPhoto(key, file);
  }
  return {
    photo: image.data ?? selected ?? automatic,
    selected,
    automatic,
    custom,
    upload,
    visible,
    setPhoto: (dish: Dish | null) => {
      const saved = setPhoto(dish);
      if (saved && custom) void photoStore(key, null).catch(() => {});
      return saved;
    },
  };
}

type PhotoState = ReturnType<typeof useDishPhoto>;

export function DishImage({ dish, className }: { dish: string | null; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!dish || dish === failed) {
    return (
      <span
        className={cn("grid place-items-center bg-gradient-to-br from-primary/20 to-muted text-primary", className)}
      >
        <Utensils aria-hidden />
      </span>
    );
  }
  const local = dish.startsWith("data:image/");
  return (
    <img
      loading="lazy"
      decoding="async"
      alt=""
      title={local ? "Własne zdjęcie" : "Zdjęcie poglądowe: " + dishes[dish as Dish]}
      onError={() => setFailed(dish)}
      src={local ? dish : "/dishes/" + dish + ".webp"}
      className={cn("object-cover", className)}
    />
  );
}

export function PhotoPicker({ state, label, className }: { state: PhotoState; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const choose = (dish: Dish | null) => {
    if (state.setPhoto(dish)) {
      setError(false);
      setOpen(false);
    } else setError(true);
  };
  if (!state.visible) return null;
  const matches = open
    ? (Object.keys(dishes) as Dish[]).filter((id) => normalizeFood(dishes[id]).includes(normalizeFood(search)))
    : [];
  return (
    <>
      <button
        type="button"
        title="Zmień zdjęcie"
        aria-label={"Zmień zdjęcie: " + label}
        className={cn(
          "relative shrink-0 overflow-hidden rounded-xl focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
        onClick={() => {
          setSearch("");
          setOpen(true);
        }}
      >
        <DishImage dish={state.photo} className="size-full" />
        <span className="absolute bottom-0 right-0 rounded-tl-lg bg-black/60 p-1 text-white">
          <ImageIcon size={13} />
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl grid-cols-[minmax(0,1fr)]">
          <DialogHeader>
            <DialogTitle>Zdjęcie posiłku</DialogTitle>
            <DialogDescription>
              {label} · Wybór zostanie zapamiętany w tej przeglądarce. Zdjęcia są poglądowe.
            </DialogDescription>
          </DialogHeader>
          <label className="grid gap-2 text-sm font-semibold">
            Własne zdjęcie (JPG, PNG, WebP do 15 MB)
            <Input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                e.target.value = "";
                setBusy(true);
                try {
                  await state.upload(file);
                  setOpen(false);
                  setError(false);
                } catch {
                  setError(true);
                } finally {
                  setBusy(false);
                }
              }}
            />
          </label>
          <Button disabled={busy} variant="outline" onClick={() => choose(null)} className="h-auto whitespace-normal">
            {!state.custom && !state.selected && <Check size={16} />} Automatycznie
            {state.automatic && " - " + dishes[state.automatic]}
          </Button>
          <Input
            type="search"
            aria-label="Szukaj zdjęcia"
            placeholder="Szukaj zdjęcia po nazwie dania…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {matches.length === 0 && <p className="text-sm text-muted-foreground">Brak pasujących zdjęć.</p>}
          {error && (
            <p role="alert">Nie udało się zapisać zdjęcia. Sprawdź format, rozmiar i miejsce w przeglądarce.</p>
          )}
          <div className="grid max-h-[50dvh] grid-cols-2 gap-3 overflow-y-auto p-0.5 sm:grid-cols-4">
            {matches.map((id) => (
              <button
                type="button"
                key={id}
                disabled={busy}
                aria-label={dishes[id]}
                onClick={() => choose(id)}
                aria-pressed={id === state.selected}
                className="rounded-xl border p-1.5 text-xs hover:bg-accent aria-pressed:border-primary"
              >
                <DishImage dish={id} className="mb-1.5 aspect-[1.65] w-full rounded-lg" />
                {dishes[id]}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
