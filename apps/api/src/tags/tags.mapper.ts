import type { Tag } from "../generated/prisma/client.js";
import type { AdminTagResponse, PublicTagResponse } from "./tags.schema.js";

export function toPublicTagResponse(tag: Tag): PublicTagResponse {
  return {
    id: tag.id,
    name: tag.name,
    slug: tag.slug,
  };
}

export function toAdminTagResponse(tag: Tag): AdminTagResponse {
  return {
    id: tag.id,
    name: tag.name,
    slug: tag.slug,
    active: tag.active,
    createdAt: tag.createdAt.toISOString(),
    updatedAt: tag.updatedAt.toISOString(),
    deletedAt: tag.deletedAt ? tag.deletedAt.toISOString() : null,
  };
}
