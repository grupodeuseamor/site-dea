import assert from "node:assert/strict";
import { test } from "node:test";
import { apiGet, buildQueryString, getApiBaseUrl } from "../src/lib/api/client.ts";
import {
  buildCatalogHref,
  hasActiveCatalogFilters,
  parseCatalogSearchParams,
} from "../src/lib/api/query.ts";

test("getApiBaseUrl normaliza barras finais e respeita ambiente", () => {
  assert.equal(
    getApiBaseUrl("http://api.local/api/v1///", "production"),
    "http://api.local/api/v1",
  );
  assert.equal(
    getApiBaseUrl("  http://localhost:3001/api/v1/ ", "test"),
    "http://localhost:3001/api/v1",
  );
  assert.equal(getApiBaseUrl(undefined, "development"), "http://localhost:3001/api/v1");
  assert.equal(getApiBaseUrl("", "production"), null);
  assert.equal(getApiBaseUrl(undefined, "production"), null);
});

test("buildQueryString omite valores vazios e serializa booleanos", () => {
  assert.equal(buildQueryString({}), "");
  assert.equal(
    buildQueryString({
      page: 2,
      search: "camiseta",
      tag: undefined,
      size: "",
      inStock: true,
      extra: null,
    }),
    "?page=2&search=camiseta&inStock=true",
  );
});

test("parseCatalogSearchParams valida enums, página e filtros", () => {
  assert.deepEqual(parseCatalogSearchParams({}), {
    page: 1,
    pageSize: 12,
    sortBy: "name",
    sortDir: "asc",
  });

  assert.deepEqual(
    parseCatalogSearchParams({
      page: "3",
      search: "  terço  ",
      tag: "devocao",
      size: "UNICO",
      inStock: "true",
      sortBy: "priceCents",
      sortDir: "desc",
    }),
    {
      page: 3,
      pageSize: 12,
      search: "terço",
      tag: "devocao",
      size: "UNICO",
      inStock: true,
      sortBy: "priceCents",
      sortDir: "desc",
    },
  );

  // Valores inválidos caem nos defaults seguros.
  assert.deepEqual(
    parseCatalogSearchParams({
      page: "-2",
      tag: "INVALID TAG!",
      size: "XXXL",
      inStock: "false",
      sortBy: "hack",
      sortDir: "sideways",
    }),
    {
      page: 1,
      pageSize: 12,
      sortBy: "name",
      sortDir: "asc",
    },
  );
});

test("hasActiveCatalogFilters e buildCatalogHref preservam e limpam filtros", () => {
  const base = { page: 1, pageSize: 12, sortBy: "name", sortDir: "asc" };
  assert.equal(hasActiveCatalogFilters(base), false);
  assert.equal(hasActiveCatalogFilters({ ...base, tag: "camisetas" }), true);

  assert.equal(buildCatalogHref(base, {}), "/#produtos");
  assert.equal(
    buildCatalogHref(
      { ...base, tag: "camisetas" },
      { sortBy: "priceCents", sortDir: "desc", page: 2 },
    ),
    "/?tag=camisetas&sortBy=priceCents&sortDir=desc&page=2#produtos",
  );
  assert.equal(
    buildCatalogHref({ ...base, tag: "camisetas", page: 2 }, { tag: undefined, page: 1 }),
    "/#produtos",
  );
});

test("apiGet trata sucesso, 404, erro HTTP, falha de rede e falta de baseUrl", async () => {
  const noUrl = await apiGet("/products", { baseUrl: null });
  assert.equal(noUrl.ok, false);
  assert.equal(noUrl.kind, "unavailable");

  const ok = await apiGet("/products", {
    baseUrl: "http://api.test/api/v1",
    fetchImpl: async (url) => {
      assert.equal(url, "http://api.test/api/v1/products");
      return new Response(
        JSON.stringify({ items: [], meta: { page: 1, pageSize: 12, total: 0, totalPages: 0 } }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      );
    },
  });
  assert.equal(ok.ok, true);

  const notFound = await apiGet("/products/inexistente", {
    baseUrl: "http://api.test/api/v1",
    fetchImpl: async () => new Response("{}", { status: 404 }),
  });
  assert.equal(notFound.ok, false);
  assert.equal(notFound.kind, "not_found");
  assert.equal(notFound.status, 404);

  const serverError = await apiGet("/products", {
    baseUrl: "http://api.test/api/v1",
    fetchImpl: async () => new Response("erro", { status: 503 }),
  });
  assert.equal(serverError.ok, false);
  assert.equal(serverError.kind, "unavailable");
  assert.equal(serverError.status, 503);

  const networkError = await apiGet("/products", {
    baseUrl: "http://api.test/api/v1",
    fetchImpl: async () => {
      throw new Error("ECONNREFUSED");
    },
  });
  assert.equal(networkError.ok, false);
  assert.equal(networkError.kind, "unavailable");

  const invalidJson = await apiGet("/products", {
    baseUrl: "http://api.test/api/v1",
    fetchImpl: async () => new Response(JSON.stringify("texto"), { status: 200 }),
  });
  assert.equal(invalidJson.ok, false);
  assert.equal(invalidJson.kind, "invalid_response");
});
