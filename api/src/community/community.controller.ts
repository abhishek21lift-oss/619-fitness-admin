import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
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
  communityPostModerateSchema,
  communityPostQuerySchema,
  type CommunityPostModerateInput,
  type CommunityPostQuery
} from "./community.schemas.js";
import { CommunityService } from "./community.service.js";

const listPipe = new ZodValidationPipe(communityPostQuerySchema);

@Controller("community")
@UseGuards(SessionGuard, PermissionGuard)
export class CommunityController {
  constructor(private readonly community: CommunityService) {}

  @Get("posts")
  @RequirePermission("community:read")
  list(@Req() req: SessionRequest, @Query(listPipe) query: CommunityPostQuery) {
    return this.community.listPosts(req.user!, query);
  }

  @Post("posts/:id/moderate")
  @HttpCode(200)
  @RequirePermission("community:write")
  @UseGuards(CsrfGuard)
  moderate(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(communityPostModerateSchema)) body: CommunityPostModerateInput
  ) {
    return this.community.moderatePost(req.user!, id, body);
  }
}
