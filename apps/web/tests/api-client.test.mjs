import assert from "node:assert/strict";
import { test } from "node:test";
import { apiGet, buildQueryString, getApiBaseUrl } from "../src/lib/api/client.ts";
import {
  buildCatalogHref,
  countActiveCatalogFilters,
  hasActiveCatalogFilters,
  normalizeCatalogSearchInput,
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

test("parseCatalogSearchParams valida enums, página e filtros múltiplos", () => {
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
      tags: ["camisetas, devocao", "camisetas"],
      sizes: "GG,P,GG",
      minPriceCents: "1000",
      maxPriceCents: "6500",
      inStock: "true",
      sortBy: "priceCents",
      sortDir: "desc",
    }),
    {
      page: 3,
      pageSize: 12,
      search: "terço",
      tags: ["camisetas", "devocao"],
      sizes: ["GG", "P"],
      minPriceCents: 1000,
      maxPriceCents: 6500,
      inStock: true,
      sortBy: "priceCents",
      sortDir: "desc",
    },
  );

  // Compatibilidade com os aliases legados `tag` e `size` (singulares).
  assert.deepEqual(
    parseCatalogSearchParams({ tag: "devocao", size: "UNICO", tags: "camisetas", sizes: "P" }),
    {
      page: 1,
      pageSize: 12,
      tags: ["camisetas", "devocao"],
      sizes: ["P", "UNICO"],
      sortBy: "name",
      sortDir: "asc",
    },
  );

  // Faixa invertida é ignorada para não gerar erro na API.
  assert.deepEqual(parseCatalogSearchParams({ minPriceCents: "7000", maxPriceCents: "6500" }), {
    page: 1,
    pageSize: 12,
    sortBy: "name",
    sortDir: "asc",
  });

  // Valores inválidos caem nos defaults seguros.
  assert.deepEqual(
    parseCatalogSearchParams({
      page: "-2",
      tags: "INVALID TAG!",
      size: "XXXL",
      minPriceCents: "-10",
      maxPriceCents: "10.5",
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

test("normalizeCatalogSearchInput exige ao menos 3 caracteres, contando espaços", () => {
  assert.equal(normalizeCatalogSearchInput(""), undefined);
  assert.equal(normalizeCatalogSearchInput("te"), undefined);
  assert.equal(normalizeCatalogSearchInput("ter"), "ter");
  assert.equal(normalizeCatalogSearchInput("Ca "), "Ca");
  assert.equal(normalizeCatalogSearchInput("   "), undefined);
  assert.equal(normalizeCatalogSearchInput("  terço  "), "terço");
});

test("hasActiveCatalogFilters, countActiveCatalogFilters e buildCatalogHref preservam e limpam filtros", () => {
  const base = { page: 1, pageSize: 12, sortBy: "name", sortDir: "asc" };
  assert.equal(hasActiveCatalogFilters(base), false);
  assert.equal(hasActiveCatalogFilters({ ...base, tags: ["camisetas"] }), true);
  assert.equal(hasActiveCatalogFilters({ ...base, sizes: ["P"] }), true);
  assert.equal(hasActiveCatalogFilters({ ...base, minPriceCents: 0 }), true);
  assert.equal(hasActiveCatalogFilters({ ...base, maxPriceCents: 5000 }), true);
  assert.equal(hasActiveCatalogFilters({ ...base, inStock: true }), true);

  assert.equal(countActiveCatalogFilters(base), 0);
  assert.equal(
    countActiveCatalogFilters({
      ...base,
      search: "camiseta",
      tags: ["camisetas", "devocao"],
      sizes: ["P"],
      minPriceCents: 1000,
      maxPriceCents: 6500,
      inStock: true,
    }),
    6,
  );

  assert.equal(buildCatalogHref(base, {}), "/#produtos");
  assert.equal(
    buildCatalogHref(
      {
        ...base,
        tags: ["camisetas", "devocao"],
        sizes: ["P"],
        minPriceCents: 1000,
        maxPriceCents: 6500,
        inStock: true,
      },
      { sortBy: "priceCents", sortDir: "desc", page: 2 },
    ),
    "/?tags=camisetas%2Cdevocao&sizes=P&minPriceCents=1000&maxPriceCents=6500&inStock=true&sortBy=priceCents&sortDir=desc&page=2#produtos",
  );
  assert.equal(
    buildCatalogHref({ ...base, tags: ["camisetas"], page: 2 }, { tags: undefined, page: 1 }),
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
