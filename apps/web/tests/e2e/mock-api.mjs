import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 3101;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { tags: TAGS, products: PRODUCTS } = JSON.parse(
  fs.readFileSync(path.join(__dirname, "fixtures.json"), "utf8"),
);

const ALLOWED_ORIGINS = new Set(["http://127.0.0.1:3100"]);

const AUTH_USER = {
  id: "01940000-0000-7000-8000-000000000001",
  name: "Maria Silva",
  role: "CUSTOMER",
  email: "maria@example.com",
  avatarUrl: null,
  phone: "11912345678",
  address: {
    postalCode: "01001000",
    street: "Praça da Sé",
    number: "100",
    complement: "Sala 1",
    neighborhood: "Sé",
    city: "São Paulo",
    state: "SP",
  },
  providers: [{ provider: "GOOGLE", email: "maria@example.com" }],
};

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function validateProfilePayload(body) {
  const errors = [];
  if (typeof body?.name !== "string" || body.name.trim().length < 2) {
    errors.push("O nome deve ter ao menos 2 caracteres.");
  }
  if (body?.phone !== null && !/^\d{10,11}$/.test(String(body?.phone ?? ""))) {
    errors.push("O telefone deve conter DDD e 8 ou 9 dígitos.");
  }
  if (body?.address !== null) {
    const address = body?.address;
    if (
      typeof address !== "object" ||
      !/^\d{8}$/.test(String(address?.postalCode ?? "")) ||
      typeof address?.street !== "string" ||
      address.street.trim().length === 0 ||
      typeof address?.number !== "string" ||
      address.number.trim().length === 0 ||
      typeof address?.neighborhood !== "string" ||
      address.neighborhood.trim().length === 0 ||
      typeof address?.city !== "string" ||
      address.city.trim().length === 0 ||
      !/^[A-Z]{2}$/.test(String(address?.state ?? ""))
    ) {
      errors.push("Endereço inválido.");
    }
  }
  return errors;
}

const VALID_ACCESS_TOKEN = "valid-access-token";
const ADMIN_ACCESS_TOKEN = "admin-access-token";
const VALID_REFRESH_TOKEN_PREFIX = "valid-refresh-token";

/** Produtos criados pelos testes; ficam fora da listagem para não interferir nos demais. */
const createdProducts = new Map();
let createdCount = 0;

const TIMESTAMP = "2026-01-01T00:00:00.000Z";

function toAdminTag(tag) {
  return { ...tag, active: true, createdAt: TIMESTAMP, updatedAt: TIMESTAMP, deletedAt: null };
}

function toOrder(overrides = {}) {
  return {
    id: "01970000-0000-7000-8000-000000000001",
    number: 12,
    status: "AWAITING_VALIDATION",
    totalCents: 6500,
    items: [
      {
        id: "01970000-0000-7000-8000-000000000002",
        productSizeId: "01970000-0000-7000-8000-000000000003",
        productName: "Camiseta do Grupo",
        size: "M",
        unitPriceCents: 6500,
        quantity: 1,
        imageUrl: null,
        imageAlt: null,
      },
    ],
    createdAt: TIMESTAMP,
    paidAt: null,
    events: [{ toStatus: "AWAITING_VALIDATION", createdAt: TIMESTAMP }],
    cancellation: null,
    ...overrides,
  };
}

function toAdminOrder(overrides = {}) {
  return {
    ...toOrder(overrides),
    customerName: "Maria Silva",
    customerPhone: "11912345678",
    events: [
      {
        fromStatus: null,
        toStatus: "AWAITING_VALIDATION",
        actorName: "Maria Silva",
        createdAt: TIMESTAMP,
      },
    ],
  };
}

const PRODUCT_NAME_BY_SIZE = new Map(
  PRODUCTS.flatMap((product) => product.sizes.map((size) => [size.id, [product, size]])),
);

/** Carrinhos salvos, um por cookie `mock_cart`, para os testes não se misturarem. */
const CARTS = new Map();

function cartItem(productSizeId, quantity) {
  const [product, size] = PRODUCT_NAME_BY_SIZE.get(productSizeId);
  return {
    productId: product.id,
    productSizeId,
    slug: product.slug,
    name: product.name,
    size: size.size,
    priceCents: product.priceCents,
    stockQuantity: size.stockQuantity,
    image: product.images[0]?.url ?? "",
    imageAlt: product.images[0]?.alt ?? product.name,
    quantity,
  };
}

