import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards
} from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  assignmentCreateSchema,
  assignmentKindSchema,
  contentCreateSchema,
  contentUpdateSchema,
  dietCreateSchema,
  dietUpdateSchema,
  exerciseCreateSchema,
  exerciseUpdateSchema,
  listQuerySchema,
  measurementSettingsSchema,
  workoutCreateSchema,
  workoutUpdateSchema,
  type AssignmentCreateInput,
  type AssignmentKind,
  type ContentCreateInput,
  type ContentUpdateInput,
  type DietCreateInput,
  type DietUpdateInput,
  type ExerciseCreateInput,
  type ExerciseUpdateInput,
  type ListQuery,
  type MeasurementSettingsInput,
  type WorkoutCreateInput,
  type WorkoutUpdateInput
} from "./trainer-content.schemas.js";
import { TrainerContentService } from "./trainer-content.service.js";

const listPipe = new ZodValidationPipe(listQuerySchema);

@Controller("trainer-content")
@UseGuards(SessionGuard, PermissionGuard)
export class TrainerContentController {
  constructor(private readonly trainerContent: TrainerContentService) {}

  @Get("workouts")
  @RequirePermission("trainer-content:read")
  listWorkouts(@Req() req: SessionRequest, @Query(listPipe) query: ListQuery) {
    return this.trainerContent.listWorkouts(req.user!, query);
  }

  @Post("workouts")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  createWorkout(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(workoutCreateSchema)) body: WorkoutCreateInput
  ) {
    return this.trainerContent.createWorkout(req.user!, body);
  }

  @Patch("workouts/:id")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  updateWorkout(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(workoutUpdateSchema)) body: WorkoutUpdateInput
  ) {
    return this.trainerContent.updateWorkout(req.user!, id, body);
  }

  @Post("workouts/:id/toggle")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  toggleWorkout(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.trainerContent.toggleWorkout(req.user!, id);
  }

  @Get("diets")
  @RequirePermission("trainer-content:read")
  listDiets(@Req() req: SessionRequest, @Query(listPipe) query: ListQuery) {
    return this.trainerContent.listDiets(req.user!, query);
  }

  @Post("diets")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  createDiet(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(dietCreateSchema)) body: DietCreateInput
  ) {
    return this.trainerContent.createDiet(req.user!, body);
  }

  @Patch("diets/:id")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  updateDiet(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(dietUpdateSchema)) body: DietUpdateInput
  ) {
    return this.trainerContent.updateDiet(req.user!, id, body);
  }

  @Post("diets/:id/toggle")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  toggleDiet(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.trainerContent.toggleDiet(req.user!, id);
  }

  @Get("exercises")
  @RequirePermission("trainer-content:read")
  listExercises(@Req() req: SessionRequest, @Query(listPipe) query: ListQuery) {
    return this.trainerContent.listExercises(req.user!, query);
  }

  @Post("exercises")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  createExercise(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(exerciseCreateSchema)) body: ExerciseCreateInput
  ) {
    return this.trainerContent.createExercise(req.user!, body);
  }

  @Patch("exercises/:id")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  updateExercise(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(exerciseUpdateSchema)) body: ExerciseUpdateInput
  ) {
    return this.trainerContent.updateExercise(req.user!, id, body);
  }

  @Post("exercises/:id/toggle")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  toggleExercise(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.trainerContent.toggleExercise(req.user!, id);
  }

  @Get("recipes")
  @RequirePermission("trainer-content:read")
  listRecipes(@Req() req: SessionRequest, @Query(listPipe) query: ListQuery) {
    return this.trainerContent.listContent(req.user!, "recipe", query);
  }

  @Post("recipes")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  createRecipe(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(contentCreateSchema)) body: ContentCreateInput
  ) {
    return this.trainerContent.createContent(req.user!, "recipe", body);
  }

  @Patch("recipes/:id")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  updateRecipe(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(contentUpdateSchema)) body: ContentUpdateInput
  ) {
    return this.trainerContent.updateContent(req.user!, "recipe", id, body);
  }

  @Delete("recipes/:id")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  deleteRecipe(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.trainerContent.deleteContent(req.user!, "recipe", id);
  }

  @Get("diet-items")
  @RequirePermission("trainer-content:read")
  listDietItems(@Req() req: SessionRequest, @Query(listPipe) query: ListQuery) {
    return this.trainerContent.listContent(req.user!, "diet_item", query);
  }

  @Post("diet-items")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  createDietItem(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(contentCreateSchema)) body: ContentCreateInput
  ) {
    return this.trainerContent.createContent(req.user!, "diet_item", body);
  }

  @Patch("diet-items/:id")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  updateDietItem(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(contentUpdateSchema)) body: ContentUpdateInput
  ) {
    return this.trainerContent.updateContent(req.user!, "diet_item", id, body);
  }

  @Delete("diet-items/:id")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  deleteDietItem(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.trainerContent.deleteContent(req.user!, "diet_item", id);
  }

  @Get("measurements")
  @RequirePermission("trainer-content:read")
  getMeasurements(@Req() req: SessionRequest) {
    return this.trainerContent.getMeasurements(req.user!);
  }

  @Patch("measurements")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  updateMeasurements(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(measurementSettingsSchema)) body: MeasurementSettingsInput
  ) {
    return this.trainerContent.updateMeasurements(req.user!, body);
  }
}

@Controller("members/:id/trainer-content")
@UseGuards(SessionGuard, PermissionGuard)
export class MemberTrainerContentController {
  constructor(private readonly trainerContent: TrainerContentService) {}

  @Get()
  @RequirePermission("members:read")
  get(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.trainerContent.memberContent(req.user!, id);
  }

  @Post()
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  assign(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(assignmentCreateSchema)) body: AssignmentCreateInput
  ) {
    return this.trainerContent.assignPlan(req.user!, id, body);
  }

  @Delete(":kind/:assignmentId")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  unassign(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Param("kind", new ZodValidationPipe(assignmentKindSchema)) kind: AssignmentKind,
    @Param("assignmentId", ParseIntPipe) assignmentId: number
  ) {
    return this.trainerContent.unassignPlan(req.user!, id, kind, assignmentId);
  }
}
