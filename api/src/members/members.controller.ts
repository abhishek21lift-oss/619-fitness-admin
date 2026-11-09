import {
  Body,
  Controller,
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
  birthdaysSchema,
  createMemberSchema,
  listMembersSchema,
  updateMemberSchema,
  type CreateMemberInput,
  type ListMembersQuery,
  type UpdateMemberInput
} from "./members.schemas.js";
import { MembersService } from "./members.service.js";

@Controller()
@UseGuards(SessionGuard, PermissionGuard)
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get("lookups")
  @RequirePermission("members:read")
  lookups(@Req() req: SessionRequest) {
    return this.members.lookups(req.user!);
  }

  @Get("members")
  @RequirePermission("members:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(listMembersSchema)) query: ListMembersQuery
  ) {
    return this.members.list(req.user!, query);
  }

  @Get("members/birthdays")
  @RequirePermission("members:read")
  birthdays(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(birthdaysSchema)) query: { month: string }
  ) {
    return this.members.birthdays(req.user!, query.month);
  }

  @Get("members/:id")
  @RequirePermission("members:read")
  detail(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.members.detail(req.user!, id);
  }

  @Post("members")
  @RequirePermission("members:write")
  @UseGuards(CsrfGuard)
  async create(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createMemberSchema)) body: CreateMemberInput
  ) {
    return { member: await this.members.create(req.user!, body) };
  }

  @Patch("members/:id")
  @RequirePermission("members:write")
  @UseGuards(CsrfGuard)
  async update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateMemberSchema)) body: UpdateMemberInput
  ) {
    return { member: await this.members.update(req.user!, id, body) };
  }
}
