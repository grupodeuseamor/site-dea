import { expect, test } from "@playwright/test";

const API_ORIGIN = "http://127.0.0.1:3101";
const VALID_ACCESS_TOKEN = "valid-access-token";
const VALID_REFRESH_TOKEN = "valid-refresh-token";

test.describe("login e sessão", () => {
  test("deslogado vê Entrar no cabeçalho e a página /login inicia o Google preservando returnTo", async ({
    page,
  }) => {
    await page.goto("/");
    const headerEnter = page.getByRole("link", { name: "Entrar", exact: true });
    await expect(headerEnter).toBeVisible();
    await expect(headerEnter).toHaveAttribute("href", "/login?returnTo=%2F");

    await page.goto("/login?returnTo=%2Fcarrinho");
    await expect(page.getByRole("heading", { name: "Entrar", exact: true })).toBeVisible();
    const googleButton = page.getByRole("link", { name: "Entrar com Google", exact: true });
    await expect(googleButton).toBeVisible();
    await expect(googleButton.locator('img[src*="/icons/google.svg"]')).toBeVisible();
    await expect(googleButton).toHaveAttribute(
      "href",
      `${API_ORIGIN}/api/v1/auth/google?returnTo=%2Fcarrinho`,
    );
  });

  test("mostra erro vindo da API e ignora returnTo externo", async ({ page }) => {
    await page.goto(
      "/login?erro=email_nao_verificado&returnTo=https%3A%2F%2Fexemplo.com%2Fphishing",
    );

    const panel = page.getByRole("region", { name: "Entrar", exact: true });
    await expect(panel.getByRole("alert")).toContainText("e-mail verificado");
    const googleButton = page.getByRole("link", { name: "Entrar com Google", exact: true });
    await expect(googleButton).toHaveAttribute(
      "href",
      `${API_ORIGIN}/api/v1/auth/google?returnTo=%2F`,
    );
  });

  test("mostra código de erro desconhecido com a mensagem genérica", async ({ page }) => {
    await page.goto("/login?erro=codigo_desconhecido");

    const panel = page.getByRole("region", { name: "Entrar", exact: true });
    await expect(panel.getByRole("alert")).toContainText(
      "Não foi possível concluir o login. Tente novamente.",
    );
  });

  test("logado vê o primeiro nome no cabeçalho levando ao perfil e Encerrar sessão fica dentro do perfil", async ({
    page,
    context,
  }) => {
    await context.addCookies([
      {
        name: "dea_access",
        value: VALID_ACCESS_TOKEN,
        domain: "127.0.0.1",
        path: "/",
      },
    ]);
    await page.goto("/");

    await expect(page.getByText("Maria", { exact: true })).toBeVisible();
    await expect(page.getByText("Maria Silva", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Encerrar sessão", exact: true })).toHaveCount(0);
    const profileLink = page.getByRole("link", { name: "Meu perfil", exact: true });
    await expect(profileLink).toBeVisible();
    await profileLink.click();
    await expect(page).toHaveURL(/\/perfil$/);

    const logoutResponse = page.waitForResponse(
      (response) =>
        response.url() === `${API_ORIGIN}/api/v1/auth/logout` &&
        response.request().method() === "POST",
    );

    await page.getByRole("button", { name: "Encerrar sessão", exact: true }).click();
    expect((await logoutResponse).status()).toBe(204);

    await expect(page).toHaveURL(/\/$/);
    const headerEnter = page.getByRole("link", { name: "Entrar", exact: true });
    await expect(headerEnter).toBeVisible();
    await expect(page.getByText("Maria", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Maria Silva", { exact: true })).toHaveCount(0);

    await page.reload();
    await expect(headerEnter).toBeVisible();
    await expect(page.getByText("Maria", { exact: true })).toHaveCount(0);
  });

  test("logado em /login é redirecionado para a home", async ({ page, context }) => {
    await context.addCookies([
      {
        name: "dea_access",
        value: VALID_ACCESS_TOKEN,
        domain: "127.0.0.1",
        path: "/",
      },
    ]);
    await page.goto("/login?returnTo=%2Fcarrinho");

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText("Maria", { exact: true })).toBeVisible();
    await expect(page.getByText("Maria Silva", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Entrar com Google" })).toHaveCount(0);
  });

  test("renova a sessão automaticamente quando o access token expirou", async ({
    page,
    context,
  }) => {
    await context.addCookies([
      {
        name: "dea_refresh",
        value: VALID_REFRESH_TOKEN,
        domain: "127.0.0.1",
        path: "/api/v1/auth",
      },
    ]);
    const refreshResponse = page.waitForResponse(
      (response) =>
        response.url() === `${API_ORIGIN}/api/v1/auth/refresh` &&
        response.request().method() === "POST",
    );

    await page.goto("/");
    expect((await refreshResponse).status()).toBe(204);

    await expect(page.getByText("Maria", { exact: true })).toBeVisible();
    await expect(page.getByText("Maria Silva", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Meu perfil", exact: true })).toBeVisible();
  });
});
