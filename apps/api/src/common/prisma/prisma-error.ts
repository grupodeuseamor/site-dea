import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../generated/prisma/client.js";

export function isPrismaErrorCode(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

export function rethrowPrismaAsHttpException(error: unknown, resourceName: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2002":
        throw new ConflictException(`Registro duplicado para ${resourceName}.`);
      case "P2025":
        throw new NotFoundException(`${resourceName} não encontrado(a).`);
      case "P2003":
        throw new BadRequestException(`Referência inválida ao persistir ${resourceName}.`);
      default:
        break;
    }
  }
  throw error;
}
