import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { ACCESS_COOKIE_NAME } from "./auth.constants.js";
import { readCookie } from "./auth.cookies.js";
import type { UserWithOAuthAccounts } from "./auth.repository.js";
import { AuthService } from "./auth.service.js";

export interface AuthenticatedRequest extends Request {
  user?: UserWithOAuthAccounts;
}

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = await this.authService.authenticateAccessToken(
      readCookie(request, ACCESS_COOKIE_NAME),
    );
    request.user = user;
    return true;
  }
}
