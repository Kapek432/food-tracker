import { useState } from "react";
import { ArrowDown, ArrowUp, Check, GripVertical, LayoutDashboard, Palette, ChefHat, UserRound } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { blocks, initialOrder, palettes, usePreferences, type Block } from "@/lib/preferences";
import { usePhotos } from "@/components/meals/DishPhoto";

export function SettingsPage() {
  const { prefs, update } = usePreferences();
  const [drag, setDrag] = useState<Block>();
  const { visible, toggle } = usePhotos();
  const move = (item: Block, index: number) => {
    const order = prefs.order.filter((k) => k !== item);
    order.splice(index, 0, item);
    update({ order });
  };
  return (
    <>
      <PageHeader title="Ustawienia" description="Zmiany zapisują się automatycznie w tej przeglądarce." />
      <div className="settings grid items-start gap-5 xl:grid-cols-2">
        <div className="grid gap-5">
          <Card>
            <h2>
              <Palette /> Wygląd
            </h2>
            <div className="grid grid-cols-2 gap-2 min-[540px]:grid-cols-3">
              {(Object.keys(palettes) as (keyof typeof palettes)[]).map((id) => {
                const [name, light, dark] = palettes[id];
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={id === prefs.palette}
                    onClick={() => update({ palette: id })}
                    className="flex items-center gap-1 rounded-xl border px-1.5 py-3 text-xs hover:bg-muted sm:gap-2 sm:px-2 sm:text-sm aria-pressed:border-primary aria-pressed:bg-primary/10"
                  >
                    <span
                      className="size-5 shrink-0 rounded-full sm:size-6"
                      style={{ background: "linear-gradient(130deg,hsl(" + dark + ") 50%,hsl(" + light + ") 50%)" }}
                    />
                    {name}
                    {id === prefs.palette && <Check size={15} className="ml-auto text-primary" />}
                  </button>
                );
              })}
            </div>
            <label>
              <input type="checkbox" checked={prefs.compact} onChange={(e) => update({ compact: e.target.checked })} />{" "}
              Tryb kompaktowy
            </label>
            <label>
              <input
                type="checkbox"
                checked={prefs.gradients}
                onChange={(e) => update({ gradients: e.target.checked })}
              />{" "}
              Subtelne gradienty
            </label>
            <label>
              <input type="checkbox" checked={visible} onChange={toggle} /> Zdjęcia potraw
            </label>
          </Card>
          <Card>
            <h2>
              <UserRound /> Personalizacja
            </h2>
            <div className="flex flex-wrap gap-2">
              {["", "🌱", "🥑", "🍓", "🍳", "🐱", "🏃", "🏋️"].map((icon) => (
                <Button
                  key={icon}
                  type="button"
                  variant={icon === prefs.avatar ? "default" : "outline"}
                  aria-pressed={icon === prefs.avatar}
                  onClick={() => update({ avatar: icon })}
                >
                  {icon || "Bez awatara"}
                </Button>
              ))}
            </div>
            <label>
              Powitanie
              <Input
                placeholder="Dzień dobry"
                value={prefs.greeting}
                maxLength={45}
                onChange={(e) => update({ greeting: e.target.value })}
              />
            </label>
            <label>
              <input type="checkbox" checked={prefs.awards} onChange={(e) => update({ awards: e.target.checked })} />{" "}
              Ogród, odznaki i powiadomienia o osiągnięciach
            </label>
          </Card>
        </div>
        <div className="grid gap-5">
          <Card>
            <h2>
              <LayoutDashboard /> Widok „Dzisiaj”
            </h2>
            <p>Przeciągnij kartę lub użyj strzałek. Zaznacz widoczne karty.</p>
            <div className="divide-y">
              {prefs.order.map((key, i) => (
                <div
                  key={key}
                  className="flex min-h-12 items-center gap-1"
                  draggable
                  onDragStart={() => setDrag(key)}
                  onDragEnd={() => setDrag(undefined)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (drag) move(drag, i);
                    setDrag(undefined);
                  }}
                >
                  <GripVertical size={17} className="cursor-grab text-muted-foreground" />
                  <label className="flex-1">
                    <input
                      type="checkbox"
                      checked={!prefs.hidden.includes(key)}
                      onChange={(e) =>
                        update({
                          hidden: e.target.checked ? prefs.hidden.filter((k) => k !== key) : [...prefs.hidden, key],
                        })
                      }
                    />
                    {blocks[key]}
                  </label>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={"Przesuń w górę: " + blocks[key]}
                    disabled={!i}
                    onClick={() => move(key, i - 1)}
                  >
                    <ArrowUp size={16} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={"Przesuń w dół: " + blocks[key]}
                    disabled={i === prefs.order.length - 1}
                    onClick={() => move(key, i + 1)}
                  >
                    <ArrowDown size={16} />
                  </Button>
                </div>
              ))}
            </div>
            <Button variant="outline" onClick={() => update({ order: initialOrder, hidden: [] })}>
              Przywróć układ
            </Button>
          </Card>
          <Card>
            <h2>
              <ChefHat /> Jadłospis i spiżarnia
            </h2>
            <p>
              Propozycje korzystają z celów, ocen i historii. Wpisz fragmenty nazw dań lub składników oddzielone
              przecinkami.
            </p>
            <label>
              Preferuję
              <Input
                value={prefs.preferred}
                placeholder="np. makaron, tofu"
                onChange={(e) => update({ preferred: e.target.value })}
              />
            </label>
            <label>
              Pomijaj
              <Input
                value={prefs.excluded}
                placeholder="np. cebula, ryba"
                onChange={(e) => update({ excluded: e.target.value })}
              />
            </label>
            <label>
              Limit przygotowania w minutach
              <Input
                type="number"
                min="1"
                placeholder="Bez limitu"
                value={prefs.minutes}
                onChange={(e) => update({ minutes: e.target.value })}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={prefs.favoritesOnly}
                onChange={(e) => update({ favoritesOnly: e.target.checked })}
              />{" "}
              Tylko ulubione przepisy
            </label>
            <label>
              <input type="checkbox" checked={prefs.stock} onChange={(e) => update({ stock: e.target.checked })} />{" "}
              Domyślnie odejmuj dostępne zapasy przy dodawaniu do dziennika
            </label>
            <p>
              Opcja dotyczy formularza dodawania na dziś i wcześniejsze dni. Planer i kopiowanie nie zmieniają zapasów.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
