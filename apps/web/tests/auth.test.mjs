import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AUTH_ERROR_MESSAGES,
  buildLoginPageHref,
  buildLoginUrl,
  getAuthErrorMessage,
  getFirstName,
  getPublicApiBaseUrl,
  isAuthUser,
  PROVIDER_LABELS,
  sanitizeReturnTo,
} from "../src/lib/auth.ts";
import { digitsOnly, formatPhone, formatPostalCode } from "../src/lib/br-format.ts";

test("getPublicApiBaseUrl normaliza espaços e barras finais", () => {
  assert.equal(getPublicApiBaseUrl("  http://localhost:3001/// "), "http://localhost:3001");
  assert.equal(getPublicApiBaseUrl("https://api.dea.example/"), "https://api.dea.example");
  assert.equal(getPublicApiBaseUrl(""), null);
  assert.equal(getPublicApiBaseUrl("   "), null);
  assert.equal(getPublicApiBaseUrl(undefined), null);
});

test("sanitizeReturnTo aceita apenas caminhos internos", () => {
  assert.equal(sanitizeReturnTo("/"), "/");
  assert.equal(sanitizeReturnTo("/produtos/camiseta"), "/produtos/camiseta");
  assert.equal(sanitizeReturnTo("/carrinho?item=1#topo"), "/carrinho?item=1#topo");
  assert.equal(sanitizeReturnTo("  /admin  "), "/admin");
  assert.equal(sanitizeReturnTo("/produtos/../carrinho"), "/carrinho");
});

test("sanitizeReturnTo cai na home para destinos externos ou inválidos", () => {
  assert.equal(sanitizeReturnTo("https://exemplo.com"), "/");
  assert.equal(sanitizeReturnTo("http://exemplo.com/login"), "/");
  assert.equal(sanitizeReturnTo("//exemplo.com"), "/");
  assert.equal(sanitizeReturnTo("/\\exemplo.com"), "/");
  assert.equal(sanitizeReturnTo("javascript:alert(1)"), "/");
  assert.equal(sanitizeReturnTo("produtos"), "/");
  assert.equal(sanitizeReturnTo("/produtos\nSet-Cookie: x=1"), "/");
  assert.equal(sanitizeReturnTo(""), "/");
  assert.equal(sanitizeReturnTo("   "), "/");
  assert.equal(sanitizeReturnTo(null), "/");
  assert.equal(sanitizeReturnTo(undefined), "/");
});

test("buildLoginUrl monta a URL da API com returnTo sanitizado", () => {
  assert.equal(
    buildLoginUrl("/carrinho?item=1", "http://localhost:3001/"),
    "http://localhost:3001/api/v1/auth/google?returnTo=%2Fcarrinho%3Fitem%3D1",
  );
  assert.equal(
    buildLoginUrl("https://exemplo.com/phishing", "http://localhost:3001"),
    "http://localhost:3001/api/v1/auth/google?returnTo=%2F",
  );
  assert.equal(
    buildLoginUrl(undefined, "http://localhost:3001"),
    "http://localhost:3001/api/v1/auth/google?returnTo=%2F",
  );
  assert.equal(buildLoginUrl("/produtos", null), null);
  assert.equal(buildLoginUrl("/produtos", "   "), null);
  assert.equal(buildLoginUrl("/produtos", "not a url"), null);
});

test("buildLoginPageHref preserva o returnTo interno e codifica a query", () => {
  assert.equal(buildLoginPageHref("/"), "/login?returnTo=%2F");
  assert.equal(buildLoginPageHref("/carrinho?item=1"), "/login?returnTo=%2Fcarrinho%3Fitem%3D1");
  assert.equal(buildLoginPageHref("https://exemplo.com"), "/login?returnTo=%2F");
  assert.equal(buildLoginPageHref(undefined), "/login?returnTo=%2F");
});

test("getAuthErrorMessage traduz códigos conhecidos e usa fallback para desconhecidos", () => {
  assert.equal(getAuthErrorMessage(null), null);
  assert.equal(getAuthErrorMessage(""), null);
  assert.equal(getAuthErrorMessage(undefined), null);

  for (const [code, message] of Object.entries(AUTH_ERROR_MESSAGES)) {
    assert.equal(getAuthErrorMessage(code), message);
  }

  assert.equal(getAuthErrorMessage("codigo_desconhecido"), AUTH_ERROR_MESSAGES.erro_inesperado);
});

test("digitsOnly e formatadores de telefone e CEP", () => {
  assert.equal(digitsOnly("(11) 91234-5678"), "11912345678");
  assert.equal(digitsOnly("01001-000"), "01001000");

  assert.equal(formatPhone(""), "");
  assert.equal(formatPhone("11"), "(11");
  assert.equal(formatPhone("119123"), "(11) 9123");
  assert.equal(formatPhone("11912345678"), "(11) 91234-5678");
  assert.equal(formatPhone("1134567890"), "(11) 3456-7890");
  assert.equal(formatPhone("(11) 91234-5678 999"), "(11) 91234-5678");

  assert.equal(formatPostalCode(""), "");
  assert.equal(formatPostalCode("01001"), "01001");
  assert.equal(formatPostalCode("01001000"), "01001-000");
  assert.equal(formatPostalCode("01001-000999"), "01001-000");
});

test("getFirstName retorna apenas o primeiro nome", () => {
  assert.equal(getFirstName("Maria Silva"), "Maria");
  assert.equal(getFirstName("  Maria   Silva  "), "Maria");
  assert.equal(getFirstName("Maria"), "Maria");
  assert.equal(getFirstName(""), "");
});

test("isAuthUser valida o formato completo do usuário", () => {
  const validUser = {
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
      complement: null,
      neighborhood: "Sé",
      city: "São Paulo",
      state: "SP",
    },
    providers: [{ provider: "GOOGLE", email: "maria@example.com" }],
  };

  assert.equal(isAuthUser(validUser), true);
  assert.equal(isAuthUser({ ...validUser, phone: null, address: null, providers: [] }), true);
  assert.equal(isAuthUser({ ...validUser, role: "ADMIN" }), true);
  assert.equal(isAuthUser({ ...validUser, role: "OWNER" }), false);
  assert.equal(isAuthUser({ ...validUser, phone: 123 }), false);
  assert.equal(isAuthUser({ ...validUser, address: { ...validUser.address, state: 1 } }), false);
  assert.equal(
    isAuthUser({ ...validUser, providers: [{ provider: "GITHUB", email: "x" }] }),
    false,
  );
  assert.equal(isAuthUser({ ...validUser, providers: "GOOGLE" }), false);
  assert.equal(isAuthUser(null), false);
  assert.equal(isAuthUser({ id: "x" }), false);
});

test("PROVIDER_LABELS cobre os provedores suportados", () => {
  assert.deepEqual(PROVIDER_LABELS, { GOOGLE: "Google", MICROSOFT: "Microsoft" });
});
