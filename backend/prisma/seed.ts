import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface ProductSeed {
  name: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  carbsPer100g: number;
  tags: string[];
  portions?: { name: string; grams: number }[];
  prices?: { store: string; price: number; weightG: number }[];
}

const TAG_NAMES = [
  "wegańskie",
  "wegetariańskie",
  "bezglutenowe",
  "wysokobiałkowe",
  "niskotłuszczowe",
  "niskowęglowodanowe",
];

const STORE_NAMES = ["Biedronka", "Lidl", "Auchan", "Carrefour", "Żabka"];

const PRODUCTS: ProductSeed[] = [
  {
    name: "Pierś z kurczaka",
    caloriesPer100g: 165,
    proteinPer100g: 31,
    fatPer100g: 3.6,
    carbsPer100g: 0,
    tags: ["wysokobiałkowe", "niskotłuszczowe", "bezglutenowe", "niskowęglowodanowe"],
    portions: [{ name: "Średnia pierś", grams: 200 }],
    prices: [
      { store: "Biedronka", price: 21.99, weightG: 1000 },
      { store: "Lidl", price: 22.49, weightG: 1000 },
    ],
  },
  {
    name: "Ryż biały",
    caloriesPer100g: 130,
    proteinPer100g: 2.7,
    fatPer100g: 0.3,
    carbsPer100g: 28,
    tags: ["wegańskie", "bezglutenowe", "niskotłuszczowe"],
    portions: [{ name: "Opakowanie", grams: 1000 }],
    prices: [{ store: "Biedronka", price: 6.99, weightG: 1000 }],
  },
  {
    name: "Płatki owsiane",
    caloriesPer100g: 379,
    proteinPer100g: 13,
    fatPer100g: 7,
    carbsPer100g: 67,
    tags: ["wegańskie", "wysokobiałkowe"],
    portions: [{ name: "Opakowanie", grams: 500 }],
    prices: [{ store: "Lidl", price: 4.49, weightG: 500 }],
  },
  {
    name: "Jajko kurze",
    caloriesPer100g: 155,
    proteinPer100g: 13,
    fatPer100g: 11,
    carbsPer100g: 1.1,
    tags: ["wysokobiałkowe", "bezglutenowe", "wegetariańskie"],
    portions: [{ name: "1 sztuka (L)", grams: 60 }],
    prices: [{ store: "Auchan", price: 16.99, weightG: 600 }],
  },
  {
    name: "Mleko 2%",
    caloriesPer100g: 50,
    proteinPer100g: 3.4,
    fatPer100g: 2,
    carbsPer100g: 4.8,
    tags: ["wegetariańskie", "bezglutenowe"],
    portions: [{ name: "Karton", grams: 1000 }],
    prices: [
      { store: "Biedronka", price: 3.79, weightG: 1000 },
      { store: "Lidl", price: 3.69, weightG: 1000 },
    ],
  },
  {
    name: "Banan",
    caloriesPer100g: 89,
    proteinPer100g: 1.1,
    fatPer100g: 0.3,
    carbsPer100g: 23,
    tags: ["wegańskie", "bezglutenowe", "niskotłuszczowe"],
    portions: [{ name: "Średni banan", grams: 120 }],
    prices: [{ store: "Carrefour", price: 4.99, weightG: 1000 }],
  },
  {
    name: "Jogurt grecki",
    caloriesPer100g: 97,
    proteinPer100g: 9,
    fatPer100g: 5,
    carbsPer100g: 3.6,
    tags: ["wysokobiałkowe", "wegetariańskie", "bezglutenowe"],
    portions: [{ name: "Opakowanie", grams: 400 }],
    prices: [{ store: "Lidl", price: 7.99, weightG: 400 }],
  },
  {
    name: "Masło orzechowe",
    caloriesPer100g: 588,
    proteinPer100g: 25,
    fatPer100g: 50,
    carbsPer100g: 20,
    tags: ["wegańskie", "wysokobiałkowe", "bezglutenowe"],
    portions: [{ name: "Słoik", grams: 500 }],
    prices: [{ store: "Auchan", price: 18.99, weightG: 500 }],
  },
  {
    name: "Brokuł",
    caloriesPer100g: 34,
    proteinPer100g: 2.8,
    fatPer100g: 0.4,
    carbsPer100g: 7,
    tags: ["wegańskie", "bezglutenowe", "niskotłuszczowe", "niskowęglowodanowe"],
    portions: [{ name: "Główka", grams: 400 }],
    prices: [{ store: "Biedronka", price: 5.49, weightG: 500 }],
  },
  {
    name: "Oliwa z oliwek",
    caloriesPer100g: 884,
    proteinPer100g: 0,
    fatPer100g: 100,
    carbsPer100g: 0,
    tags: ["wegańskie", "bezglutenowe"],
    portions: [
      { name: "Łyżka stołowa", grams: 14 },
      { name: "Butelka", grams: 500 },
    ],
    prices: [{ store: "Lidl", price: 29.99, weightG: 500 }],
  },
  {
    name: "Makaron pełnoziarnisty",
    caloriesPer100g: 348,
    proteinPer100g: 14,
    fatPer100g: 2,
    carbsPer100g: 64,
    tags: ["wegańskie", "wysokobiałkowe"],
    portions: [{ name: "Opakowanie", grams: 500 }],
    prices: [{ store: "Biedronka", price: 4.29, weightG: 500 }],
  },
  {
    name: "Tuńczyk w sosie własnym",
    caloriesPer100g: 116,
    proteinPer100g: 26,
    fatPer100g: 1,
    carbsPer100g: 0,
    tags: ["wysokobiałkowe", "niskotłuszczowe", "bezglutenowe", "niskowęglowodanowe"],
    portions: [{ name: "Puszka (waga po odsączeniu)", grams: 120 }],
    prices: [{ store: "Lidl", price: 4.99, weightG: 120 }],
  },
  {
    name: "Chleb żytni",
    caloriesPer100g: 259,
    proteinPer100g: 9,
    fatPer100g: 3,
    carbsPer100g: 48,
    tags: ["wegańskie"],
    portions: [
      { name: "Kromka", grams: 30 },
      { name: "Bochenek", grams: 500 },
    ],
    prices: [{ store: "Auchan", price: 6.99, weightG: 500 }],
  },
  {
    name: "Ser żółty Gouda",
    caloriesPer100g: 356,
    proteinPer100g: 25,
    fatPer100g: 27,
    carbsPer100g: 2.2,
    tags: ["wysokobiałkowe", "wegetariańskie", "bezglutenowe", "niskowęglowodanowe"],
    portions: [{ name: "Plaster", grams: 20 }],
    prices: [{ store: "Carrefour", price: 31.99, weightG: 1000 }],
  },
  {
    name: "Twaróg półtłusty",
    caloriesPer100g: 138,
    proteinPer100g: 18,
    fatPer100g: 4.5,
    carbsPer100g: 3.5,
    tags: ["wysokobiałkowe", "wegetariańskie", "bezglutenowe", "niskowęglowodanowe"],
    portions: [{ name: "Kostka", grams: 250 }],
    prices: [{ store: "Biedronka", price: 6.49, weightG: 250 }],
  },
];

