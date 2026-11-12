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
  storeCreateSchema,
  storeQuerySchema,
  storeUpdateSchema,
  type StoreCreateInput,
  type StoreQuery,
  type StoreUpdateInput
} from "./store.schemas.js";
import { StoreService } from "./store.service.js";

const listPipe = new ZodValidationPipe(storeQuerySchema);
const createPipe = new ZodValidationPipe(storeCreateSchema);
const updatePipe = new ZodValidationPipe(storeUpdateSchema);

@Controller("stores")
@UseGuards(SessionGuard, PermissionGuard)
export class StoresController {
  constructor(private readonly stores: StoreService) {}

  @Get()
  @RequirePermission("store:read")
  list(@Req() req: SessionRequest, @Query(listPipe) query: StoreQuery) {
    return this.stores.list(req.user!, query);
  }

  @Post()
  @RequirePermission("store:write")
  @UseGuards(CsrfGuard)
  create(
    @Req() req: SessionRequest,
    @Body(createPipe) body: StoreCreateInput
  ) {
    return this.stores.create(req.user!, body);
  }

  @Patch(":id")
  @RequirePermission("store:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(updatePipe) body: StoreUpdateInput
  ) {
    return this.stores.update(req.user!, id, body);
  }
}
