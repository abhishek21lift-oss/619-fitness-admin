import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  createBranchSchema,
  updateBranchSchema,
  type CreateBranchInput,
  type UpdateBranchInput
} from "./branches.schemas.js";
import { BranchesService } from "./branches.service.js";

@Controller("branches")
@UseGuards(SessionGuard, PermissionGuard)
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get()
  @RequirePermission("branches:read")
  list(@Req() req: SessionRequest) {
    return this.branches.list(req.user!);
  }

  @Post()
  @RequirePermission("branches:write")
  @UseGuards(CsrfGuard)
  create(@Req() req: SessionRequest, @Body(new ZodValidationPipe(createBranchSchema)) body: CreateBranchInput) {
    return this.branches.create(req.user!, body);
  }

  @Patch(":id")
  @RequirePermission("branches:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateBranchSchema)) body: UpdateBranchInput
  ) {
    return this.branches.update(req.user!, id, body);
  }
}
