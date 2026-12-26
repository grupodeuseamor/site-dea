import { SetMetadata } from "@nestjs/common";
import type { UserRole } from "../generated/prisma/client.js";

export const ROLES_METADATA_KEY = "dea:roles";

export function Roles(...roles: UserRole[]): MethodDecorator & ClassDecorator {
  return SetMetadata(ROLES_METADATA_KEY, roles);
}
