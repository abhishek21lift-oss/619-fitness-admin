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
  biometricDeviceCreateSchema,
  biometricsSettingsSchema,
  type BiometricDeviceCreateInput,
  type BiometricsSettingsInput
} from "./biometrics.schemas.js";
import { BiometricsService } from "./biometrics.service.js";

const settingsPipe = new ZodValidationPipe(biometricsSettingsSchema);
const devicePipe = new ZodValidationPipe(biometricDeviceCreateSchema);

@Controller("biometrics")
@UseGuards(SessionGuard, PermissionGuard)
export class BiometricsController {
  constructor(private readonly biometrics: BiometricsService) {}

  @Get()
  @RequirePermission("biometrics:read")
  get(@Req() req: SessionRequest) {
    return this.biometrics.get(req.user!);
  }

  @Patch("settings")
  @RequirePermission("biometrics:write")
  @UseGuards(CsrfGuard)
  updateSettings(
    @Req() req: SessionRequest,
    @Body(settingsPipe) body: BiometricsSettingsInput
  ) {
    return this.biometrics.updateSettings(req.user!, body);
  }

  @Post("devices")
  @RequirePermission("biometrics:write")
  @UseGuards(CsrfGuard)
  createDevice(
    @Req() req: SessionRequest,
    @Body(devicePipe) body: BiometricDeviceCreateInput
  ) {
    return this.biometrics.createDevice(req.user!, body);
  }

  @Delete("devices/:id")
  @HttpCode(204)
  @RequirePermission("biometrics:write")
  @UseGuards(CsrfGuard)
  deleteDevice(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.biometrics.deleteDevice(req.user!, id);
  }
}
