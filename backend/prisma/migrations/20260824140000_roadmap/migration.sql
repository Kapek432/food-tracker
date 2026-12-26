ALTER TABLE "UserProfile" ADD COLUMN "targetWeightKg" REAL;
ALTER TABLE "UserProfile" ADD COLUMN "targetWeeklyChangeKg" REAL;

ALTER TABLE "Product" ADD COLUMN "fiberPer100g" REAL;
ALTER TABLE "Product" ADD COLUMN "sugarsPer100g" REAL;
ALTER TABLE "Product" ADD COLUMN "saturatedFatPer100g" REAL;
ALTER TABLE "Product" ADD COLUMN "saltPer100g" REAL;
ALTER TABLE "Product" ADD COLUMN "allergens" TEXT;
ALTER TABLE "Product" ADD COLUMN "barcode" TEXT;
CREATE UNIQUE INDEX "Product_barcode_key" ON "Product"("barcode");

CREATE TABLE "ShoppingList" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT,
    "fromDate" DATETIME NOT NULL,
    "toDate" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
CREATE TABLE "ShoppingListItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shoppingListId" INTEGER NOT NULL,
    "productId" INTEGER,
    "manualName" TEXT,
    "requiredGrams" REAL,
    "quantity" REAL NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'GRAM',
    "packageGrams" REAL,
    "storeId" INTEGER,
    "estimatedCost" REAL,
    "source" TEXT NOT NULL DEFAULT 'PLAN',
    "checked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ShoppingListItem_shoppingListId_fkey" FOREIGN KEY ("shoppingListId") REFERENCES "ShoppingList" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ShoppingListItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ShoppingListItem_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "ShoppingListItem_shoppingListId_checked_idx" ON "ShoppingListItem"("shoppingListId", "checked");

CREATE TABLE "PantryStock" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "productId" INTEGER NOT NULL,
    "quantityG" REAL NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PantryStock_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PantryStock_productId_key" ON "PantryStock"("productId");

CREATE TABLE "BodyMeasurement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "profileId" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "weightKg" REAL,
    "waistCm" REAL,
    "chestCm" REAL,
    "hipsCm" REAL,
    "thighCm" REAL,
    "armCm" REAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BodyMeasurement_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "UserProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "BodyMeasurement_profileId_date_key" ON "BodyMeasurement"("profileId", "date");
CREATE INDEX "BodyMeasurement_profileId_date_idx" ON "BodyMeasurement"("profileId", "date");
