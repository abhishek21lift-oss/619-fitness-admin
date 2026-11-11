import { Body, Controller, Get, Patch, Req, UseGuards } from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { SettingsService } from "./settings.service.js";
import {
  branchProfileSchema,
  fitnessCenterSchema,
  type BranchProfileInput,
  type FitnessCenterInput
} from "./settings.schemas.js";

@Controller("settings")
@UseGuards(SessionGuard, PermissionGuard)
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get("branch")
  @RequirePermission("settings:read")
  getBranch(@Req() req: SessionRequest) {
    return this.settings.getBranch(req.user!);
  }

  @Patch("branch")
  @RequirePermission("settings:write")
  @UseGuards(CsrfGuard)
  updateBranch(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(branchProfileSchema)) body: BranchProfileInput
  ) {
    return this.settings.updateBranch(req.user!, body);
  }

  @Get("fitness-center")
  @RequirePermission("settings:read")
  getFitnessCenter(@Req() req: SessionRequest) {
    return this.settings.getFitnessCenter(req.user!);
  }

  @Patch("fitness-center")
  @RequirePermission("settings:write")
  @UseGuards(CsrfGuard)
  updateFitnessCenter(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(fitnessCenterSchema)) body: FitnessCenterInput
  ) {
    return this.settings.updateFitnessCenter(req.user!, body);
  }
}
