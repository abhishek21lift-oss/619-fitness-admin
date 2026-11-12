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
  productCreateSchema,
  productUpdateSchema,
  storeCreateSchema,
  storeQuerySchema,
  storeUpdateSchema,
  type ProductCreateInput,
  type ProductUpdateInput,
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

  @Get(":id/products")
  @RequirePermission("store:read")
  listProducts(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number
  ) {
    return this.stores.listProducts(req.user!, id);
  }

  @Post(":id/products")
  @RequirePermission("store:write")
  @UseGuards(CsrfGuard)
  createProduct(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(productCreateSchema)) body: ProductCreateInput
  ) {
    return this.stores.createProduct(req.user!, id, body);
  }

  @Patch(":id/products/:productId")
  @RequirePermission("store:write")
  @UseGuards(CsrfGuard)
  updateProduct(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Param("productId", ParseIntPipe) productId: number,
    @Body(new ZodValidationPipe(productUpdateSchema)) body: ProductUpdateInput
  ) {
    return this.stores.updateProduct(req.user!, id, productId, body);
  }
}
