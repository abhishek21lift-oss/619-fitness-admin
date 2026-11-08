import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { SessionUser } from "./auth.types.js";

export const CurrentUser = createParamDecorator(
  (field: keyof SessionUser | undefined, context: ExecutionContext) => {
    const user = context.switchToHttp().getRequest<{ user?: SessionUser | null }>().user;
    return field ? user?.[field] : user;
  }
);