function handleCartRequest(req, res, pathname) {
  const cookies = parseCookies(req);
  if (![VALID_ACCESS_TOKEN, ADMIN_ACCESS_TOKEN].includes(cookies.dea_access)) {
    sendProblem(res, 401, "Unauthorized", "Sessão inválida ou expirada.");
    return;
  }
  const key = cookies.mock_cart ?? cookies.dea_access;
  const cart = CARTS.get(key) ?? new Map();
  CARTS.set(key, cart);
  const reply = (extra = {}) =>
    sendJson(res, 200, {
      items: [...cart].map(([id, quantity]) => cartItem(id, quantity)),
      notices: [],
      ...extra,
    });
  const itemId = pathname.startsWith("/api/v1/cart/items/") ? pathname.split("/").at(-1) : null;

  if (req.method === "GET") return reply();
  if (req.method === "DELETE") {
    if (itemId) cart.delete(itemId);
    else cart.clear();
    return reply();
  }
  readJsonBody(req).then((body) => {
    if (itemId) {
      cart.set(itemId, body.quantity);
      return reply();
    }
    const hadItems = cart.size > 0;
    for (const line of body.items) {
      cart.set(line.productSizeId, Math.max(cart.get(line.productSizeId) ?? 0, line.quantity));
    }
    return reply({ hadItems });
  });
}

/** Listas de interesse, separadas como os carrinhos. */
const WISHLISTS = new Map();

function wishlistItem(productSizeId, quantity) {
  const [product, size] = PRODUCT_NAME_BY_SIZE.get(productSizeId);
  return {
    productSizeId,
    slug: product.slug,
    name: product.name,
    size: size.size,
    priceCents: product.priceCents,
    image: product.images[0]?.url ?? "",
    imageAlt: product.images[0]?.alt ?? product.name,
    quantity,
    available: size.stockQuantity > 0,
    createdAt: TIMESTAMP,
  };
}

function handleWishlistRequest(req, res, pathname) {
  const cookies = parseCookies(req);
  if (![VALID_ACCESS_TOKEN, ADMIN_ACCESS_TOKEN].includes(cookies.dea_access)) {
    sendProblem(res, 401, "Unauthorized", "Sessão inválida ou expirada.");
    return;
  }
  const key = cookies.mock_cart ?? cookies.dea_access;
  const list = WISHLISTS.get(key) ?? new Map();
  WISHLISTS.set(key, list);
  const reply = () =>
    sendJson(res, 200, { items: [...list].map(([id, quantity]) => wishlistItem(id, quantity)) });
  const itemId = pathname.split("/").at(-1);

  if (req.method === "GET") return reply();
  if (req.method === "DELETE") {
    list.delete(itemId);
    return reply();
  }
  readJsonBody(req).then((body) => {
    list.set(itemId, body.quantity);
    reply();
  });
}

function toWishlistDemand() {
  const product = PRODUCTS.find((item) => item.sizes.some((size) => !size.available));
  const size = product.sizes.find((item) => !item.available);
  return {
    products: [
      {
        productId: product.id,
        name: product.name,
        image: product.images[0]?.url ?? "",
        imageAlt: product.images[0]?.alt ?? product.name,
        active: true,
        totalQuantity: 3,
        totalPeople: 1,
        sizes: [
          {
            productSizeId: size.id,
            size: size.size,
            quantity: 3,
            people: [
              {
                userId: AUTH_USER.id,
                name: AUTH_USER.name,
                phone: AUTH_USER.phone,
                emails: [AUTH_USER.email],
                quantity: 3,
                createdAt: TIMESTAMP,
              },
            ],
          },
        ],
      },
    ],
  };
}

