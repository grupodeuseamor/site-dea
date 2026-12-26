import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Roles } from "../auth/roles.decorator.js";
import { RolesGuard } from "../auth/roles.guard.js";
import { SessionAuthGuard } from "../auth/session-auth.guard.js";
import { toOpenApiSchema } from "../common/openapi/setup-openapi.js";
import { UserRole } from "../generated/prisma/client.js";
import { MediaCleanupService } from "./media-cleanup.service.js";
import {
  type CleanupUploadedImagesInput,
  cleanupUploadedImagesSchema,
  MAX_IMAGE_SIZE_BYTES,
  uploadFolderSchema,
  uploadImageResponseSchema,
} from "./storage.schema.js";
import { StorageService, type UploadedFileLike } from "./storage.service.js";

@ApiTags("Admin · Uploads")
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: "Sessão ausente, inválida ou expirada" })
@ApiForbiddenResponse({ description: "Usuário sem permissão de administrador" })
@Controller("admin/uploads")
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class StorageAdminController {
  constructor(
    private readonly storageService: StorageService,
    private readonly mediaCleanupService: MediaCleanupService,
  ) {}

  @Post("images")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: {
        fileSize: MAX_IMAGE_SIZE_BYTES,
        files: 1,
      },
    }),
  )
  @ApiOperation({ summary: "Envia uma imagem (JPG, PNG, WebP ou GIF, até 5 MB) para o bucket S3" })
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file"],
      properties: {
        file: { type: "string", format: "binary" },
        folder: { type: "string", enum: ["products", "store-settings"], default: "products" },
      },
    },
  })
  @ApiCreatedResponse({ schema: toOpenApiSchema(uploadImageResponseSchema) })
  uploadImage(
    @UploadedFile() file: UploadedFileLike | undefined,
    @Body("folder") rawFolder?: string,
  ) {
    const parsedFolder = uploadFolderSchema.safeParse(rawFolder ?? undefined);
    if (!parsedFolder.success) {
      throw new BadRequestException("Pasta inválida. Use 'products' ou 'store-settings'.");
    }
    return this.storageService.uploadImage(file, parsedFolder.data);
  }

  @Post("images/cleanup")
  @HttpCode(200)
  @ApiOperation({
    summary: "Descarta imagens enviadas que não estão referenciadas no banco (rollback de upload)",
  })
  @ApiOkResponse({
    schema: {
      type: "object",
      properties: {
        deleted: { type: "array", items: { type: "string" } },
        skipped: { type: "array", items: { type: "string" } },
      },
    },
  })
  cleanupImages(@Body({ schema: cleanupUploadedImagesSchema }) body: CleanupUploadedImagesInput) {
    return this.mediaCleanupService.discardIfUnused(body.urls);
  }
}
