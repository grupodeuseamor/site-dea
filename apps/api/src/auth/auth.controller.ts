import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ApiBadRequestResponse,
  ApiFoundResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Request, Response } from "express";
import { toOpenApiSchema } from "../common/openapi/setup-openapi.js";
import type { Env } from "../config/env.schema.js";
import { AuthProvider } from "../generated/prisma/client.js";
import {
  ACCESS_COOKIE_NAME,
  OAUTH_TRANSACTION_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
} from "./auth.constants.js";
import {
  clearAuthCookies,
  clearOAuthTransactionCookie,
  readCookie,
  setAccessCookie,
  setOAuthTransactionCookie,
  setRefreshCookie,
} from "./auth.cookies.js";
import { AuthFlowError } from "./auth.errors.js";
import {
  authUserResponseSchema,
  type UpdateProfileInput,
  updateProfileSchema,
} from "./auth.schema.js";
import { AuthService } from "./auth.service.js";

function firstQueryString(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === "string") {
    return value[0];
  }
  return undefined;
}

@ApiTags("Auth")
@Controller("auth")
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Get("google")
  @ApiOperation({ summary: "Inicia o login com Google" })
  @ApiFoundResponse({ description: "Redireciona para a tela de autorização do Google" })
  async startGoogleLogin(
    @Query("returnTo") returnTo: unknown,
    @Res() res: Response,
  ): Promise<void> {
    const security = this.cookieSecurity();
    try {
      const result = await this.authService.startLogin(AuthProvider.GOOGLE, returnTo);
      setOAuthTransactionCookie(res, result.transactionToken, security);
      res.redirect(HttpStatus.FOUND, result.authorizationUrl);
    } catch (error) {
      this.redirectLoginError(res, error, "início do login Google");
    }
  }

  @Get("google/callback")
  @ApiOperation({ summary: "Callback OAuth do Google" })
  @ApiFoundResponse({ description: "Redireciona para a página interna de retorno ou /login" })
  async googleCallback(@Req() req: Request, @Res() res: Response): Promise<void> {
    const security = this.cookieSecurity();
    const transactionToken = readCookie(req, OAUTH_TRANSACTION_COOKIE_NAME);
    clearOAuthTransactionCookie(res, security);
    const query = req.query as Record<string, unknown>;

    try {
      const result = await this.authService.handleCallback(AuthProvider.GOOGLE, {
        code: firstQueryString(query.code),
        state: firstQueryString(query.state),
        error: firstQueryString(query.error),
        transactionToken,
        originalUrl: req.originalUrl,
      });
      setAccessCookie(res, result.accessToken, result.accessMaxAgeSeconds, security);
      setRefreshCookie(res, result.refreshToken, result.refreshMaxAgeSeconds, security);
      res.redirect(HttpStatus.FOUND, result.redirectTo);
    } catch (error) {
      this.redirectLoginError(res, error, "callback do Google");
    }
  }

  @Get("me")
  @ApiOperation({ summary: "Retorna o usuário da sessão atual" })
  @ApiOkResponse({ schema: toOpenApiSchema(authUserResponseSchema) })
  @ApiUnauthorizedResponse({ description: "Sessão ausente, inválida ou expirada" })
  getMe(@Req() req: Request) {
    return this.authService.getMe(readCookie(req, ACCESS_COOKIE_NAME));
  }

  @Patch("me")
  @ApiOperation({ summary: "Atualiza os dados do perfil do usuário da sessão atual" })
  @ApiOkResponse({ schema: toOpenApiSchema(authUserResponseSchema) })
  @ApiBadRequestResponse({ description: "Dados de perfil inválidos" })
  @ApiUnauthorizedResponse({ description: "Sessão ausente, inválida ou expirada" })
  updateMe(@Req() req: Request, @Body({ schema: updateProfileSchema }) body: UpdateProfileInput) {
    return this.authService.updateProfile(readCookie(req, ACCESS_COOKIE_NAME), body);
  }

  @Post("refresh")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Renova o access token usando o refresh token" })
  @ApiNoContentResponse({ description: "Cookies de sessão renovados" })
  @ApiUnauthorizedResponse({
    description: "Refresh token ausente, inválido, expirado ou reutilizado",
  })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const security = this.cookieSecurity();
    try {
      const result = await this.authService.refresh(readCookie(req, REFRESH_COOKIE_NAME));
      setAccessCookie(res, result.accessToken, result.accessMaxAgeSeconds, security);
      setRefreshCookie(res, result.refreshToken, result.refreshMaxAgeSeconds, security);
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        clearAuthCookies(res, security);
      }
      throw error;
    }
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Encerra a sessão atual e limpa os cookies" })
  @ApiNoContentResponse({ description: "Sessão encerrada" })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const security = this.cookieSecurity();
    try {
      await this.authService.logout(readCookie(req, REFRESH_COOKIE_NAME));
    } finally {
      clearAuthCookies(res, security);
      clearOAuthTransactionCookie(res, security);
    }
  }

  private cookieSecurity(): { secure: boolean } {
    return {
      secure: this.config.get("NODE_ENV", { infer: true }) === "production",
    };
  }

  private redirectLoginError(res: Response, error: unknown, context: string): void {
    if (error instanceof AuthFlowError) {
      this.redirectToLoginError(res, error.code);
      return;
    }

    this.logger.error(
      {
        context,
        errorName: error instanceof Error ? error.name : typeof error,
      },
      "Erro inesperado no fluxo de autenticação",
    );
    this.redirectToLoginError(res, "erro_inesperado");
  }

  private redirectToLoginError(res: Response, code: string): void {
    const webAppUrl = this.config.get("WEB_APP_URL", { infer: true });
    const target = new URL("/login", webAppUrl);
    target.searchParams.set("erro", code);
    res.redirect(HttpStatus.FOUND, target.toString());
  }
}
