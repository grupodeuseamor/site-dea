import { type BrowserContext, expect, type Page, test } from "@playwright/test";

const API_ORIGIN = "http://127.0.0.1:3101";
const VALID_ACCESS_TOKEN = "valid-access-token";

async function loginWithCookie(context: BrowserContext) {
  await context.addCookies([
    {
      name: "dea_access",
      value: VALID_ACCESS_TOKEN,
      domain: "127.0.0.1",
      path: "/",
    },
  ]);
}

async function openProfile(page: Page, context: BrowserContext) {
  await loginWithCookie(context);
  await page.goto("/perfil");
  await expect(page.getByRole("heading", { name: "Meu perfil", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Informações pessoais" })).toBeVisible();
}

async function enterEditMode(page: Page) {
  await page.getByRole("main").getByRole("button", { name: "Editar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Salvar alterações", exact: true })).toBeVisible();
}

function profileInfo(page: Page) {
  return page.getByRole("region", { name: "Informações pessoais" });
}

test.describe("tela de perfil", () => {
  test("deslogado vê convite para entrar preservando o retorno ao perfil", async ({ page }) => {
    await page.goto("/perfil");

    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name: "Meu perfil", exact: true })).toBeVisible();
    const enter = main.getByRole("link", { name: "Entrar", exact: true });
    await expect(enter).toHaveAttribute("href", "/login?returnTo=%2Fperfil");
  });

  test("logado vê avatar ao lado do título, informações em modo leitura, provedores vinculados e botão Encerrar sessão", async ({
    page,
    context,
  }) => {
    let cepRequests = 0;
    page.on("request", (request) => {
      if (request.url().includes("/api/cep/")) {
        cepRequests += 1;
      }
    });

    await openProfile(page, context);

    const main = page.getByRole("main");
    const titleRow = main.getByRole("heading", { name: "Meu perfil", exact: true }).locator("..");
    await expect(titleRow.getByText("M", { exact: true })).toBeVisible();
    await expect(main.getByRole("heading", { name: "Sessão", exact: true })).toHaveCount(0);
    await expect(main.getByRole("textbox")).toHaveCount(0);
    await expect(main.getByRole("combobox")).toHaveCount(0);
    await expect(main.getByRole("button", { name: "Editar", exact: true })).toBeVisible();

    const info = profileInfo(page);
    await expect(info.getByText("Maria Silva", { exact: true })).toBeVisible();
    await expect(info.getByText("(11) 91234-5678", { exact: true })).toBeVisible();
    await expect(info.getByRole("heading", { name: "Endereço", exact: true })).toBeVisible();
    await expect(
      info.getByText("Praça da Sé, 100, Sala 1, Sé, São Paulo - SP, CEP 01001-000", {
        exact: true,
      }),
    ).toBeVisible();

    const providers = page.getByRole("region", { name: "Provedores vinculados" });
    await expect(providers.getByText("Google", { exact: true })).toBeVisible();
    await expect(providers.getByText("maria@example.com", { exact: true })).toBeVisible();
    await expect(providers.locator('img[src*="/icons/google.svg"]')).toBeVisible();

    await expect(page.getByRole("button", { name: "Encerrar sessão", exact: true })).toBeVisible();
    expect(cepRequests).toBe(0);
  });

  test("edição só é liberada após clicar em Editar e Cancelar descarta mudanças", async ({
    page,
    context,
  }) => {
    await openProfile(page, context);

    await enterEditMode(page);
    await expect(page.getByLabel("Nome")).toHaveValue("Maria Silva");
    await expect(page.getByLabel("Telefone (opcional)")).toHaveValue("(11) 91234-5678");
    await expect(page.getByLabel("CEP")).toHaveValue("01001-000");
    await expect(page.getByLabel("Logradouro")).toHaveValue("Praça da Sé");
    await expect(page.getByLabel("Número")).toHaveValue("100");
    await expect(page.getByLabel("Complemento (opcional)")).toHaveValue("Sala 1");
    await expect(page.getByLabel("Bairro")).toHaveValue("Sé");
    await expect(page.getByLabel("Cidade")).toHaveValue("São Paulo");
    await expect(page.getByLabel("UF")).toHaveValue("SP");

    await expect(page.getByRole("region", { name: "Provedores vinculados" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Encerrar sessão", exact: true })).toHaveCount(0);
    await expect(page.getByText("Para remover o endereço, apague o CEP")).toHaveCount(0);

    await page.getByLabel("Nome").fill("Nome Descartado");
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();

    await expect(page.getByRole("button", { name: "Editar", exact: true })).toBeVisible();
    await expect(page.getByRole("main").getByRole("textbox")).toHaveCount(0);
    await expect(profileInfo(page).getByText("Maria Silva", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Provedores vinculados" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Encerrar sessão", exact: true })).toBeVisible();
    await expect(page.getByText("Alterações salvas.")).toHaveCount(0);

    await enterEditMode(page);
    await expect(page.getByLabel("Nome")).toHaveValue("Maria Silva");
  });

  test("edita nome, telefone e endereço em um único envio", async ({ page, context }) => {
    await page.route("**/api/cep/**", async (route) => {
      await route.fulfill({
        status: 404,
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify({ detail: "CEP não encontrado." }),
      });
    });

    await openProfile(page, context);
    await enterEditMode(page);

    await page.getByLabel("Nome").fill("Maria Souza");
    await page.getByLabel("Telefone (opcional)").fill("11987654321");
    await expect(page.getByLabel("Telefone (opcional)")).toHaveValue("(11) 98765-4321");
    await page.getByLabel("CEP").fill("20040002");
    await expect(page.getByLabel("CEP")).toHaveValue("20040-002");
    await page.getByLabel("Logradouro").fill("Avenida Rio Branco");
    await page.getByLabel("Número").fill("156");
    await page.getByLabel("Complemento (opcional)").fill("");
    await page.getByLabel("Bairro").fill("Centro");
    await page.getByLabel("Cidade").fill("Rio de Janeiro");
    await page.getByLabel("UF").selectOption("RJ");

    const patchRequest = page.waitForRequest(
      (request) => request.url() === `${API_ORIGIN}/api/v1/auth/me` && request.method() === "PATCH",
    );
    const patchResponse = page.waitForResponse(
      (response) =>
        response.url() === `${API_ORIGIN}/api/v1/auth/me` &&
        response.request().method() === "PATCH",
    );

    await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();

    expect((await patchRequest).postDataJSON()).toEqual({
      name: "Maria Souza",
      phone: "11987654321",
      address: {
        postalCode: "20040002",
        street: "Avenida Rio Branco",
        number: "156",
        complement: null,
        neighborhood: "Centro",
        city: "Rio de Janeiro",
        state: "RJ",
      },
    });
    expect((await patchResponse).status()).toBe(200);

    await expect(page.getByText("Alterações salvas.")).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("textbox")).toHaveCount(0);
    const info = profileInfo(page);
    await expect(info.getByText("Maria Souza", { exact: true })).toBeVisible();
    await expect(info.getByText("(11) 98765-4321", { exact: true })).toBeVisible();
    await expect(
      info.getByText("Avenida Rio Branco, 156, Centro, Rio de Janeiro - RJ, CEP 20040-002", {
        exact: true,
      }),
    ).toBeVisible();
  });

  test("permite limpar telefone e endereço", async ({ page, context }) => {
    await openProfile(page, context);
    await enterEditMode(page);

    await page.getByLabel("Telefone (opcional)").fill("");
    await page.getByLabel("CEP").fill("");
    await expect(page.getByLabel("CEP")).toHaveValue("");
    // Apagar o CEP não limpa nem bloqueia os demais campos de endereço.
    await expect(page.getByLabel("Logradouro")).toHaveValue("Praça da Sé");
    await expect(page.getByLabel("Número")).toHaveValue("100");
    await expect(page.getByLabel("Complemento (opcional)")).toHaveValue("Sala 1");
    await expect(page.getByLabel("Bairro")).toHaveValue("Sé");
    await expect(page.getByLabel("UF")).toHaveValue("SP");
    await expect(page.getByLabel("Cidade")).toHaveValue("São Paulo");

    await page.getByLabel("Logradouro").fill("");
    await page.getByLabel("Número").fill("");
    await page.getByLabel("Complemento (opcional)").fill("");
    await page.getByLabel("Bairro").fill("");
    await page.getByLabel("UF").selectOption("");
    await page.getByLabel("Cidade").fill("");

    const patchRequest = page.waitForRequest(
      (request) => request.url() === `${API_ORIGIN}/api/v1/auth/me` && request.method() === "PATCH",
    );
    await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();

    expect((await patchRequest).postDataJSON()).toEqual({
      name: "Maria Silva",
      phone: null,
      address: null,
    });
    await expect(page.getByText("Alterações salvas.")).toHaveCount(0);
    const info = profileInfo(page);
    await expect(info.getByText("Não informado", { exact: true })).toHaveCount(2);
  });

  test("mantém campos de endereço editáveis sem CEP e só os desabilita durante a busca", async ({
    page,
    context,
  }) => {
    let releaseCep: (() => void) | undefined;
    const cepGate = new Promise<void>((resolve) => {
      releaseCep = resolve;
    });
    let cepRequests = 0;

    await page.route("**/api/cep/20040002", async (route) => {
      cepRequests += 1;
      await cepGate;
      await route.fulfill({
        status: 200,
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify({
          postalCode: "20040002",
          street: "Avenida Rio Branco",
          complement: "Bloco B",
          neighborhood: "Centro",
          city: "Rio de Janeiro",
          state: "RJ",
        }),
      });
    });

    await openProfile(page, context);
    await enterEditMode(page);

    const addressLabels = [
      "Logradouro",
      "Número",
      "Complemento (opcional)",
      "Bairro",
      "UF",
      "Cidade",
    ];

    // Com o CEP salvo (8 dígitos), os campos começam habilitados.
    for (const label of addressLabels) {
      await expect(page.getByLabel(label)).toBeEnabled();
    }

    // Sem CEP, os campos continuam habilitados e preservam os valores atuais.
    await page.getByLabel("CEP").fill("");
    for (const label of addressLabels) {
      await expect(page.getByLabel(label)).toBeEnabled();
    }
    await expect(page.getByLabel("CEP")).toBeEnabled();
    await expect(page.getByLabel("Logradouro")).toHaveValue("Praça da Sé");
    await expect(page.getByLabel("Número")).toHaveValue("100");

    // CEP incompleto não busca e não bloqueia a edição manual.
    await page.getByLabel("CEP").fill("2004");
    await expect(page.getByLabel("CEP")).toHaveValue("2004");
    await expect(page.getByLabel("Logradouro")).toBeEnabled();
    await page.getByLabel("Logradouro").fill("Rua Digitada Manualmente");
    await expect(page.getByLabel("Logradouro")).toHaveValue("Rua Digitada Manualmente");
    await expect(page.getByText("Buscando endereço")).toHaveCount(0);
    expect(cepRequests).toBe(0);

    // CEP completo inicia a busca: spinner e campos desabilitados.
    await page.getByLabel("CEP").fill("20040002");
    await expect(page.getByLabel("CEP")).toHaveValue("20040-002");
    const loading = page.getByRole("status").filter({ hasText: "Buscando endereço" });
    await expect(loading).toBeVisible();
    await expect(loading).toHaveClass(/text-dea-blue/);
    await expect(loading.locator("svg.animate-spin")).toBeVisible();
    await expect(page.getByLabel("CEP")).toBeDisabled();
    for (const label of addressLabels) {
      await expect(page.getByLabel(label)).toBeDisabled();
    }
    await expect.poll(() => cepRequests).toBe(1);

    releaseCep?.();

    // Endereço encontrado em verde e campos liberados para edição.
    const found = page.getByRole("status").filter({ hasText: "Endereço encontrado" });
    await expect(found).toBeVisible();
    await expect(found).toHaveClass(/text-dea-good/);
    await expect(page.getByLabel("CEP")).toBeEnabled();
    for (const label of addressLabels) {
      await expect(page.getByLabel(label)).toBeEnabled();
    }
    await expect(page.getByLabel("Logradouro")).toHaveValue("Avenida Rio Branco");
    await expect(page.getByLabel("Complemento (opcional)")).toHaveValue("Bloco B");
    await expect(page.getByLabel("Bairro")).toHaveValue("Centro");
    await expect(page.getByLabel("Cidade")).toHaveValue("Rio de Janeiro");
    await expect(page.getByLabel("UF")).toHaveValue("RJ");
    await expect(page.getByLabel("Número")).toHaveValue("100");
  });

  test("consulta o ViaCEP ao digitar o CEP, sobrescreve campos preenchidos e preserva o número", async ({
    page,
    context,
  }) => {
    let requestedUrl: string | null = null;
    await page.route("**/api/cep/**", async (route) => {
      requestedUrl = route.request().url();
      await route.fulfill({
        status: 200,
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify({
          postalCode: "20040002",
          street: "Avenida Rio Branco",
          complement: "Bloco B",
          neighborhood: "Centro",
          city: "Rio de Janeiro",
          state: "RJ",
        }),
      });
    });

    await openProfile(page, context);
    await enterEditMode(page);

    await page.getByLabel("CEP").fill("20040002");
    await expect(page.getByLabel("CEP")).toHaveValue("20040-002");

    await expect(page.getByRole("status").filter({ hasText: "Endereço encontrado" })).toBeVisible();
    expect(requestedUrl).toContain("/api/cep/20040002");

    await expect(page.getByLabel("Logradouro")).toHaveValue("Avenida Rio Branco");
    await expect(page.getByLabel("Complemento (opcional)")).toHaveValue("Bloco B");
    await expect(page.getByLabel("Bairro")).toHaveValue("Centro");
    await expect(page.getByLabel("Cidade")).toHaveValue("Rio de Janeiro");
    await expect(page.getByLabel("UF")).toHaveValue("RJ");
    await expect(page.getByLabel("Número")).toHaveValue("100");

    await page.getByLabel("Logradouro").fill("Avenida Rio Branco, ajustado");
    await page.getByLabel("Número").fill("156");
    await expect(page.getByLabel("Logradouro")).toHaveValue("Avenida Rio Branco, ajustado");
    await expect(page.getByLabel("Número")).toHaveValue("156");
  });

  test("CEP não encontrado ou ViaCEP indisponível mostra erro em vermelho e mantém os campos editáveis", async ({
    page,
    context,
  }) => {
    await page.route("**/api/cep/99999999", async (route) => {
      await route.fulfill({
        status: 404,
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify({ detail: "CEP não encontrado." }),
      });
    });
    await page.route("**/api/cep/88888888", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify({ detail: "Não foi possível consultar o CEP agora." }),
      });
    });

    await openProfile(page, context);
    await enterEditMode(page);

    await page.getByLabel("CEP").fill("99999999");
    const notFound = page
      .getByRole("status")
      .filter({ hasText: "Não foi possível encontrar o endereço" });
    await expect(notFound).toBeVisible();
    await expect(notFound).toHaveClass(/text-dea-heart/);
    await expect(page.getByLabel("Logradouro")).toBeEnabled();
    await expect(page.getByLabel("Logradouro")).toHaveValue("Praça da Sé");
    await page.getByLabel("Logradouro").fill("Rua Manual");
    await expect(page.getByLabel("Logradouro")).toHaveValue("Rua Manual");

    const unavailableResponse = page.waitForResponse((response) =>
      response.url().includes("/api/cep/88888888"),
    );
    await page.getByLabel("CEP").fill("88888888");
    expect((await unavailableResponse).status()).toBe(503);
    await expect(notFound).toBeVisible();
    await expect(page.getByLabel("Bairro")).toBeEnabled();
    await page.getByLabel("Bairro").fill("Bairro Manual");
    await expect(page.getByLabel("Bairro")).toHaveValue("Bairro Manual");
  });

  test("valida os campos no cliente antes de enviar", async ({ page, context }) => {
    await openProfile(page, context);
    await enterEditMode(page);

    let patchCount = 0;
    page.on("request", (request) => {
      if (request.url() === `${API_ORIGIN}/api/v1/auth/me` && request.method() === "PATCH") {
        patchCount += 1;
      }
    });

    await page.getByLabel("Nome").fill("M");
    await page.getByLabel("Telefone (opcional)").fill("123");
    await page.getByLabel("CEP").fill("123");
    await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();

    const alert = page.getByRole("main").getByRole("alert");
    await expect(alert).toContainText("Revise os campos abaixo antes de salvar.");
    await expect(alert).toContainText("Informe seu nome");
    await expect(alert).toContainText("telefone com DDD");
    await expect(alert).toContainText("CEP com 8 dígitos");
    expect(patchCount).toBe(0);
  });

  test("mostra erro retornado pela API ao salvar", async ({ page, context }) => {
    await openProfile(page, context);
    await enterEditMode(page);

    await page.route(`${API_ORIGIN}/api/v1/auth/me`, async (route) => {
      if (route.request().method() !== "PATCH") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 400,
        contentType: "application/problem+json; charset=utf-8",
        body: JSON.stringify({
          type: "about:blank",
          title: "Bad Request",
          status: 400,
          detail: "Dados de entrada inválidos.",
          errors: ["O CEP deve conter 8 dígitos."],
        }),
      });
    });

    await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();

    const alert = page.getByRole("main").getByRole("alert");
    await expect(alert).toContainText("Dados de entrada inválidos.");
    await expect(alert).toContainText("O CEP deve conter 8 dígitos.");
  });
});
