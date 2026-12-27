# Arquitetura · Site Déa

Vitrine com carrinho do **Grupo de Jovens Deus é Amor**. Pagamento e entrega são combinados presencialmente, no encontro de quinta-feira.

## 1. Visão geral

```text
Navegador ──► apps/web (Next.js 16) ──► apps/api (NestJS 12) ──► PostgreSQL
    │                                          │
    ├─ carrinho no localStorage                └──► bucket S3 (imagens)
    └─ aviso do pedido pelo WhatsApp
```

- **Catálogo, tags e destaque da home:** vêm da API (`/api/v1/products`, `/tags`, `/store-settings`). O web lê no servidor, com `'use cache'` e invalidação por tag (`apps/web/src/lib/api/catalog.ts`).
- **Login:** Google OAuth feito pela API, com sessão em cookies HttpOnly (access e refresh token).
- **Área administrativa (`/admin`):** restrita a usuários `ADMIN`. Escreve por Server Actions (`apps/web/src/app/admin/actions.ts`), que chamam a API com o cookie da sessão.
- **Carrinho:** sem login, no `localStorage` (chave `@dea:cart`). Com login, na tabela `cart_items` (`/api/v1/cart`); no acesso, o do navegador é mesclado (item repetido fica com a maior quantidade), apagado dali, e o cliente é avisado se a conta já tinha itens. O carrinho não reserva estoque: itens indisponíveis saem e quantidades são ajustadas, com aviso. O pedido retira da conta o que foi comprado.

## 2. Catálogo

- Preços sempre em centavos (`priceCents`).
- Produto tem ao menos um tamanho (`PP`, `P`, `M`, `G`, `GG` ou `UNICO`), cada um com estoque próprio.
- Até **5 imagens** por produto; a de `position = 1` é a capa.
- A edição salva o produto completo (dados, tags, tamanhos e imagens) em uma transação: `PUT /api/v1/admin/products/:id`.
- Produtos, tamanhos e tags usam *soft delete*.

## 3. Imagens

- O upload passa pela rota `apps/web/src/app/api/admin/uploads/images` e é gravado pela API no bucket S3; a leitura é por `/api/v1/media/:folder/:filename`.
- URLs externas também são aceitas. Para usar `next/image` com um novo domínio, inclua-o em `images.remotePatterns` no `next.config.ts`.
- Imagens sem referência são apagadas do bucket pelo `MediaCleanupService`.

## 4. Pedidos

- Confirmar exige login e telefone. `POST /api/v1/orders` confere preço e estoque e reserva as quantidades em uma única transação.
- **Reserva:** é a própria baixa de `product_sizes.stock_quantity`, que representa o disponível para venda. Só volta com o cancelamento.
- **Status:** aguardando validação → aguardando pagamento → pagamento confirmado → preparando → aguardando retirada → entregue e finalizado. Avança um passo por vez.
- **Cancelamento:** o cliente cancela antes do pagamento; o admin, até a entrega (se já houve pagamento, informa o estorno). Sempre com justificativa.
- O admin salva o produto enviando o disponível que carregou (`previousStockQuantity`); a API aplica só a diferença.

## 5. WhatsApp

`apps/web/src/lib/whatsapp.ts` concentra o texto (`buildWhatsAppOrderMessage`) e o link (`buildWhatsAppUrl`). Os componentes não concatenam URL nem mensagem. Sem `NEXT_PUBLIC_WHATSAPP_NUMBER`, a confirmação do pedido fica indisponível.

## 6. Onde está cada coisa

- Componentes da loja: [ESTRUTURA-COMPONENTES.md](ESTRUTURA-COMPONENTES.md)
- Regras da API: [`apps/api/AGENTS.md`](../apps/api/AGENTS.md)
- Referências visuais: [`design/`](design/)
