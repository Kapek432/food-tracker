// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { ActivityCard, formatPace } from "../frontend/src/components/activities/ActivityCard";
import { ToastProvider } from "../frontend/src/components/ui/toast";
import { activitiesApi } from "../frontend/src/lib/api";

afterEach(cleanup);

it("calculates pace in minutes and seconds, including rounding across a minute", () => {
  expect(formatPace(1530, 5)).toBe("5:06 min/km");
  expect(formatPace(1799, 5)).toBe("6:00 min/km");
  expect(formatPace(120, 0)).toBe("-");
  expect(formatPace(0, 5)).toBe("-");
});

it("updates live pace and saves the entered run duration and decimal distance", async () => {
  vi.spyOn(activitiesApi, "list").mockResolvedValue([]);
  const create = vi.spyOn(activitiesApi, "create").mockResolvedValue({ id: 1 } as never);
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ToastProvider><ActivityCard date="2026-11-15" /></ToastProvider>
  </QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Dodaj aktywność" }));
  fireEvent.change(screen.getByLabelText("Rodzaj aktywności"), { target: { value: "RUN" } });
  fireEvent.change(screen.getByLabelText("Czas (minuty)"), { target: { value: "25" } });
  fireEvent.change(screen.getByLabelText("Sekundy"), { target: { value: "30" } });
  expect(screen.getByRole("button", { name: "Zapisz aktywność" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Dystans (km)"), { target: { value: "5,0" } });
  expect(screen.getByText("5:06 min/km")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Zapisz aktywność" }));
  await waitFor(() => expect(create).toHaveBeenCalledWith({ date: "2026-11-15", type: "RUN", durationSeconds: 1530, gymSplit: null, distanceKm: 5 }));
});

it("shows the saved gym split and lets the user edit it", async () => {
  const activity = { id: 7, date: "2026-11-15T00:00:00.000Z", type: "GYM" as const, durationSeconds: 3600, gymSplit: "LOWER" as const, distanceKm: null, createdAt: "2026-11-15T12:00:00.000Z", updatedAt: "2026-11-15T12:00:00.000Z" };
  vi.spyOn(activitiesApi, "list").mockResolvedValue([activity]);
  const update = vi.spyOn(activitiesApi, "update").mockResolvedValue({ ...activity, gymSplit: "UPPER" });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ToastProvider><ActivityCard date="2026-11-15" /></ToastProvider>
  </QueryClientProvider>);
  expect(await screen.findByText("Siłownia - dół")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Edytuj trening siłowy" }));
  expect(screen.getByLabelText("Partia treningu")).toHaveValue("LOWER");
  fireEvent.change(screen.getByLabelText("Partia treningu"), { target: { value: "UPPER" } });
  fireEvent.click(screen.getByRole("button", { name: "Zapisz aktywność" }));
  await waitFor(() => expect(update).toHaveBeenCalledWith(7, { date: "2026-11-15", type: "GYM", durationSeconds: 3600, gymSplit: "UPPER", distanceKm: null }));
});
