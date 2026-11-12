import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
  challengeCreateSchema,
  challengeTeamCreateSchema,
  challengeUpdateSchema,
  communityPostModerateSchema,
  communityPostQuerySchema,
  type ChallengeCreateInput,
  type ChallengeTeamCreateInput,
  type ChallengeUpdateInput,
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

  @Get("challenges")
  @RequirePermission("community:read")
  listChallenges(@Req() req: SessionRequest) {
    return this.community.listChallenges(req.user!);
  }

  @Post("challenges")
  @RequirePermission("community:write")
  @UseGuards(CsrfGuard)
  createChallenge(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(challengeCreateSchema)) body: ChallengeCreateInput
  ) {
    return this.community.createChallenge(req.user!, body);
  }

  @Patch("challenges/:id")
  @RequirePermission("community:write")
  @UseGuards(CsrfGuard)
  updateChallenge(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(challengeUpdateSchema)) body: ChallengeUpdateInput
  ) {
    return this.community.updateChallenge(req.user!, id, body);
  }

  @Delete("challenges/:id")
  @RequirePermission("community:write")
  @UseGuards(CsrfGuard)
  removeChallenge(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.community.removeChallenge(req.user!, id);
  }

  @Get("challenges/:id/teams")
  @RequirePermission("community:read")
  listTeams(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.community.listTeams(req.user!, id);
  }

  @Post("challenges/:id/teams")
  @RequirePermission("community:write")
  @UseGuards(CsrfGuard)
  createTeam(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(challengeTeamCreateSchema)) body: ChallengeTeamCreateInput
  ) {
    return this.community.createTeam(req.user!, id, body);
  }

  @Delete("challenges/:challengeId/teams/:teamId")
  @RequirePermission("community:write")
  @UseGuards(CsrfGuard)
  removeTeam(
    @Req() req: SessionRequest,
    @Param("challengeId", ParseIntPipe) challengeId: number,
    @Param("teamId", ParseIntPipe) teamId: number
  ) {
    return this.community.removeTeam(req.user!, challengeId, teamId);
  }
}
