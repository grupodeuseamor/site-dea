import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller.js";
import { AuthRepository } from "./auth.repository.js";
import { AuthService } from "./auth.service.js";
import { OAuthProviderRegistry } from "./oauth/oauth-provider.registry.js";

@Module({
  controllers: [AuthController],
  providers: [AuthRepository, AuthService, OAuthProviderRegistry],
  exports: [AuthService],
})
export class AuthModule {}
