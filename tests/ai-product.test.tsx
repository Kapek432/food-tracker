// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { AIProductDialog } from "../frontend/src/components/products/AIProductDialog";
import { ToastProvider } from "../frontend/src/components/ui/toast";
import { aiApi, productsApi, storesApi } from "../frontend/src/lib/api";

afterEach(cleanup);

it("lets the user edit suggested price, store and weight before saving", async () => {
  vi.spyOn(storesApi, "list").mockResolvedValue([{ id: 1, name: "Lidl" }]);
  vi.spyOn(aiApi, "suggestProduct").mockResolvedValue({
    product: { name: "Jogurt", confidence: 0.9, notes: "Szacunek",
      suggestedMacros: { caloriesPer100g: 100, proteinPer100g: 5, fatPer100g: 2, carbsPer100g: 10 },
      suggestedPrice: { price: 4.99, weightG: 200, storeName: "Lidl" } }, match: null,
  });
  const create = vi.spyOn(productsApi, "create").mockResolvedValue({ id: 123 } as never);
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ToastProvider><AIProductDialog open onOpenChange={() => {}} /></ToastProvider>
  </QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Opis" }));
  fireEvent.change(screen.getByLabelText("Opis produktu"), { target: { value: "Jogurt naturalny" } });
  fireEvent.click(screen.getByRole("button", { name: "Rozpoznaj produkt" }));
  expect(await screen.findByLabelText("Cena opakowania (zł)")).toHaveValue(4.99);
  expect(screen.getByLabelText("Sklep")).toHaveValue("Lidl");
  fireEvent.change(screen.getByLabelText("Cena opakowania (zł)"), { target: { value: "0" } });
  expect(screen.getByRole("button", { name: "Zapisz do bazy" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Cena opakowania (zł)"), { target: { value: "6.49" } });
  fireEvent.change(screen.getByLabelText("Sklep"), { target: { value: "Biedronka" } });
  fireEvent.change(screen.getByLabelText("Waga opakowania (g)"), { target: { value: "350" } });
  fireEvent.click(screen.getByRole("button", { name: "Zapisz do bazy" }));
  await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({
    initialPrice: { price: 6.49, weightG: 350, storeName: "Biedronka" },
  })));
});
