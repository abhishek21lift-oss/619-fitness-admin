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
  vendorCreateSchema,
  vendorQuerySchema,
  vendorUpdateSchema,
  type VendorCreateInput,
  type VendorQuery,
  type VendorUpdateInput
} from "./vendors.schemas.js";
import { VendorsService } from "./vendors.service.js";

const listPipe = new ZodValidationPipe(vendorQuerySchema);

@Controller("vendors")
@UseGuards(SessionGuard, PermissionGuard)
export class VendorsController {
  constructor(private readonly vendors: VendorsService) {}

  @Get()
  @RequirePermission("vendors:read")
  list(@Req() req: SessionRequest, @Query(listPipe) query: VendorQuery) {
    return this.vendors.list(req.user!, query);
  }

  @Post()
  @RequirePermission("vendors:write")
  @UseGuards(CsrfGuard)
  create(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(vendorCreateSchema)) body: VendorCreateInput
  ) {
    return this.vendors.create(req.user!, body);
  }

  @Patch(":id")
  @RequirePermission("vendors:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(vendorUpdateSchema)) body: VendorUpdateInput
  ) {
    return this.vendors.update(req.user!, id, body);
  }

  @Delete(":id")
  @RequirePermission("vendors:write")
  @UseGuards(CsrfGuard)
  remove(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.vendors.remove(req.user!, id);
  }
}
