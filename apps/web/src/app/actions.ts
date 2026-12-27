"use server";

import { updateTag } from "next/cache";
import { getServerAuthUser } from "@/lib/api/session";

/** Criar ou cancelar pedido muda o estoque: descarta o catálogo em cache. */
export async function refreshCatalogAction(): Promise<void> {
  if (!(await getServerAuthUser())) return;
  updateTag("products");
  updateTag("store-settings");
}
