import { TerminusModule } from "@nestjs/terminus";
import { Test } from "@nestjs/testing";
import { describe, expect, it, vi } from "vitest";
import { PrismaService } from "../prisma/prisma.service.js";
import { HealthController } from "./health.controller.js";

describe("HealthController", () => {
  it("retorna status ok nos probes live e ready quando o banco responde", async () => {
    const ping = vi.fn().mockResolvedValue(undefined);
    const moduleRef = await Test.createTestingModule({
      imports: [TerminusModule],
      controllers: [HealthController],
      providers: [
        {
          provide: PrismaService,
          useValue: { ping },
        },
      ],
    }).compile();

    const controller = moduleRef.get(HealthController);

    await expect(controller.live()).resolves.toMatchObject({ status: "ok" });
    await expect(controller.ready()).resolves.toMatchObject({
      status: "ok",
      details: { database: { status: "up" } },
    });
    expect(ping).toHaveBeenCalledTimes(1);
  });
});
