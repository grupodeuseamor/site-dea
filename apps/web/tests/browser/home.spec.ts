import { expect, test } from "@playwright/test";
import { formatCentsToBRL } from "../../src/lib/formatters";
import fixtures from "./fixtures.json";

const PRODUCTS = fixtures.products;
const hero = PRODUCTS[0];

test.describe("produto em destaque", () => {
  test("mostra o produto vindo de store-settings com preço e link para os detalhes", async ({
    page,
  }) => {
    await page.goto("/");
    const band = page.getByRole("region", { name: "Produto em destaque", exact: true });
    await expect(band.getByRole("heading", { level: 1, name: hero.name })).toBeVisible();
    await expect(band).toContainText(formatCentsToBRL(hero.priceCents));
    const cta = band.getByRole("link", { name: "Ver produto", exact: true });
    await expect(cta).toHaveAttribute("href", `/produtos/${hero.slug}`);
    await expect(band.getByRole("link", { name: /WhatsApp/ })).toHaveCount(0);
  });
});

test.describe("grade e filtros do catálogo", () => {
  test("lista todo o catálogo vindo da API logo abaixo do destaque", async ({ page }) => {
    await page.goto("/");
    const grid = page.getByRole("region", { name: "Produtos", exact: true });
    await expect(grid.getByRole("listitem")).toHaveCount(PRODUCTS.length);

    const heroBox = await page
      .getByRole("region", { name: "Produto em destaque", exact: true })
      .boundingBox();
    const gridBox = await grid.boundingBox();
    expect(heroBox && gridBox && gridBox.y >= heroBox.y + heroBox.height).toBe(true);

    for (const product of PRODUCTS) {
      await expect(grid.getByRole("link", { name: product.name, exact: true })).toHaveAttribute(
        "href",
        `/produtos/${product.slug}`,
      );
    }
    await expect(grid.getByText("Esgotado", { exact: true })).toHaveCount(1);
  });

  test("filtra por tag e por estoque através da API", async ({ page }) => {
    await page.goto("/");
    const grid = page.getByRole("region", { name: "Produtos", exact: true });

    await page.getByRole("button", { name: "Devoção", exact: true }).click();
    await expect(grid.getByRole("listitem")).toHaveCount(1);
    await expect(grid.getByRole("link", { name: "Terço de Madeira Azul" })).toBeVisible();

    await page.getByRole("button", { name: "Limpar filtros", exact: true }).click();
    await expect(grid.getByRole("listitem")).toHaveCount(PRODUCTS.length);

    await page.getByRole("button", { name: "Só em estoque", exact: true }).click();
    await expect(grid.getByRole("listitem")).toHaveCount(2);
    await expect(grid.getByRole("link", { name: "Caneca Deus é Amor" })).toHaveCount(0);
  });

  test("tem a âncora da grade, botão provisório Admin e não quebra o layout mobile em 320px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/");
    await expect(page.locator("#produtos")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Área administrativa (acesso provisório)" }),
    ).toHaveAttribute("href", "/admin");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await expect(page.locator('a[href*="#destaques"], a[href*="#catalogo"]')).toHaveCount(0);
  });
});

test.describe("detalhes do produto e carrinho alinhados ao backend", () => {
  test("oculta seletor para UNICO, limita quantidade ao stockQuantity e omite Tam. UNICO no carrinho", async ({
    page,
  }) => {
    await page.goto("/produtos/terco-madeira-azul");
    await expect(page.getByRole("radiogroup")).toHaveCount(0);

    const increase = page.getByRole("button", { name: "Aumentar quantidade" });
    await increase.click();
    await increase.click();
    await increase.click();
    // Estoque mockado do terço é 4; o botão '+' deve desabilitar ao atingir o teto.
    await expect(increase).toBeDisabled();

    await page.getByRole("button", { name: "Adicionar ao carrinho" }).click();
    await page.goto("/carrinho");

    await expect(page.getByText("Tam. UNICO")).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Continuar comprando", exact: true }),
    ).toHaveAttribute("href", "/#produtos");

    const whatsappHref = await page
      .getByRole("link", { name: /Confirmar pelo WhatsApp/ })
      .getAttribute("href");
    expect(whatsappHref).toBeTruthy();
    expect(decodeURIComponent(whatsappHref ?? "")).not.toContain("UNICO");
    expect(decodeURIComponent(whatsappHref ?? "")).toContain("Terço de Madeira Azul (4x)");
  });

  test("produto com grade respeita tamanho esgotado, estoque por tamanho e galeria", async ({
    page,
  }) => {
    await page.goto("/produtos/camiseta-sagrado-coracao");
    await expect(page.getByRole("radio", { name: /G \(esgotado\)/ })).toBeDisabled();

    await page.getByRole("button", { name: "Próxima imagem" }).click();
    await expect(page.getByRole("button", { name: "Ver foto 2 de 2" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.getByRole("button", { name: "Próxima imagem" }).click();
    await expect(page.getByRole("button", { name: "Ver foto 1 de 2" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.getByRole("button", { name: "Imagem anterior" }).click();
    await expect(page.getByRole("button", { name: "Ver foto 2 de 2" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.getByRole("button", { name: "Ver foto 1 de 2" }).click();
    await expect(page.getByRole("button", { name: "Ver foto 1 de 2" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.getByRole("radio", { name: "GG", exact: true }).click();
    await expect(page.getByText("3 disponíveis")).toBeVisible();

    const increase = page.getByRole("button", { name: "Aumentar quantidade" });
    await increase.click();
    await increase.click();
    await expect(increase).toBeDisabled();

    await page.getByRole("button", { name: "Adicionar ao carrinho" }).click();
    await page.goto("/carrinho");
    await expect(page.getByText(/Tam\. GG/)).toBeVisible();
  });

  test("produto esgotado desabilita botão de compra", async ({ page }) => {
    await page.goto("/produtos/caneca-deus-e-amor");
    await expect(page.getByRole("button", { name: "Esgotado" })).toBeDisabled();
  });

  test("slug inexistente responde 404", async ({ page }) => {
    const response = await page.goto("/produtos/slug-inexistente");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Produto não encontrado" })).toBeVisible();
  });

  test("carrinho vazio aponta para a grade", async ({ page }) => {
    await page.goto("/carrinho");
    await expect(page.getByRole("link", { name: "Ver produtos", exact: true })).toHaveAttribute(
      "href",
      "/#produtos",
    );
  });
});

test.describe("rodapé", () => {
  for (const path of ["/", "/carrinho"]) {
    test(`traz slogan, contato e valores em ${path}`, async ({ page }) => {
      await page.goto(path);
      const footer = page.getByRole("contentinfo");
      await expect(footer).toBeVisible();
      await expect(footer.getByText("Jovens evangelizando jovens", { exact: true })).toBeVisible();
      await expect(footer.getByText("toda quinta, 19h30!")).toBeVisible();
      await expect(
        footer.getByText("Evangelização · Amizade · Humildade · Serviço", { exact: true }),
      ).toBeVisible();
      await expect(footer.getByRole("link", { name: "@grupodeuseamor" })).toHaveAttribute(
        "href",
        "https://www.instagram.com/grupodeuseamor/",
      );
    });
  }
});
