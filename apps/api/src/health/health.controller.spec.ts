import { Test } from "@nestjs/testing";
import { TerminusModule } from "@nestjs/terminus";
import { describe, expect, it } from "vitest";
import { HealthController } from "./health.controller.js";

describe("HealthController", () => {
  it("retorna status ok nos probes live e ready", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [TerminusModule],
      controllers: [HealthController],
    }).compile();

    const controller = moduleRef.get(HealthController);

    await expect(controller.live()).resolves.toMatchObject({ status: "ok" });
    await expect(controller.ready()).resolves.toMatchObject({ status: "ok" });
  });
});
