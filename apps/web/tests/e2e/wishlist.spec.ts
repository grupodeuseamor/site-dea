import { expect, test } from "@playwright/test";
import { ADMIN_ACCESS_TOKEN, signIn } from "./helpers";

test.describe("lista de interesse", () => {
  test("marca um tamanho esgotado, vê no perfil e remove", async ({ page, context }) => {
    await signIn(context);
    await page.goto("/produtos/camiseta-sagrado-coracao");
    await page.getByRole("radio", { name: /G \(esgotado\)/ }).click();
    await page.getByRole("button", { name: "Aumentar quantidade" }).click();
    await page.getByRole("button", { name: "Tenho interesse", exact: true }).click();
    await expect(page.getByText("Interesse marcado: 2 un.")).toBeVisible();

    await page.getByRole("link", { name: "Ver meus interesses" }).click();
    await expect(page.getByText("Tam. G · 2 un.")).toBeVisible();
    await expect(page.getByText("Aguardando reposição.")).toBeVisible();

    await page.getByRole("button", { name: /Remover .* dos interesses/ }).click();
    await expect(page.getByText(/ainda não marcou interesse/)).toBeVisible();
  });

  test("o menu da conta leva à aba de interesses", async ({ page, context }) => {
    await signIn(context);
    await page.goto("/perfil");
    await page.getByRole("button", { name: /Minha conta/ }).click();
    await page.getByRole("menuitem", { name: "Meus interesses" }).click();
    await expect(page).toHaveURL(/aba=interesses/);
    await expect(page.getByRole("tab", { name: "Interesses" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  test("admin vê a procura e os contatos ao abrir o tamanho", async ({ page, context }) => {
    await signIn(context, ADMIN_ACCESS_TOKEN);
    await page.goto("/admin/interesses");
    await expect(page.getByRole("heading", { name: "Interesses", level: 1 })).toBeVisible();
    await expect(page.getByText("3 unidades · 1 pessoa").first()).toBeVisible();
    await page.locator("summary").first().click();
    await expect(page.getByRole("link", { name: "maria@example.com" })).toBeVisible();
    await expect(page.getByText("(11) 91234-5678")).toBeVisible();
  });
});
