import { expect, test } from "@playwright/test";
import { ADMIN_ACCESS_TOKEN, CUSTOMER_ACCESS_TOKEN, signIn } from "./helpers";

const ADMIN_PATHS = [
  "/admin",
  "/admin/destaque",
  "/admin/tags",
  "/admin/produtos/novo",
  "/admin/produtos/qualquer-id",
];

test.describe("controle de acesso admin", () => {
  test("visitante em /admin é redirecionado para a home", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("button", { name: /^Minha conta/ })).toHaveCount(0);
  });

  test("CUSTOMER não vê o link e é redirecionado de /admin", async ({ page, context }) => {
    await signIn(context, CUSTOMER_ACCESS_TOKEN);
    await page.goto("/");
    await page.getByRole("button", { name: /^Minha conta/ }).click();
    await expect(page.getByRole("menuitem", { name: "Meus dados" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Painel admin" })).toHaveCount(0);

    for (const path of ADMIN_PATHS) {
      await page.goto(path);
      await expect(page).toHaveURL("/");
    }
  });

  test("ADMIN vê o link e permanece em /admin", async ({ page, context }) => {
    await signIn(context, ADMIN_ACCESS_TOKEN);
    await page.goto("/");
    await page.getByRole("button", { name: /^Minha conta/ }).click();
    const adminLink = page.getByRole("menuitem", { name: "Painel admin" });
    await expect(adminLink).toHaveAttribute("href", "/admin/pedidos");

    await adminLink.click();
    await expect(page).toHaveURL("/admin/pedidos");
    await page.getByRole("link", { name: "Produtos", exact: true }).click();
    await expect(page).toHaveURL("/admin");
    await expect(page.getByRole("heading", { level: 1, name: "Produtos" })).toBeVisible();
    await expect(page.getByText("Nenhum produto encontrado.")).toBeVisible();
  });
});

test.describe("cadastro e edição de produto", () => {
  test("cria um produto e salva as alterações em seguida", async ({ page, context }) => {
    await signIn(context, ADMIN_ACCESS_TOKEN);
    await page.goto("/admin/produtos/novo");

    await page.getByLabel("Nome do produto").fill("Boné Deus é Amor");
    await expect(page.getByLabel("Endereço na URL")).toHaveValue("bone-deus-e-amor");
    await page.getByLabel("Preço (R$)").fill("45,00");
    await page.getByLabel("Descrição").fill("Boné azul bordado.");
    await page.getByRole("button", { name: "Camisetas", exact: true }).click();
    await page.getByRole("button", { name: "Cadastrar produto" }).click();

    await expect(page).toHaveURL(/\/admin\/produtos\/[0-9a-f-]+\?criado=1$/);
    await expect(page.getByText("Produto cadastrado com sucesso!")).toBeVisible();

    // O Next mantém a tela anterior oculta no DOM; `getByRole` considera só o que está visível.
    const price = page.getByRole("textbox", { name: "Preço (R$)" });
    await price.fill("49,90");
    await page.getByRole("button", { name: /Salvar/ }).click();

    await expect(page.getByText("Alterações salvas!")).toBeVisible();
    await page.reload();
    await expect(price).toHaveValue("49,90");
  });

  test("filtro de produtos aplica sozinho e limpa pelo ícone", async ({ page, context }) => {
    await signIn(context, ADMIN_ACCESS_TOKEN);
    await page.goto("/admin");
    const clear = page.getByRole("button", { name: "Limpar filtros" });
    await expect(page.getByRole("button", { name: "Filtrar" })).toHaveCount(0);
    await expect(clear).toHaveCount(0);

    await page.getByLabel("Buscar").fill("terço");
    await page.getByLabel("Buscar").press("Enter");
    await expect(page).toHaveURL(/search=/);
    await page.getByLabel("Status").click();
    await page.getByRole("option", { name: "Inativos" }).click();
    await expect(page).toHaveURL(/active=false/);
    await page.getByLabel("Incluir removidos").check();
    await expect(page).toHaveURL(/includeDeleted=true/);

    await clear.click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByLabel("Buscar")).toHaveValue("");
    await expect(page.getByLabel("Incluir removidos")).not.toBeChecked();
  });
});