/** Sem estado: cada resposta é montada só com o que veio na requisição. */
function handleOrderRequest(req, res, pathname) {
  if (parseCookies(req).dea_access !== VALID_ACCESS_TOKEN) {
    sendProblem(res, 401, "Unauthorized", "Sessão inválida ou expirada.");
    return;
  }
  if (pathname === "/api/v1/orders" && req.method === "GET") {
    sendJson(res, 200, {
      items: [toOrder()],
      meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
    });
    return;
  }
  readJsonBody(req).then((body) => {
    if (pathname.endsWith("/cancel")) {
      sendJson(
        res,
        200,
        toOrder({
          status: "CANCELLED",
          cancellation: {
            by: "CUSTOMER",
            reason: body.reason,
            at: TIMESTAMP,
            refundedAt: null,
          },
        }),
      );
      return;
    }
    const items = body.items.map((line, index) => {
      const [product, size] = PRODUCT_NAME_BY_SIZE.get(line.productSizeId);
      return {
        id: `item-${index}`,
        productSizeId: line.productSizeId,
        productName: product.name,
        size: size.size,
        unitPriceCents: line.unitPriceCents,
        quantity: line.quantity,
        imageUrl: null,
        imageAlt: null,
      };
    });
    const totalCents = items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0);
    sendJson(res, 201, toOrder({ items, totalCents }));
  });
}

function toAdminProduct(id, body) {
  return {
    id,
    slug: body.slug,
    name: body.name,
    description: body.description,
    priceCents: body.priceCents,
    active: body.active,
    internalNote: body.internalNote ?? null,
    sizes: body.sizes.map((item, index) => ({
      ...item,
      id: `${id}-size-${index}`,
      available: item.active && item.stockQuantity > 0,
      createdAt: TIMESTAMP,
      updatedAt: TIMESTAMP,
      deletedAt: null,
    })),
    images: [],
    tags: TAGS.filter((tag) => body.tagIds?.includes(tag.id)).map(toAdminTag),
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
    deletedAt: null,
  };
}

function handleAdminRequest(req, res, pathname, searchParams) {
  const token = parseCookies(req).dea_access;
  if (token === VALID_ACCESS_TOKEN) {
    sendProblem(res, 403, "Forbidden", "Acesso restrito a administradores.");
    return;
  }
  if (token !== ADMIN_ACCESS_TOKEN) {
    sendProblem(res, 401, "Unauthorized", "Sessão inválida ou expirada.");
    return;
  }

  const save = (id, status) =>
    readJsonBody(req).then((body) => {
      const product = toAdminProduct(id, body);
      createdProducts.set(id, product);
      sendJson(res, status, product);
    });

  if (pathname === "/api/v1/admin/orders" && req.method === "GET") {
    const order = toAdminOrder();
    const search = searchParams.get("search")?.toLowerCase();
    const number = searchParams.get("number");
    const status = searchParams.get("status");
    const matches =
      (!search || order.customerName.toLowerCase().includes(search)) &&
      (!number || Number(number) === order.number) &&
      (!status || status === order.status);
    const items = matches ? [order] : [];
    sendJson(res, 200, {
      items,
      meta: { page: 1, pageSize: 20, total: items.length, totalPages: items.length },
    });
    return;
  }
  if (pathname === "/api/v1/admin/wishlist" && req.method === "GET") {
    sendJson(res, 200, toWishlistDemand());
    return;
  }
  if (pathname.endsWith("/advance") && req.method === "POST") {
    sendJson(res, 200, toAdminOrder({ status: "AWAITING_PAYMENT" }));
    return;
  }
  if (pathname === "/api/v1/admin/tags" && req.method === "GET") {
    sendJson(res, 200, {
      items: TAGS.map(toAdminTag),
      meta: { page: 1, pageSize: 50, total: TAGS.length, totalPages: 1 },
    });
    return;
  }
  if (pathname === "/api/v1/admin/products" && req.method === "GET") {
    sendJson(res, 200, { items: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } });
    return;
  }
  if (pathname === "/api/v1/admin/products" && req.method === "POST") {
    createdCount += 1;
    save(`01960000-0000-7000-8000-${String(createdCount).padStart(12, "0")}`, 201);
    return;
  }

  const id = pathname.slice("/api/v1/admin/products/".length);
  if (createdProducts.has(id) && req.method === "GET") {
    sendJson(res, 200, createdProducts.get(id));
    return;
  }
  if (createdProducts.has(id) && req.method === "PUT") {
    save(id, 200);
    return;
  }

  sendProblem(res, 404, "Not Found", "Recurso não encontrado.");
}

function applyCors(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
  }
}

function sendJson(res, status, payload, extraHeaders = {}) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

function sendNoContent(res, extraHeaders = {}) {
  res.writeHead(204, extraHeaders);
  res.end();
}

