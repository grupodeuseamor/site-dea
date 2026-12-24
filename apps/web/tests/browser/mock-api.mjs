import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.MOCK_API_PORT ?? 3101);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { tags: TAGS, products: PRODUCTS } = JSON.parse(
  fs.readFileSync(path.join(__dirname, "fixtures.json"), "utf8"),
);

function sendJson(res, status, payload) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function listParam(searchParams, key) {
  return searchParams
    .getAll(key)
    .flatMap((value) => value.split(","))
    .map((value) => value.trim())
    .filter(Boolean);
}

function optionalIntParam(searchParams, key) {
  const raw = searchParams.get(key)?.trim();
  if (!raw || !/^\d+$/.test(raw)) return null;
  return Number(raw);
}

function handleListProducts(searchParams, res) {
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(
    50,
    Math.max(1, Number.parseInt(searchParams.get("pageSize") ?? "20", 10) || 20),
  );
  const search = searchParams.get("search")?.trim().toLowerCase();
  const tagFilters = [
    ...new Set([...listParam(searchParams, "tags"), ...listParam(searchParams, "tag")]),
  ];
  const sizeFilters = [
    ...new Set([...listParam(searchParams, "sizes"), ...listParam(searchParams, "size")]),
  ];
  const minPriceCents = optionalIntParam(searchParams, "minPriceCents");
  const maxPriceCents = optionalIntParam(searchParams, "maxPriceCents");
  const inStock = searchParams.get("inStock");
  const sortBy = searchParams.get("sortBy") ?? "name";
  const sortDir = searchParams.get("sortDir") ?? "asc";

  let items = [...PRODUCTS];

  if (search) {
    items = items.filter(
      (product) =>
        product.name.toLowerCase().includes(search) ||
        product.description.toLowerCase().includes(search),
    );
  }
  if (tagFilters.length > 0) {
    items = items.filter((product) => product.tags.some((item) => tagFilters.includes(item.slug)));
  }
  if (sizeFilters.length > 0) {
    items = items.filter((product) =>
      product.sizes.some((item) => sizeFilters.includes(item.size)),
    );
  }
  if (minPriceCents !== null) {
    items = items.filter((product) => product.priceCents >= minPriceCents);
  }
  if (maxPriceCents !== null) {
    items = items.filter((product) => product.priceCents <= maxPriceCents);
  }
  if (inStock === "true") {
    items = items.filter((product) =>
      product.sizes.some(
        (item) => item.available && (sizeFilters.length === 0 || sizeFilters.includes(item.size)),
      ),
    );
  }
  if (inStock === "false") {
    items = items.filter((product) => !product.sizes.some((item) => item.available));
  }

  const direction = sortDir === "desc" ? -1 : 1;
  items.sort((a, b) => {
    if (sortBy === "priceCents") return (a.priceCents - b.priceCents) * direction;
    return a.name.localeCompare(b.name, "pt-BR") * direction;
  });

  const total = items.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  const paged = items.slice(start, start + pageSize);

  sendJson(res, 200, {
    items: paged,
    meta: { page, pageSize, total, totalPages },
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  const { pathname, searchParams } = url;

  if (pathname === "/health/live") {
    sendJson(res, 200, { status: "ok" });
    return;
  }

  if (pathname === "/api/v1/store-settings") {
    const featured = PRODUCTS[0];
    sendJson(res, 200, {
      featuredProduct: featured,
      featuredImage: { url: featured.images[0].url, alt: featured.images[0].alt },
    });
    return;
  }

  if (pathname === "/api/v1/tags") {
    sendJson(res, 200, {
      items: TAGS,
      meta: { page: 1, pageSize: 50, total: TAGS.length, totalPages: 1 },
    });
    return;
  }

  if (pathname === "/api/v1/products") {
    handleListProducts(searchParams, res);
    return;
  }

  if (pathname.startsWith("/api/v1/products/")) {
    const slug = decodeURIComponent(pathname.slice("/api/v1/products/".length));
    const product = PRODUCTS.find((item) => item.slug === slug);
    if (!product) {
      sendJson(res, 404, { title: "Not Found", status: 404 });
      return;
    }
    sendJson(res, 200, product);
    return;
  }

  sendJson(res, 404, { title: "Not Found", status: 404 });
});

server.listen(PORT, "127.0.0.1");
