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
    await expect(page.getByText(/produtos encontrados?/)).toHaveCount(0);
  });

  test("sidebar no desktop filtra por múltiplas categorias, tamanho e estoque com estado na URL", async ({
    page,
  }) => {
    await page.goto("/");
    const grid = page.getByRole("region", { name: "Produtos", exact: true });
    const sidebar = page.getByRole("complementary", { name: "Filtros do catálogo" });
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByLabel("Buscar", { exact: true })).toHaveCount(0);
    const categoriesLegendBox = await sidebar
      .getByText("Categorias", { exact: true })
      .boundingBox();

    await sidebar.getByRole("checkbox", { name: "Acessórios", exact: true }).check();
    await expect(grid.getByRole("listitem")).toHaveCount(1);
    await expect(grid.getByRole("link", { name: "Caneca Deus é Amor", exact: true })).toBeVisible();
    await expect.poll(() => new URL(page.url()).searchParams.get("tags")).toBe("acessorios");
    await expect(page.getByRole("region", { name: "Filtros ativos" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Remover filtro/ })).toHaveCount(0);

    const sidebarHeading = sidebar.getByRole("heading", { name: "Filtros", exact: true });
    const desktopClearButton = sidebar.getByRole("button", {
      name: "Limpar filtros",
      exact: true,
    });
    await expect(desktopClearButton).toBeVisible();
    const categoriesLegendBoxAfter = await sidebar
      .getByText("Categorias", { exact: true })
      .boundingBox();
    expect(
      categoriesLegendBox &&
        categoriesLegendBoxAfter &&
        Math.abs(categoriesLegendBox.y - categoriesLegendBoxAfter.y) <= 1,
    ).toBe(true);
    const headingBox = await sidebarHeading.boundingBox();
    const clearBox = await desktopClearButton.boundingBox();
    const sidebarBox = await sidebar.boundingBox();
    expect(
      headingBox &&
        clearBox &&
        sidebarBox &&
        clearBox.x >= headingBox.x + headingBox.width &&
        clearBox.y < headingBox.y + headingBox.height &&
        clearBox.y + clearBox.height > headingBox.y &&
        clearBox.x + clearBox.width <= sidebarBox.x + sidebarBox.width &&
        clearBox.x + clearBox.width > sidebarBox.x + sidebarBox.width / 2,
    ).toBe(true);

    await sidebar.getByRole("checkbox", { name: "Devoção", exact: true }).check();
    await expect(grid.getByRole("listitem")).toHaveCount(2);
    await expect
      .poll(() => new URL(page.url()).searchParams.get("tags"))
      .toBe("acessorios,devocao");

    await sidebar.getByRole("checkbox", { name: "Único", exact: true }).check();
    await expect(grid.getByRole("listitem")).toHaveCount(2);

    await sidebar.getByRole("checkbox", { name: "Somente em estoque", exact: true }).check();
    await expect(grid.getByRole("listitem")).toHaveCount(1);
    await expect(
      grid.getByRole("link", { name: "Terço de Madeira Azul", exact: true }),
    ).toBeVisible();
    await expect.poll(() => new URL(page.url()).searchParams.get("inStock")).toBe("true");

    await sidebar.getByRole("checkbox", { name: "Acessórios", exact: true }).uncheck();
    await expect.poll(() => new URL(page.url()).searchParams.get("tags")).toBe("devocao");
    expect(new URL(page.url()).searchParams.get("inStock")).toBe("true");
    await expect(grid.getByRole("listitem")).toHaveCount(1);

    await sidebar.getByRole("button", { name: "Limpar filtros", exact: true }).click();
    await expect(grid.getByRole("listitem")).toHaveCount(PRODUCTS.length);
    await expect.poll(() => new URL(page.url()).search).toBe("");
    await expect(sidebar.getByRole("button", { name: "Limpar filtros", exact: true })).toHaveCount(
      0,
    );
  });

  test("filtra por faixa de preço e busca textual com Enter ou ao sair do campo", async ({
    page,
  }) => {
    await page.goto("/");
    const grid = page.getByRole("region", { name: "Produtos", exact: true });
    const sidebar = page.getByRole("complementary", { name: "Filtros do catálogo" });
    const search = page.getByRole("search", { name: "Buscar no catálogo" });
    const searchInput = search.getByLabel("Buscar", { exact: true });
    const sortSelect = page.getByLabel("Ordenar por", { exact: true });

    await expect(search.getByText("Buscar", { exact: true })).toHaveCount(0);
    await expect(searchInput).toBeVisible();
    const searchInputBox = await searchInput.boundingBox();
    const sortBox = await sortSelect.boundingBox();
    expect(
      searchInputBox &&
        sortBox &&
        sortBox.x >= searchInputBox.x + searchInputBox.width &&
        Math.abs(searchInputBox.y - sortBox.y) <= 2,
    ).toBe(true);
    const searchBox = await search.boundingBox();
    const productListBox = await grid.locator("ul").boundingBox();
    expect(searchBox && productListBox && searchBox.y + searchBox.height <= productListBox.y).toBe(
      true,
    );
    await expect(
      page.getByText("Digite ao menos 3 caracteres; a busca é aplicada automaticamente."),
    ).toHaveCount(0);

    await sidebar.getByLabel("De", { exact: true }).fill("30");
    await sidebar.getByLabel("Até", { exact: true }).fill("40");
    await sidebar.getByLabel("Até", { exact: true }).press("Enter");
    await expect.poll(() => new URL(page.url()).searchParams.get("minPriceCents")).toBe("3000");
    expect(new URL(page.url()).searchParams.get("maxPriceCents")).toBe("4000");
    await expect(grid.getByRole("listitem")).toHaveCount(1);
    await expect(grid.getByRole("link", { name: "Caneca Deus é Amor", exact: true })).toBeVisible();
    await expect(sidebar.getByLabel("De", { exact: true })).toHaveValue("30");
    await expect(sidebar.getByRole("button", { name: "Aplicar preço", exact: true })).toHaveCount(
      0,
    );
    await expect(
      sidebar.getByRole("button", { name: "Limpar filtros", exact: true }),
    ).toBeVisible();

    await sidebar.getByLabel("De", { exact: true }).fill("50");
    await sidebar.getByLabel("Até", { exact: true }).fill("40");
    await sidebar.getByLabel("Até", { exact: true }).press("Enter");
    await expect(sidebar.getByRole("alert")).toHaveText(
      "O preço mínimo não pode ser maior que o máximo.",
    );
    expect(new URL(page.url()).searchParams.get("minPriceCents")).toBe("3000");

    await sidebar.getByRole("button", { name: "Limpar filtros", exact: true }).click();
    await expect(grid.getByRole("listitem")).toHaveCount(PRODUCTS.length);
    await expect(sidebar.getByRole("alert")).toHaveCount(0);

    await sidebar.getByLabel("De", { exact: true }).fill("30");
    await sidebar.getByLabel("Até", { exact: true }).fill("40");
    await sidebar.getByLabel("Até", { exact: true }).blur();
    await expect.poll(() => new URL(page.url()).searchParams.get("minPriceCents")).toBe("3000");
    expect(new URL(page.url()).searchParams.get("maxPriceCents")).toBe("4000");
    await expect(grid.getByRole("listitem")).toHaveCount(1);

    await sidebar.getByRole("button", { name: "Limpar filtros", exact: true }).click();
    await expect(grid.getByRole("listitem")).toHaveCount(PRODUCTS.length);

    await expect(sidebar.getByRole("button", { name: "Filtrar", exact: true })).toHaveCount(0);

    await searchInput.fill("terço");
    await searchInput.press("Enter");
    await expect.poll(() => new URL(page.url()).searchParams.get("search")).toBe("terço");
    await expect(grid.getByRole("listitem")).toHaveCount(1);
    await expect(
      grid.getByRole("link", { name: "Terço de Madeira Azul", exact: true }),
    ).toBeVisible();

    // Busca não é aplicada apenas ao digitar; menos de 3 caracteres limpa o filtro ao sair.
    await searchInput.fill("te");
    await page.waitForTimeout(1_100);
    expect(new URL(page.url()).searchParams.get("search")).toBe("terço");
    await searchInput.blur();
    await expect.poll(() => new URL(page.url()).searchParams.get("search")).toBeNull();
    await expect(grid.getByRole("listitem")).toHaveCount(PRODUCTS.length);

    // Espaços contam como caracteres: "Ca " tem 3 caracteres e busca por "Ca".
    await searchInput.fill("Ca ");
    await searchInput.blur();
    await expect.poll(() => new URL(page.url()).searchParams.get("search")).toBe("Ca");
    await expect(grid.getByRole("listitem")).toHaveCount(2);
    await expect(page.getByRole("region", { name: "Filtros ativos" })).toHaveCount(0);
  });

  test("no mobile os filtros ficam ocultos e abrem em drawer acessível sem overflow em 320px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/");
    const grid = page.getByRole("region", { name: "Produtos", exact: true });
    await expect(page.getByRole("complementary", { name: "Filtros do catálogo" })).toBeHidden();

    const searchInput = page
      .getByRole("search", { name: "Buscar no catálogo" })
      .getByLabel("Buscar", { exact: true });
    const filtersButton = page.getByRole("button", { name: /^Filtros/ });
    const sortSelect = page.getByLabel("Ordenar por", { exact: true });
    const searchInputBox = await searchInput.boundingBox();
    const filtersBox = await filtersButton.boundingBox();
    const sortBox = await sortSelect.boundingBox();
    expect(
      searchInputBox &&
        filtersBox &&
        sortBox &&
        filtersBox.y + filtersBox.height <= searchInputBox.y &&
        sortBox.y + sortBox.height <= searchInputBox.y,
    ).toBe(true);
    expect(
      searchInputBox &&
        filtersBox &&
        sortBox &&
        Math.abs(filtersBox.x - searchInputBox.x) <= 2 &&
        Math.abs(sortBox.x + sortBox.width - (searchInputBox.x + searchInputBox.width)) <= 2,
    ).toBe(true);

    await filtersButton.click();
    const dialog = page.getByRole("dialog", { name: "Filtros" });
    await expect(dialog).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );

    await dialog.getByRole("checkbox", { name: "Devoção", exact: true }).check();
    await expect(dialog.getByRole("checkbox", { name: "Devoção", exact: true })).toBeChecked();
    await expect.poll(() => new URL(page.url()).searchParams.get("tags")).toBe("devocao");
    // O restante da página fica `aria-hidden` enquanto o diálogo modal está aberto.
    await expect(page.locator("#produtos li")).toHaveCount(1);

    await dialog.getByRole("button", { name: "Ver resultados", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(grid.getByRole("listitem")).toHaveCount(1);
    await expect(
      grid.getByRole("link", { name: "Terço de Madeira Azul", exact: true }),
    ).toBeVisible();
    await expect.poll(() => new URL(page.url()).searchParams.get("tags")).toBe("devocao");
    await expect(page.getByRole("button", { name: /^Filtros/ })).toContainText("1");

    const mobileClearButton = page.getByRole("button", { name: "Limpar filtros", exact: true });
    await expect(mobileClearButton).toBeVisible();
    const filtersButtonWithCountBox = await page
      .getByRole("button", { name: /^Filtros/ })
      .boundingBox();
    const mobileClearBox = await mobileClearButton.boundingBox();
    expect(
      filtersButtonWithCountBox &&
        mobileClearBox &&
        mobileClearBox.x >= filtersButtonWithCountBox.x + filtersButtonWithCountBox.width &&
        mobileClearBox.x - (filtersButtonWithCountBox.x + filtersButtonWithCountBox.width) <= 12 &&
        Math.abs(mobileClearBox.y - filtersButtonWithCountBox.y) <= 2,
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await mobileClearButton.click();
    await expect.poll(() => new URL(page.url()).searchParams.get("tags")).toBeNull();
    await expect(grid.getByRole("listitem")).toHaveCount(PRODUCTS.length);
    await expect(mobileClearButton).toHaveCount(0);

    await page.getByRole("button", { name: /^Filtros/ }).click();
    await expect(page.getByRole("dialog", { name: "Filtros" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Filtros" })).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });

  test("tem a âncora da grade, sem link Admin para visitante e não quebra o layout mobile em 320px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/");
    await expect(page.locator("#produtos")).toBeVisible();
    await expect(page.getByRole("link", { name: "Entrar", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Área administrativa" })).toHaveCount(0);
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

  test("tag do produto leva ao filtro de categorias da vitrine", async ({ page }) => {
    await page.goto("/produtos/camiseta-sagrado-coracao");
    const tagLink = page.getByRole("link", { name: "Camisetas", exact: true });
    await expect(tagLink).toHaveAttribute("href", "/?tags=camisetas#produtos");

    await tagLink.click();
    const sidebar = page.getByRole("complementary", { name: "Filtros do catálogo" });
    await expect(sidebar.getByRole("checkbox", { name: "Camisetas", exact: true })).toBeChecked();
    const grid = page.getByRole("region", { name: "Produtos", exact: true });
    await expect(grid.getByRole("listitem")).toHaveCount(1);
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
