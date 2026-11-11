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
  assetListQuerySchema,
  createAssetSchema,
  permissionsSchema,
  socialLinksSchema,
  updateAssetSchema,
  type AssetListQuery,
  type CreateAssetInput,
  type PermissionsInput,
  type SocialLinksInput,
  type UpdateAssetInput
} from "./app-content.schemas.js";
import { AppContentService } from "./app-content.service.js";

@Controller("app-content")
@UseGuards(SessionGuard, PermissionGuard)
export class AppContentController {
  constructor(private readonly appContent: AppContentService) {}

  @Get("assets")
  @RequirePermission("app-content:read")
  listAssets(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(assetListQuerySchema)) query: AssetListQuery
  ) {
    return this.appContent.listAssets(req.user!, query);
  }

  @Post("assets")
  @RequirePermission("app-content:write")
  @UseGuards(CsrfGuard)
  createAsset(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createAssetSchema)) body: CreateAssetInput
  ) {
    return this.appContent.createAsset(req.user!, body);
  }

  @Patch("assets/:id")
  @RequirePermission("app-content:write")
  @UseGuards(CsrfGuard)
  updateAsset(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateAssetSchema)) body: UpdateAssetInput
  ) {
    return this.appContent.updateAsset(req.user!, id, body);
  }

  @Delete("assets/:id")
  @RequirePermission("app-content:write")
  @UseGuards(CsrfGuard)
  deleteAsset(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.appContent.deleteAsset(req.user!, id);
  }

  @Get("permissions")
  @RequirePermission("app-content:read")
  getPermissions(@Req() req: SessionRequest) {
    return this.appContent.getPermissions(req.user!);
  }

  @Patch("permissions")
  @RequirePermission("app-content:write")
  @UseGuards(CsrfGuard)
  updatePermissions(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(permissionsSchema)) body: PermissionsInput
  ) {
    return this.appContent.updatePermissions(req.user!, body);
  }

  @Get("social-links")
  @RequirePermission("app-content:read")
  getSocialLinks(@Req() req: SessionRequest) {
    return this.appContent.getSocialLinks(req.user!);
  }

  @Patch("social-links")
  @RequirePermission("app-content:write")
  @UseGuards(CsrfGuard)
  updateSocialLinks(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(socialLinksSchema)) body: SocialLinksInput
  ) {
    return this.appContent.updateSocialLinks(req.user!, body);
  }
}
