import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { serializeAsset } from "../app-content/app-content.serializers.js";
import type {
  AssignmentCreateInput,
  AssignmentKind,
  ContentCreateInput,
  ContentType,
  ContentUpdateInput,
  DietCreateInput,
  DietUpdateInput,
  ExerciseCreateInput,
  ExerciseUpdateInput,
  ListQuery,
  MeasurementSettingsInput,
  WorkoutCreateInput,
  WorkoutUpdateInput
} from "./trainer-content.schemas.js";
import {
  serializeDietAssignment,
  serializeDietPlan,
  serializeExercise,
  serializeWorkoutAssignment,
  serializeWorkoutPlan
} from "./trainer-content.serializers.js";

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Record not found.");
}

function search(q: string | undefined, columns: string[]): Record<string, unknown>[] {
  if (!q) return [];
  return columns.map((column) => ({
    [column]: { contains: q, mode: "insensitive" }
  }));
}

function nullableText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

@Injectable()
export class TrainerContentService {
  constructor(private readonly prisma: PrismaService) {}

  async listWorkouts(user: SessionUser, query: ListQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.WorkoutPlanWhereInput = {
      branchId,
      ...(query.q
        ? { OR: search(query.q, ["name", "goal", "level"]) as Prisma.WorkoutPlanWhereInput[] }
        : {})
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.workoutPlan.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.workoutPlan.count({ where })
    ]);
    return { rows: rows.map(serializeWorkoutPlan), total, page: query.page, limit: query.limit };
  }

  async createWorkout(user: SessionUser, input: WorkoutCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.workoutPlan.create({
        data: {
          branchId,
          name: input.name,
          goal: nullableText(input.goal),
          level: nullableText(input.level),
          daysJson: input.days ?? [],
          active: input.active ?? true
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "workout_plan.create",
        entity: "workout_plan",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeWorkoutPlan(row);
    });
  }

  async updateWorkout(user: SessionUser, id: number, input: WorkoutUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.workoutPlan.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    const data: Prisma.WorkoutPlanUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.goal !== undefined) data.goal = nullableText(input.goal);
    if (input.level !== undefined) data.level = nullableText(input.level);
    if (input.days !== undefined) data.daysJson = input.days;
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.workoutPlan.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "workout_plan.update",
        entity: "workout_plan",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeWorkoutPlan(row);
    });
  }

  async toggleWorkout(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.workoutPlan.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.workoutPlan.update({
        where: { id: existing.id },
        data: { active: !existing.active }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "workout_plan.toggle",
        entity: "workout_plan",
        entityId: row.id,
        details: { name: row.name, active: row.active }
      });
      return serializeWorkoutPlan(row);
    });
  }

  async listDiets(user: SessionUser, query: ListQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.DietPlanWhereInput = {
      branchId,
      ...(query.q
        ? { OR: search(query.q, ["name"]) as Prisma.DietPlanWhereInput[] }
        : {})
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.dietPlan.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.dietPlan.count({ where })
    ]);
    return { rows: rows.map(serializeDietPlan), total, page: query.page, limit: query.limit };
  }

  async createDiet(user: SessionUser, input: DietCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.dietPlan.create({
        data: {
          branchId,
          name: input.name,
          calories: input.calories ?? 0,
          mealsJson: input.meals ?? [],
          active: input.active ?? true
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "diet_plan.create",
        entity: "diet_plan",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeDietPlan(row);
    });
  }

  async updateDiet(user: SessionUser, id: number, input: DietUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.dietPlan.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    const data: Prisma.DietPlanUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.calories !== undefined) data.calories = input.calories;
    if (input.meals !== undefined) data.mealsJson = input.meals;
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.dietPlan.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "diet_plan.update",
        entity: "diet_plan",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeDietPlan(row);
    });
  }

  async toggleDiet(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.dietPlan.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.dietPlan.update({
        where: { id: existing.id },
        data: { active: !existing.active }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "diet_plan.toggle",
        entity: "diet_plan",
        entityId: row.id,
        details: { name: row.name, active: row.active }
      });
      return serializeDietPlan(row);
    });
  }

  async listExercises(user: SessionUser, query: ListQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.ExerciseWhereInput = {
      branchId,
      ...(query.q
        ? {
            OR: search(query.q, ["name", "muscleGroup", "equipment"]) as Prisma.ExerciseWhereInput[]
          }
        : {})
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.exercise.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.exercise.count({ where })
    ]);
    return { rows: rows.map(serializeExercise), total, page: query.page, limit: query.limit };
  }

  async createExercise(user: SessionUser, input: ExerciseCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.exercise.create({
        data: {
          branchId,
          name: input.name,
          muscleGroup: nullableText(input.muscleGroup),
          equipment: nullableText(input.equipment),
          mediaUrl: nullableText(input.mediaUrl),
          active: input.active ?? true
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "exercise.create",
        entity: "exercise",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeExercise(row);
    });
  }

  async updateExercise(user: SessionUser, id: number, input: ExerciseUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.exercise.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    const data: Prisma.ExerciseUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.muscleGroup !== undefined) data.muscleGroup = nullableText(input.muscleGroup);
    if (input.equipment !== undefined) data.equipment = nullableText(input.equipment);
    if (input.mediaUrl !== undefined) data.mediaUrl = nullableText(input.mediaUrl);
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.exercise.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "exercise.update",
        entity: "exercise",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeExercise(row);
    });
  }

  async toggleExercise(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.exercise.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.exercise.update({
        where: { id: existing.id },
        data: { active: !existing.active }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "exercise.toggle",
        entity: "exercise",
        entityId: row.id,
        details: { name: row.name, active: row.active }
      });
      return serializeExercise(row);
    });
  }

  async listContent(user: SessionUser, type: ContentType, query: ListQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.ContentAssetWhereInput = {
      branchId,
      type,
      ...(query.q
        ? { OR: search(query.q, ["title", "body"]) as Prisma.ContentAssetWhereInput[] }
        : {})
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.contentAsset.findMany({
        where,
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.contentAsset.count({ where })
    ]);
    return { rows: rows.map(serializeAsset), total, page: query.page, limit: query.limit };
  }

  async createContent(user: SessionUser, type: ContentType, input: ContentCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.contentAsset.create({
        data: {
          branchId,
          type,
          title: input.title,
          body: nullableText(input.body),
          image: nullableText(input.image),
          sortOrder: input.sortOrder ?? 0,
          active: input.active ?? true
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "content_asset.create",
        entity: "content_asset",
        entityId: row.id,
        details: { title: row.title, type: row.type }
      });
      return serializeAsset(row);
    });
  }

  async updateContent(
    user: SessionUser,
    type: ContentType,
    id: number,
    input: ContentUpdateInput
  ) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.contentAsset.findFirst({
      where: { id, branchId, type }
    });
    if (!existing) throw notFound();

    const data: Prisma.ContentAssetUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.body !== undefined) data.body = nullableText(input.body);
    if (input.image !== undefined) data.image = nullableText(input.image);
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.contentAsset.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "content_asset.update",
        entity: "content_asset",
        entityId: row.id,
        details: { title: row.title, type: row.type }
      });
      return serializeAsset(row);
    });
  }

  async deleteContent(user: SessionUser, type: ContentType, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.contentAsset.findFirst({
      where: { id, branchId, type }
    });
    if (!existing) throw notFound();

    await this.prisma.$transaction(async (tx) => {
      await tx.contentAsset.delete({ where: { id: existing.id } });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "content_asset.delete",
        entity: "content_asset",
        entityId: existing.id,
        details: { title: existing.title, type: existing.type }
      });
    });
    return { deleted: true };
  }

  private async findMember(user: SessionUser, id: number) {
    const member = await this.prisma.client.findFirst({
      where: {
        id,
        branchId: resolveBranchId(user),
        ...(user.role === "trainer" ? { assignedTrainerId: user.id } : {})
      }
    });
    if (!member) throw notFound();
    return member;
  }

  async memberContent(user: SessionUser, memberId: number) {
    const branchId = resolveBranchId(user);
    const member = await this.findMember(user, memberId);
    const [workouts, diets, workoutPlans, dietPlans] = await Promise.all([
      this.prisma.clientWorkout.findMany({
        where: { clientId: member.id },
        include: { workoutPlan: true },
        orderBy: [{ assignedAt: "desc" }, { id: "desc" }]
      }),
      this.prisma.clientDiet.findMany({
        where: { clientId: member.id },
        include: { dietPlan: true },
        orderBy: [{ assignedAt: "desc" }, { id: "desc" }]
      }),
      this.prisma.workoutPlan.findMany({
        where: { branchId, active: true },
        orderBy: { name: "asc" }
      }),
      this.prisma.dietPlan.findMany({
        where: { branchId, active: true },
        orderBy: { name: "asc" }
      })
    ]);
    return {
      workouts: workouts.map(serializeWorkoutAssignment),
      diets: diets.map(serializeDietAssignment),
      plans: {
        workouts: workoutPlans.map(serializeWorkoutPlan),
        diets: dietPlans.map(serializeDietPlan)
      }
    };
  }

  async assignPlan(user: SessionUser, memberId: number, input: AssignmentCreateInput) {
    const branchId = resolveBranchId(user);
    const member = await this.findMember(user, memberId);
    const { kind, planId } = input;
    return this.prisma.$transaction(async (tx) => {
      // Serialize assignments per member so concurrent duplicates cannot both pass the check.
      await tx.$queryRaw`SELECT id FROM clients WHERE id = ${member.id} FOR UPDATE`;
      if (kind === "workout") {
        const plan = await tx.workoutPlan.findFirst({ where: { id: planId, branchId } });
        if (!plan) throw notFound();
        const duplicate = await tx.clientWorkout.findFirst({
          where: { clientId: member.id, workoutPlanId: planId }
        });
        if (duplicate) {
          throw new ApiError(409, "DUPLICATE_ASSIGNMENT", "This plan is already assigned to the member.");
        }
        const row = await tx.clientWorkout.create({
          data: { clientId: member.id, workoutPlanId: planId, assignedBy: user.id },
          include: { workoutPlan: true }
        });
        await writeAudit(tx, {
          branchId,
          userId: user.id,
          action: "trainer_content.assign",
          entity: "client_workout",
          entityId: row.id,
          details: { planId, memberId: member.id }
        });
        return serializeWorkoutAssignment(row);
      }

      const plan = await tx.dietPlan.findFirst({ where: { id: planId, branchId } });
      if (!plan) throw notFound();
      const duplicate = await tx.clientDiet.findFirst({
        where: { clientId: member.id, dietPlanId: planId }
      });
      if (duplicate) {
        throw new ApiError(409, "DUPLICATE_ASSIGNMENT", "This plan is already assigned to the member.");
      }
      const row = await tx.clientDiet.create({
        data: { clientId: member.id, dietPlanId: planId, assignedBy: user.id },
        include: { dietPlan: true }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "trainer_content.assign",
        entity: "client_diet",
        entityId: row.id,
        details: { planId, memberId: member.id }
      });
      return serializeDietAssignment(row);
    });
  }

  async unassignPlan(
    user: SessionUser,
    memberId: number,
    kind: AssignmentKind,
    assignmentId: number
  ) {
    const branchId = resolveBranchId(user);
    const member = await this.findMember(user, memberId);
    return this.prisma.$transaction(async (tx) => {
      if (kind === "workout") {
        const existing = await tx.clientWorkout.findFirst({
          where: { id: assignmentId, clientId: member.id }
        });
        if (!existing) throw notFound();
        await tx.clientWorkout.delete({ where: { id: existing.id } });
        await writeAudit(tx, {
          branchId,
          userId: user.id,
          action: "trainer_content.unassign",
          entity: "client_workout",
          entityId: existing.id,
          details: { planId: existing.workoutPlanId, memberId: member.id }
        });
      } else {
        const existing = await tx.clientDiet.findFirst({
          where: { id: assignmentId, clientId: member.id }
        });
        if (!existing) throw notFound();
        await tx.clientDiet.delete({ where: { id: existing.id } });
        await writeAudit(tx, {
          branchId,
          userId: user.id,
          action: "trainer_content.unassign",
          entity: "client_diet",
          entityId: existing.id,
          details: { planId: existing.dietPlanId, memberId: member.id }
        });
      }
      return { deleted: true };
    });
  }

  private measurementFields(value: unknown): string[] {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const fields = (value as Record<string, unknown>).measurement_fields;
    return Array.isArray(fields)
      ? fields.filter((field): field is string => typeof field === "string")
      : [];
  }

  async getMeasurements(user: SessionUser) {
    const branchId = resolveBranchId(user);
    const branch = await this.prisma.branch.findUniqueOrThrow({ where: { id: branchId } });
    return { fields: this.measurementFields(branch.settingsJson) };
  }

  async updateMeasurements(user: SessionUser, input: MeasurementSettingsInput) {
    const branchId = resolveBranchId(user);
    const branch = await this.prisma.branch.findUniqueOrThrow({ where: { id: branchId } });
    const settings =
      branch.settingsJson && typeof branch.settingsJson === "object" && !Array.isArray(branch.settingsJson)
        ? { ...(branch.settingsJson as Record<string, unknown>) }
        : {};
    settings.measurement_fields = input.fields;
    await this.prisma.$transaction(async (tx) => {
      await tx.branch.update({
        where: { id: branchId },
        data: { settingsJson: settings as Prisma.InputJsonValue }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "branch.measurements",
        entity: "branch",
        entityId: branchId,
        details: { fields: input.fields }
      });
    });
    return { fields: input.fields };
  }
}
