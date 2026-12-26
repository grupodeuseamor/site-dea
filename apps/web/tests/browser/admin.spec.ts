import { type BrowserContext, expect, test } from "@playwright/test";

const CUSTOMER_ACCESS_TOKEN = "valid-access-token";
const ADMIN_ACCESS_TOKEN = "admin-access-token";
const ADMIN_PATHS = [
  "/admin",
  "/admin/destaque",
  "/admin/tags",
  "/admin/produtos/novo",
  "/admin/produtos/qualquer-id",
];

async function signIn(context: BrowserContext, token: string) {
  await context.addCookies([
    {
      name: "dea_access",
      value: token,
      domain: "127.0.0.1",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

test.describe("controle de acesso admin", () => {
  test("visitante em /admin é redirecionado para a home", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("link", { name: "Área administrativa" })).toHaveCount(0);
  });

  test("CUSTOMER não vê o link e é redirecionado de /admin", async ({ page, context }) => {
    await signIn(context, CUSTOMER_ACCESS_TOKEN);
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Meu perfil" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Área administrativa" })).toHaveCount(0);

    for (const path of ADMIN_PATHS) {
      await page.goto(path);
      await expect(page).toHaveURL("/");
    }
  });

  test("ADMIN vê o link e permanece em /admin", async ({ page, context }) => {
    await signIn(context, ADMIN_ACCESS_TOKEN);
    await page.goto("/");
    const adminLink = page.getByRole("link", { name: "Área administrativa" });
    await expect(adminLink).toHaveAttribute("href", "/admin");

    await adminLink.click();
    await expect(page).toHaveURL("/admin");
    await expect(page.getByRole("heading", { level: 1, name: "Produtos" })).toBeVisible();
    await expect(page.getByText("Nenhum produto encontrado.")).toBeVisible();
  });
});
