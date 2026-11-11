import type { ClientDiet, ClientWorkout, DietPlan, Exercise, WorkoutPlan } from "../generated/prisma/client.js";

export function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function serializeWorkoutPlan(row: WorkoutPlan) {
  return {
    id: row.id,
    branch_id: row.branchId,
    name: row.name,
    goal: row.goal,
    level: row.level,
    days: stringArray(row.daysJson),
    active: row.active,
    created_at: row.createdAt.toISOString()
  };
}

export function serializeDietPlan(row: DietPlan) {
  return {
    id: row.id,
    branch_id: row.branchId,
    name: row.name,
    calories: row.calories,
    meals: stringArray(row.mealsJson),
    active: row.active,
    created_at: row.createdAt.toISOString()
  };
}

export function serializeExercise(row: Exercise) {
  return {
    id: row.id,
    branch_id: row.branchId,
    name: row.name,
    muscle_group: row.muscleGroup,
    equipment: row.equipment,
    media_url: row.mediaUrl,
    active: row.active,
    created_at: row.createdAt.toISOString()
  };
}

export function serializeWorkoutAssignment(row: ClientWorkout & { workoutPlan: WorkoutPlan }) {
  return {
    id: row.id,
    client_id: row.clientId,
    kind: "workout",
    plan_id: row.workoutPlanId,
    plan_name: row.workoutPlan.name,
    goal: row.workoutPlan.goal,
    level: row.workoutPlan.level,
    days: stringArray(row.workoutPlan.daysJson),
    assigned_at: row.assignedAt.toISOString(),
    assigned_by: row.assignedBy
  };
}

export function serializeDietAssignment(row: ClientDiet & { dietPlan: DietPlan }) {
  return {
    id: row.id,
    client_id: row.clientId,
    kind: "diet",
    plan_id: row.dietPlanId,
    plan_name: row.dietPlan.name,
    calories: row.dietPlan.calories,
    meals: stringArray(row.dietPlan.mealsJson),
    assigned_at: row.assignedAt.toISOString(),
    assigned_by: row.assignedBy
  };
}
