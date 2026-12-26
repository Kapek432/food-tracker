import { useSyncExternalStore } from "react";

export const palettes = {
  lime: ["Limonka", "96 59% 29%", "87 91% 73%"],
  sage: ["Szałwia", "159 62% 25%", "153 60% 72%"],
  ocean: ["Ocean", "207 78% 35%", "205 100% 74%"],
  lavender: ["Lawenda", "264 50% 43%", "260 100% 83%"],
  peach: ["Brzoskwinia", "15 69% 37%", "19 100% 75%"],
  mono: ["Grafit", "220 6% 23%", "220 6% 89%"],
  autumn: ["Jesień", "31 80% 30%", "36 91% 68%"],
  winter: ["Zima", "188 75% 26%", "185 78% 78%"],
  spring: ["Wiosna", "133 52% 28%", "129 68% 75%"],
  summer: ["Lato", "344 65% 39%", "347 96% 81%"],
} as const;

export const blocks = {
  balance: "Bilans dnia",
  budget: "Budżet",
  water: "Nawodnienie",
  meals: "Dzisiejsze posiłki",
  garden: "Ogród i osiągnięcia",
  week: "Ostatnie 7 dni",
};
export type Block = keyof typeof blocks;
export const initialOrder = Object.keys(blocks) as Block[];
const defaults = {
  palette: "lime" as keyof typeof palettes,
  compact: false,
  gradients: true,
  awards: true,
  order: initialOrder,
  hidden: [] as Block[],
  avatar: "",
  greeting: "",
  excluded: "",
  preferred: "",
  minutes: "",
  favoritesOnly: false,
  stock: false,
};
type Preferences = typeof defaults;
const key = "food:preferences:v1";
const event = "food:settings";
function subscribe(refresh: () => void) {
  window.addEventListener(event, refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener(event, refresh);
    window.removeEventListener("storage", refresh);
  };
}
function read() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function parse(raw: string | null): Preferences {
  try {
    const saved = JSON.parse(raw || "{}");
    const order = [...new Set([...saved.order, ...initialOrder])].filter((k) => initialOrder.includes(k));
    return {
      ...defaults,
      ...saved,
      order,
      hidden: initialOrder.filter((k) => saved.hidden.includes(k)),
      palette: Object.hasOwn(palettes, saved.palette) ? saved.palette : "lime",
    };
  } catch {
    return defaults;
  }
}
export function usePreferences() {
  const prefs = parse(useSyncExternalStore(subscribe, read));
  function update(patch: Partial<Preferences>) {
    try {
      localStorage.setItem(key, JSON.stringify({ ...parse(read()), ...patch }));
      window.dispatchEvent(new Event(event));
    } catch {
      window.alert("Nie udało się zapisać ustawień w tej przeglądarce.");
    }
  }
  return { prefs, update };
}
