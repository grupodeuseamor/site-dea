import { expect, test } from "@playwright/test";
import { ADMIN_ACCESS_TOKEN, signIn } from "./helpers";

test.describe("pedidos", () => {
  test("cliente logado confirma o pedido e recebe o link do WhatsApp com o número", async ({
    page,
    context,
  }) => {
    await signIn(context);
    await page.goto("/produtos/terco-madeira-azul");
    await page.getByRole("button", { name: "Adicionar ao carrinho" }).click();
    await page.goto("/carrinho");

    await page.getByRole("button", { name: "Confirmar pedido" }).click();

    await expect(page.getByRole("heading", { name: "Pedido #12 registrado!" })).toBeVisible();
    const href = await page
      .getByRole("link", { name: /Enviar pelo WhatsApp/ })
      .getAttribute("href");
    const message = decodeURIComponent(href ?? "");
    expect(message).toContain("pedido #12");
    expect(message).toContain("Terço de Madeira Azul (1x)");
    expect(message).not.toContain("UNICO");
  });

  test("cliente vê o pedido no perfil e cancela com justificativa", async ({ page, context }) => {
    await signIn(context);
    await page.goto("/perfil");
    await expect(page.getByRole("heading", { name: "Informações pessoais" })).toBeVisible();
    await page.getByRole("tab", { name: "Meus pedidos" }).click();
    await expect(page).toHaveURL(/aba=pedidos/);
    await expect(page.getByRole("heading", { name: "Informações pessoais" })).toBeHidden();
    const steps = page.getByRole("list", { name: "Andamento do pedido" }).getByRole("listitem");
    await expect(steps).toHaveCount(6);
    await expect(steps.first()).toHaveAttribute("aria-current", "step");
    await expect(steps.first().locator("time")).toHaveCount(1);

    await expect(page.getByRole("heading", { name: /Pedido #12/ })).toBeVisible();
    await expect(page.getByText("Aguardando validação").first()).toBeVisible();

    await page.getByRole("button", { name: "Cancelar pedido" }).click();
    await page.getByRole("button", { name: "Confirmar cancelamento" }).click();
    await expect(page.getByText(/Explique o motivo/)).toBeVisible();

    await page.getByLabel("Motivo do cancelamento").fill("Escolhi o tamanho errado");
    await page.getByRole("button", { name: "Confirmar cancelamento" }).click();

    await expect(page.getByText(/Pedido cancelado por você/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancelar pedido" })).toHaveCount(0);
  });

  test("admin avança o status e recebe o aviso pronto para o cliente", async ({
    page,
    context,
  }) => {
    await signIn(context, ADMIN_ACCESS_TOKEN);
    await page.goto("/admin/pedidos");
    page.on("dialog", (dialog) => dialog.accept());

    await page.getByRole("button", { name: "Avançar para: Aguardando pagamento" }).click();

    const href = await page
      .getByRole("link", { name: /Avisar cliente pelo WhatsApp/ })
      .getAttribute("href");
    expect(href).toContain("phone=5511912345678");
    expect(decodeURIComponent(href ?? "")).toContain("Seu pedido #12");
  });

  test("admin filtra os pedidos sem botão de envio e limpa pelo ícone", async ({
    page,
    context,
  }) => {
    await signIn(context, ADMIN_ACCESS_TOKEN);
    await page.goto("/admin/pedidos");
    const clear = page.getByRole("button", { name: "Limpar filtros" });
    await expect(page.getByRole("button", { name: "Filtrar" })).toHaveCount(0);
    await expect(clear).toHaveCount(0);

    await page.getByLabel("Número do pedido").fill("#99");
    await page.getByLabel("Número do pedido").press("Enter");
    await expect(page).toHaveURL(/number=99/);
    await expect(
      page.getByText("Nenhum pedido encontrado.").filter({ visible: true }),
    ).toBeVisible();

    await clear.click();
    await expect(page).toHaveURL(/\/admin\/pedidos$/);
    await expect(page.getByLabel("Número do pedido")).toHaveValue("");

    // O texto aplica ao sair do campo; a etapa, na escolha.
    await page.getByLabel("Cliente").fill("maria");
    await page.getByLabel("Cliente").blur();
    await expect(page).toHaveURL(/search=maria/);
    await page.getByLabel("Etapa").click();
    await page.getByRole("option", { name: "Aguardando validação" }).click();
    await expect(page).toHaveURL(/search=maria&status=AWAITING_VALIDATION/);
    await expect(page.getByRole("heading", { name: /Pedido #12/ })).toBeVisible();
  });

  test("carrinho do navegador vai para a conta no login, com aviso se ela já tinha itens", async ({
    page,
    context,
  }) => {
    const storedCart = () => page.evaluate(() => window.localStorage.getItem("@dea:cart"));
    const add = async () => {
      await page.goto("/produtos/terco-madeira-azul");
      await page.getByRole("button", { name: "Adicionar ao carrinho" }).click();
    };

    // A conta já tem um item salvo.
    await signIn(context);
    const cartCookie = (await context.cookies()).filter((cookie) => cookie.name === "mock_cart");
    // PUT com a sessão já carregada; mesclagem se o clique veio antes dela.
    const saved = page.waitForResponse((response) => /\/cart\/(items|merge)/.test(response.url()));
    await add();
    await saved;
    expect(await storedCart()).toBeNull();

    // Sem login, o carrinho volta a ser o do navegador, que começa vazio.
    await context.clearCookies();
    await add();
    await expect.poll(storedCart).toContain("productSizeId");

    await signIn(context);
    await context.addCookies(cartCookie);
    await page.goto("/");
    await expect(page.getByRole("status").getByText(/Juntamos os itens/)).toBeVisible();
    await expect.poll(storedCart).toBeNull();

    await page.getByRole("link", { name: "Revisar carrinho" }).click();
    // Item repetido fica com a maior quantidade: não vira 2.
    await expect(page.getByRole("heading", { name: /1 item anotado/ })).toBeVisible();
  });
});
