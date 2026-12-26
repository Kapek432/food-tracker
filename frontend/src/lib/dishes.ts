import type { DiaryEntry } from "./api";

export const dishes = {
  kebab: "Kebab w picie",
  pancakes: "Omlet jabłkowo-marchewkowy",
  stromboli: "Stromboli",
  mushrooms: "Stromboli z pieczarkami",
  zucchini: "Stromboli z cukinią",
  toast: "Tosty z serem",
  rolls: "Bułeczki jogurtowe",
  calzone: "Calzone",
  applePie: "Szarlotka",
  bread: "Chleb z ziarnami",
  sushi: "Sushi",
  surimi: "Sushi z surimi",
  greenPizza: "Pizza ze szpinakiem",
  pizza: "Pizza",
  khachapuri: "Chaczapuri",
  cheeseSticks: "Paluchy serowe",
  pierogi: "Pierogi",
  cocoa: "Kakao",
  chickenRice: "Ryż z kurczakiem",
  porridge: "Owsianka z jabłkiem i marchewką",
  porkRice: "Ryż z mięsem",
  groats: "Kasza z mięsem",
  barley: "Kasza z warzywami",
  cottageToast: "Tosty z twarogiem",
  borscht: "Barszcz czerwony",
  crepes: "Naleśniki z twarogiem",
  tomatoPasta: "Makaron z sosem pomidorowym",
  spinachPasta: "Makaron ze szpinakiem",
  carbonara: "Carbonara",
  potatoes: "Mięso z ziemniakami",
  cinnamon: "Cynamonki",
  tiramisu: "Tiramisu",
  caesar: "Sałatka Cezar",
  dressing: "Sos Cezar",
  quesadilla: "Quesadilla",
  hamWrap: "Tortilla z szynką i serem",
  garlicBread: "Pieczywo czosnkowe",
  carrotCake: "Ciasto marchewkowe",
  appleRice: "Ryż z jabłkami",
  sweetPasta: "Makaron na słodko",
  eggs: "Jajecznica",
  frenchToast: "Tosty w jajku",
  chocolateCrepes: "Naleśniki kakaowe",
  pudding: "Deser kakaowy",
  chocolateOats: "Owsianka kakaowa",
  granola: "Jogurt z granolą",
  slaw: "Surówka",
  vegetableWrap: "Tortilla z warzywami",
  oats: "Owsianka",
  wrap: "Tortilla z mięsem",
  salmon: "Ryż z łososiem",
  avocado: "Tosty z awokado",
  milk: "Mleko",
  apple: "Jabłko",
  carrots: "Marchew",
  curdPasta: "Makaron z twarogiem",
  beetSoup: "Botwinka",
  gnocchi: "Gnocchi",
  sandwich: "Kanapki",
  trout: "Pstrąg",
  plainCrepes: "Naleśniki",
  curd: "Twarożek",
  appleSauce: "Mus jabłkowy",
  drumsticks: "Podudzia z kurczaka",
  yams: "Pieczone bataty",
  pumpkinPasta: "Makaron z dynią",
  stew: "Mięso w sosie pomidorowym",
  juice: "Sok jabłkowy",
};
export type Dish = keyof typeof dishes;