async function main() {
  console.log("Seeding database...");

  // Ensure single user profile exists
  const existingProfile = await prisma.userProfile.findFirst();
  if (!existingProfile) {
    await prisma.userProfile.create({
      data: {
        name: "Użytkownik",
        sex: "MALE",
        birthDate: new Date("1995-01-01"),
        heightCm: 180,
        weightKg: 80,
        activityLevel: "MODERATE",
        calorieGoal: 2500,
        proteinGoal: 160,
        fatGoal: 80,
        carbsGoal: 300,
        mealsPerDay: 4,
        waterGoalMl: 2500,
        budgetDaily: 30,
        budgetWeekly: 200,
        budgetMonthly: 800,
      },
    });
    console.log("  - profile created");
  }

  // Tags
  for (const name of TAG_NAMES) {
    await prisma.tag.upsert({
      where: { name },
      create: { name },
      update: {},
    });
  }
  console.log(`  - ${TAG_NAMES.length} tags`);

  // Stores
  for (const name of STORE_NAMES) {
    await prisma.store.upsert({
      where: { name },
      create: { name },
      update: {},
    });
  }
  console.log(`  - ${STORE_NAMES.length} stores`);

  const tags = await prisma.tag.findMany();
  const stores = await prisma.store.findMany();
  const tagByName = new Map(tags.map((t) => [t.name, t]));
  const storeByName = new Map(stores.map((s) => [s.name, s]));

  // Products
  const existingCount = await prisma.product.count();
  if (existingCount === 0) {
    for (const p of PRODUCTS) {
      await prisma.product.create({
        data: {
          name: p.name,
          caloriesPer100g: p.caloriesPer100g,
          proteinPer100g: p.proteinPer100g,
          fatPer100g: p.fatPer100g,
          carbsPer100g: p.carbsPer100g,
          tags: {
            connect: p.tags
              .map((t) => tagByName.get(t))
              .filter((t): t is NonNullable<typeof t> => Boolean(t))
              .map((t) => ({ id: t.id })),
          },
          portions: p.portions
            ? { create: p.portions.map((po) => ({ name: po.name, grams: po.grams })) }
            : undefined,
          prices: p.prices
            ? {
                create: p.prices
                  .map((pr) => {
                    const store = storeByName.get(pr.store);
                    if (!store) return null;
                    return {
                      storeId: store.id,
                      price: pr.price,
                      weightG: pr.weightG,
                    };
                  })
                  .filter((x): x is NonNullable<typeof x> => Boolean(x)),
              }
            : undefined,
        },
      });
    }
    console.log(`  - ${PRODUCTS.length} products`);
  } else {
    console.log(`  - skipping product seed (${existingCount} products exist)`);
  }

  console.log("Done.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