function sendProblem(res, status, title, detail, extraHeaders = {}) {
  sendJson(
    res,
    status,
    { type: "about:blank", title, status, detail },
    { "content-type": "application/problem+json; charset=utf-8", ...extraHeaders },
  );
}

function parseCookies(req) {
  const header = req.headers.cookie ?? "";
  const cookies = {};
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (name) {
      cookies[name] = decodeURIComponent(value);
    }
  }
  return cookies;
}

function clearAuthCookies() {
  return [
    "dea_access=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
    "dea_refresh=; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Max-Age=0",
    "dea_oauth_tx=; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Max-Age=0",
  ];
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
    items = items.filter((product) =>
      tagFilters.every((slug) => product.tags.some((item) => item.slug === slug)),
    );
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

  applyCors(req, res);

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "access-control-allow-headers": "content-type",
    });
    res.end();
    return;
  }

  if (pathname === "/health/live") {
    sendJson(res, 200, { status: "ok" });
    return;
  }

  if (pathname === "/api/v1/auth/me") {
    if (req.method === "GET") {
      const cookies = parseCookies(req);
      if (cookies.dea_access === VALID_ACCESS_TOKEN) {
        sendJson(res, 200, AUTH_USER);
        return;
      }
      if (cookies.dea_access === ADMIN_ACCESS_TOKEN) {
        sendJson(res, 200, { ...AUTH_USER, role: "ADMIN" });
        return;
      }
      sendProblem(res, 401, "Unauthorized", "Sessão inválida ou expirada.");
      return;
    }

    if (req.method === "PATCH") {
      const cookies = parseCookies(req);
      if (cookies.dea_access !== VALID_ACCESS_TOKEN) {
        sendProblem(res, 401, "Unauthorized", "Sessão inválida ou expirada.");
        return;
      }
      readJsonBody(req)
        .then((body) => {
          const errors = validateProfilePayload(body);
          if (errors.length > 0) {
            sendJson(
              res,
              400,
              {
                type: "about:blank",
                title: "Bad Request",
                status: 400,
                detail: "Dados de entrada inválidos.",
                errors,
              },
              { "content-type": "application/problem+json; charset=utf-8" },
            );
            return;
          }
          sendJson(res, 200, {
            ...AUTH_USER,
            name: body.name.trim(),
            phone: body.phone,
            address: body.address,
          });
        })
        .catch(() => {
          sendProblem(res, 400, "Bad Request", "JSON inválido.");
        });
      return;
    }

    sendProblem(res, 405, "Method Not Allowed", "Método não permitido.");
    return;
  }

  if (pathname === "/api/v1/auth/refresh") {
    if (req.method !== "POST") {
      sendProblem(res, 405, "Method Not Allowed", "Método não permitido.");
      return;
    }
    const cookies = parseCookies(req);
    const refreshToken = cookies.dea_refresh ?? "";
    if (!refreshToken.startsWith(VALID_REFRESH_TOKEN_PREFIX)) {
      sendProblem(res, 401, "Unauthorized", "Sessão expirada ou inválida.", {
        "set-cookie": clearAuthCookies(),
      });
      return;
    }
    const nextRefreshToken = `${VALID_REFRESH_TOKEN_PREFIX}-${Date.now()}`;
    sendNoContent(res, {
      "set-cookie": [
        `dea_access=${VALID_ACCESS_TOKEN}; Path=/; HttpOnly; SameSite=Lax; Max-Age=3600`,
        `dea_refresh=${nextRefreshToken}; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Max-Age=7200`,
      ],
    });
    return;
  }

  if (pathname === "/api/v1/auth/logout") {
    if (req.method !== "POST") {
      sendProblem(res, 405, "Method Not Allowed", "Método não permitido.");
      return;
    }
    sendNoContent(res, { "set-cookie": clearAuthCookies() });
    return;
  }

  if (pathname.startsWith("/api/v1/admin/")) {
    handleAdminRequest(req, res, pathname, searchParams);
    return;
  }

  if (pathname === "/api/v1/cart" || pathname.startsWith("/api/v1/cart/")) {
    handleCartRequest(req, res, pathname);
    return;
  }

  if (pathname === "/api/v1/wishlist" || pathname.startsWith("/api/v1/wishlist/")) {
    handleWishlistRequest(req, res, pathname);
    return;
  }

  if (pathname === "/api/v1/orders" || pathname.startsWith("/api/v1/orders/")) {
    handleOrderRequest(req, res, pathname);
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