export function normalizeFood(text: string) {
  return text.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

// A recipe title can distinguish dishes made with almost identical dough and fillings.
const byTitle: [RegExp, Dish][] = [
  [/calzone/, "calzone"], [/chaczapuri|khachapuri/, "khachapuri"], [/paluchy ser/, "cheeseSticks"],
  [/cynamonk/, "cinnamon"], [/szarlotk|apple pie/, "applePie"], [/tiramisu/, "tiramisu"],
  [/czosnkow.*(chleb|bagiet)|(chleb|bagiet).*czosnk/, "garlicBread"], [/buleczk|bulki jogurt/, "rolls"],
  [/ciasto marchewk|placek jablkowo marchewk/, "carrotCake"], [/omlet.*(jabl|marchew)|pancake/, "pancakes"],
  [/sos (ce[sz]ar|caesar)/, "dressing"], [/salatka (ce[sz]ar|caesar)/, "caesar"],
  [/quesadilla/, "quesadilla"], [/carbonara/, "carbonara"], [/jajecznic/, "eggs"],
  [/ryz kebab/, "porkRice"], [/kebab/, "kebab"], [/przekaska zelatyn/, "pudding"],
  [/pierogi/, "pierogi"], [/barszcz/, "borscht"], [/tosty w jajku/, "frenchToast"],
];

export function identifyDish(title: string, ingredients: string[]): Dish | null {
  const name = normalizeFood(title);
  const items = ingredients.map(normalizeFood);
  const has = (pattern: RegExp) => items.some(item => pattern.test(item));
  const named = byTitle.find(([pattern]) => pattern.test(name));
  if (named) return named[1];
  if (/stromboli/.test(name)) {
    if (/pieczark/.test(name) || has(/pieczark/)) return "mushrooms";
    return /cukini/.test(name) || has(/cukini/) ? "zucchini" : "stromboli";
  }
  if (/\bpizz[aey]/.test(name)) return /szpi/.test(name) || has(/szpinak/) ? "greenPizza" : "pizza";
  if (/sushi/.test(name) || (has(/\bnori\b/) && has(/\bryz\b/))) {
    return has(/surimi/) && !has(/losos|tunczyk/) ? "surimi" : "sushi";
  }
  const meat = has(/wieprz|wolow|schab|szynk|mielon|kurcz|drob|indyka|indyk|poledwic|karkow|\bmieso/);
  const cheese = has(/gouda|mozzarella|ser zolty/);
  const fruit = has(/jablk|gruszk|cynamon/);
  const cocoa = has(/\bkakao\b|kakaow/);
  const egg = has(/\bjaj[ako]/);
  const flour = has(/\bmaka\b/);
  const curd = has(/twarog|serek wiejski/);
  const oats = has(/platki owsian|owsiank/);
  const tomato = has(/pomidor|bolognes/);
  if (/nalesnik/.test(name)) return cocoa ? "chocolateCrepes" : curd ? "crepes" : "plainCrepes";
  if (has(/pierogi/)) return "pierogi";
  if (has(/tiramisu/) || (has(/biszkopt/) && has(/mascarpone|espresso/))) return "tiramisu";
  if (has(/szarlotk/)) return "applePie";
  if (/tortill|totrill|\bwrap/.test(name) || has(/tortill|\bwrap/)) {
    if (cheese && has(/kurcz/) && has(/kukurydz/)) return "quesadilla";
    if (cheese && has(/szynk|poledwic/)) return "hamWrap";
    return meat ? "wrap" : "vegetableWrap";
  }
  if (has(/\bpita\b|\bpite\b/) && meat) return "kebab";
  if (has(/salata rzymska/) && has(/kurcz/)) return "caesar";
  if (has(/\bmakaron|spaghetti|penne|fusilli/)) {
    if (has(/boczek/) && egg) return "carbonara";
    if (fruit && curd) return "sweetPasta";
    if (has(/szpinak/)) return "spinachPasta";
    if (has(/dynia|dyniow/)) return "pumpkinPasta";
    if (tomato) return "tomatoPasta";
    if (curd) return "curdPasta";
  }
  if (has(/\bryz\b|\bryzu\b/)) {
    if (has(/losos/)) return "salmon";
    if (has(/kurcz/)) return "chickenRice";
    if (meat) return "porkRice";
    if (fruit) return "appleRice";
  }
  if (has(/gnocchi/)) return "gnocchi";
  if (has(/pstrag/)) return "trout";
  if (has(/podudzie|podudzia/)) return "drumsticks";
  if (has(/batat/)) return "yams";
  if (has(/ziemniak/) && meat) return "potatoes";
  if (has(/kasza (grycz|jeczm|bulgur)|peczak/)) return meat ? "groats" : egg ? "eggs" : "barley";
  if (has(/\btost|chleb tostowy/) || /\btost/.test(name)) {
    if (has(/awokado/)) return "avocado";
    if (curd) return "cottageToast";
    if (egg) return "frenchToast";
    if (cheese || /\btost/.test(name)) return "toast";
  }
  if (has(/chleb|bagietka|bulka|grahamka|^tost/)) {
    if (meat) return "sandwich";
    if (curd) return "cottageToast";
    if (has(/chleb/)) return "bread";
  }
  if (has(/barszcz/)) return "borscht";
  if (oats && egg && curd && has(/siemie|slonecznik/)) return "bread";
  if (oats && egg && has(/marchew/)) return cocoa ? "carrotCake" : "pancakes";
  if (oats || /owsiank/.test(name)) {
    if (cocoa) return "chocolateOats";
    return fruit && has(/marchew/) ? "porridge" : "oats";
  }
  if (flour && has(/drozdz/)) {
    if (has(/cynamon/)) return "cinnamon";
    if (cheese && has(/szpinak/)) return "greenPizza";
    if (cheese && tomato) return "pizza";
    if (has(/czosnek/)) return "garlicBread";
    if (has(/jogurt/)) return "rolls";
  }
  if (flour && egg && fruit && has(/maslo/)) return "applePie";
  if (flour && egg && has(/mleko/)) return cocoa ? "chocolateCrepes" : curd ? "crepes" : "plainCrepes";
  if (has(/granola/)) return "granola";
  if (cocoa && has(/zelat/)) return "pudding";
  if (cocoa && has(/mleko/) && !meat && !egg && !flour) return "cocoa";
  if (egg && has(/mleko|maslo|cebula|szpinak/) && !flour && !meat) return "eggs";
  if (has(/botwin/)) return "beetSoup";
  if (meat && tomato && has(/kapusta|marchew/) && !cheese) return "stew";
  if (curd && !meat && !flour) return "curd";
  if (items.length && items.every(i => /^mleko (?:[0-9]|owsiane)|^mleko$/.test(i))) return "milk";
  if (has(/mus jablkow/) && !meat) return "appleSauce";
  if (items.length === 1) {
    if (has(/^sok jablk/)) return "juice";
    if (has(/^jablk/)) return "apple";
    if (has(/^marchew/)) return "carrots";
  }
  if (has(/kapusta/) && has(/marchew/) && !meat && !cheese && !curd) return "slaw";
  return null;
}

export function slotDish(entries: DiaryEntry[]) {
  const main = [...entries].sort((a, b) => b.totals.macros.calories - a.totals.macros.calories)[0];
  const recipe = main?.meal;
  const ingredients = entries.flatMap(e => [
    ...(e.meal?.ingredientNames ?? []),
    ...e.items.map(i => i.product.name),
  ]);
  const dish = recipe
    ? identifyDish(recipe.name, recipe.ingredientNames ?? [])
    : identifyDish("", ingredients);
  const key = recipe ? "meal-" + recipe.id : "items-" + [...new Set(entries.flatMap(e => e.ingredientLines.map(i => i.productId)))].sort().join("-");
  return { dish, key, title: recipe?.name ?? (dish ? dishes[dish] : main?.items[0]?.product.name) };
}
