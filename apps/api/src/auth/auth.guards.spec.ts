import "reflect-metadata";
import { type ExecutionContext, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { describe, expect, it, vi } from "vitest";
import { UserRole } from "../generated/prisma/client.js";
import type { AuthService } from "./auth.service.js";
import { ROLES_METADATA_KEY, Roles } from "./roles.decorator.js";
import { RolesGuard } from "./roles.guard.js";
import { type AuthenticatedRequest, SessionAuthGuard } from "./session-auth.guard.js";

function createContext(request: Partial<AuthenticatedRequest>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;
}

function makeUser(role: UserRole) {
  return {
    id: "01940000-0000-7000-8000-000000000001",
    name: "Maria Silva",
    role,
    avatarUrl: null,
    phone: null,
    addressPostalCode: null,
    addressStreet: null,
    addressNumber: null,
    addressComplement: null,
    addressNeighborhood: null,
    addressCity: null,
    addressState: null,
    createdAt: new Date("2026-12-25T12:00:00.000Z"),
    updatedAt: new Date("2026-12-25T12:00:00.000Z"),
    oauthAccounts: [],
  };
}

describe("SessionAuthGuard", () => {
  it("lê o cookie dea_access, autentica e anexa o usuário à requisição", async () => {
    const user = makeUser(UserRole.ADMIN);
    const authService = {
      authenticateAccessToken: vi.fn().mockResolvedValue(user),
    } as unknown as AuthService;
    const guard = new SessionAuthGuard(authService);
    const request: Partial<AuthenticatedRequest> = { cookies: { dea_access: "access-token" } };

    await expect(guard.canActivate(createContext(request))).resolves.toBe(true);
    expect(authService.authenticateAccessToken).toHaveBeenCalledWith("access-token");
    expect(request.user).toBe(user);
  });

  it("repassa cookie ausente e propaga o erro de sessão inválida", async () => {
    const authService = {
      authenticateAccessToken: vi.fn().mockRejectedValue(new UnauthorizedException()),
    } as unknown as AuthService;
    const guard = new SessionAuthGuard(authService);
    const request: Partial<AuthenticatedRequest> = {};

    await expect(guard.canActivate(createContext(request))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(authService.authenticateAccessToken).toHaveBeenCalledWith(undefined);
    expect(request.user).toBeUndefined();
  });
});

describe("RolesGuard", () => {
  function makeGuard(roles: UserRole[] | undefined) {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(roles),
    } as unknown as Reflector;
    return { guard: new RolesGuard(reflector), reflector };
  }

  it("libera rotas sem metadado @Roles", () => {
    const { guard } = makeGuard(undefined);
    expect(guard.canActivate(createContext({}))).toBe(true);
  });

  it("consulta o metadado no handler e na classe", () => {
    const { guard, reflector } = makeGuard([UserRole.ADMIN]);
    const context = createContext({ user: makeUser(UserRole.ADMIN) });

    expect(guard.canActivate(context)).toBe(true);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(ROLES_METADATA_KEY, [
      undefined,
      undefined,
    ]);
  });

  it("libera usuário ADMIN e bloqueia CUSTOMER com 403", () => {
    const { guard } = makeGuard([UserRole.ADMIN]);

    expect(guard.canActivate(createContext({ user: makeUser(UserRole.ADMIN) }))).toBe(true);
    expect(() => guard.canActivate(createContext({ user: makeUser(UserRole.CUSTOMER) }))).toThrow(
      ForbiddenException,
    );
  });

  it("exige usuário autenticado quando há roles obrigatórias", () => {
    const { guard } = makeGuard([UserRole.ADMIN]);
    expect(() => guard.canActivate(createContext({}))).toThrow(UnauthorizedException);
  });

  it("registra as roles informadas via decorator", () => {
    class ExampleController {
      @Roles(UserRole.ADMIN)
      handler() {}
    }

    expect(Reflect.getMetadata(ROLES_METADATA_KEY, ExampleController.prototype.handler)).toEqual([
      UserRole.ADMIN,
    ]);
  });
});
