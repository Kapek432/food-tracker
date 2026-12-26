// @vitest-environment jsdom
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { AppShell } from "../frontend/src/components/layout/AppShell";

describe("mobile application shell", () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    Object.defineProperty(window, "localStorage", { configurable: true, value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    } });
  });
  it("keeps five primary bottom navigation actions and exposes the rest under More", () => {
    render(<MemoryRouter initialEntries={["/"]}><Routes><Route path="/" element={<AppShell />}><Route index element={<div>Dashboard content</div>} /></Route></Routes></MemoryRouter>);
    expect(screen.getAllByRole("link", { name: "Dziennik" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Otwórz pozostałe sekcje" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dodaj posiłek do dziennika" })).toHaveAttribute("href", expect.stringContaining("action=add"));
    fireEvent.click(screen.getByRole("button", { name: "Otwórz pozostałe sekcje" }));
    expect(screen.getByRole("dialog", { name: "Więcej sekcji" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Postępy" }).length).toBeGreaterThan(0);
  });
});
