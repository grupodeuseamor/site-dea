import { Controller, Get, Param, Res } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import type { Response } from "express";
import { type MediaParams, mediaParamsSchema } from "./storage.schema.js";
import { StorageService } from "./storage.service.js";

@ApiTags("Media")
@SkipThrottle()
@Controller("media")
export class MediaController {
  constructor(private readonly storageService: StorageService) {}

  @Get(":folder/:filename")
  @ApiOperation({ summary: "Serve uma imagem armazenada no bucket privado S3" })
  @ApiOkResponse({ description: "Conteúdo binário da imagem" })
  async getImage(
    @Param({ schema: mediaParamsSchema }) params: MediaParams,
    @Res() res: Response,
  ): Promise<void> {
    const media = await this.storageService.getObjectStream(params.folder, params.filename);

    res.setHeader("Content-Type", media.contentType);
    if (media.contentLength !== undefined) {
      res.setHeader("Content-Length", String(media.contentLength));
    }
    if (media.etag) {
      res.setHeader("ETag", media.etag);
    }
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    // Permite que o frontend em outra origem (ex.: localhost:3000) exiba a imagem.
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");

    media.stream.on("error", () => {
      if (!res.headersSent) {
        res.status(500).end();
      } else {
        res.destroy();
      }
    });

    media.stream.pipe(res);
  }
}
