import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler } from "../middleware/error.js";
import { profileSchema } from "../schemas/index.js";
import {
  ageFromBirthDate,
  bmr,
  tdee,
  type ActivityLevel,
  type Sex,
} from "../lib/calc.js";

const router = Router();

async function ensureProfile() {
  let p = await prisma.userProfile.findFirst();
  if (!p) {
    p = await prisma.userProfile.create({ data: {} });
  }
  return p;
}

function withCalc(p: any) {
  let bmrValue: number | null = null;
  let tdeeValue: number | null = null;
  if (p.sex && p.weightKg && p.heightCm && p.birthDate) {
    const age = ageFromBirthDate(p.birthDate);
    bmrValue = bmr(p.sex as Sex, p.weightKg, p.heightCm, age);
    if (p.activityLevel) {
      tdeeValue = tdee(bmrValue, p.activityLevel as ActivityLevel);
    }
  }
  return { ...p, bmr: bmrValue, tdee: tdeeValue };
}

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const p = await ensureProfile();
    res.json(withCalc(p));
  }),
);

router.put(
  "/",
  asyncHandler(async (req, res) => {
    const data = profileSchema.parse(req.body);
    await ensureProfile();
    const current = await prisma.userProfile.findFirst();
    if (!current) throw new Error("profile init failed");
    const updated = await prisma.userProfile.update({
      where: { id: current.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.sex !== undefined ? { sex: data.sex } : {}),
        ...(data.birthDate !== undefined
          ? { birthDate: data.birthDate ? new Date(data.birthDate) : null }
          : {}),
        ...(data.heightCm !== undefined ? { heightCm: data.heightCm } : {}),
        ...(data.weightKg !== undefined ? { weightKg: data.weightKg } : {}),
        ...(data.activityLevel !== undefined ? { activityLevel: data.activityLevel } : {}),
        ...(data.calorieGoal !== undefined ? { calorieGoal: data.calorieGoal } : {}),
        ...(data.proteinGoal !== undefined ? { proteinGoal: data.proteinGoal } : {}),
        ...(data.fatGoal !== undefined ? { fatGoal: data.fatGoal } : {}),
        ...(data.carbsGoal !== undefined ? { carbsGoal: data.carbsGoal } : {}),
        ...(data.mealsPerDay !== undefined ? { mealsPerDay: data.mealsPerDay } : {}),
        ...(data.waterGoalMl !== undefined ? { waterGoalMl: data.waterGoalMl } : {}),
        ...(data.budgetDaily !== undefined ? { budgetDaily: data.budgetDaily } : {}),
        ...(data.budgetWeekly !== undefined ? { budgetWeekly: data.budgetWeekly } : {}),
        ...(data.budgetMonthly !== undefined ? { budgetMonthly: data.budgetMonthly } : {}),
        ...(data.targetWeightKg !== undefined ? { targetWeightKg: data.targetWeightKg } : {}),
        ...(data.targetWeeklyChangeKg !== undefined ? { targetWeeklyChangeKg: data.targetWeeklyChangeKg } : {}),
      },
    });
    res.json(withCalc(updated));
  }),
);

export default router;
