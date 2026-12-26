# Estrutura de componentes do frontend (`apps/web/src`)

Complementa o [ARCHITECTURE.md](ARCHITECTURE.md). Stack: Next.js 16 App Router com `cacheComponents`, React 19, Tailwind 4 com tokens `dea-*` e shadcn.

## 1. Pastas

```text
app/                  rotas: buscam dados e compõem
├── page.tsx          home: destaque, filtros e grade
├── produtos/[slug]/  detalhes do produto
├── carrinho/  login/  perfil/
├── admin/            produtos, tags e destaque (actions.ts = Server Actions)
└── api/              proxy de CEP e de upload de imagens

components/
├── ui/               primitivas shadcn: button, sheet, skeleton
├── shop/             cart/, home/, layout/, product/, shared/
├── admin/            formulários e gerenciadores da área administrativa
├── profile/          tela de perfil
├── providers/        AuthProvider e CartProvider (hooks useAuth e useCart)
├── decor/            enfeites "feito à mão": Polaroid, PriceSeal, Pin, EchoWords, WashiTape, HandDrawing
└── icons/

lib/
├── api/              client (fetch), catalog (leitura com cache), admin, session, query (filtros da URL)
├── admin/            imagens em rascunho, upload e validação do formulário de produto
└── auth, br-format, cep, formatters, money, slug, whatsapp, problem-details

config/               contact.ts (WhatsApp) e site.ts (nomes)
types/                product.ts e cart.ts
```

## 2. Convenções

- **Server Component por padrão**; `"use client"` só onde há estado ou evento.
- **Dinheiro em centavos**; só `formatCentsToBRL` converte para texto.
- **Estado do carrinho só no `CartProvider`**; nada lê o `localStorage` direto.
- **Pauta de 32px no carrinho e no perfil (leitura):** no perfil, alturas e espaços são múltiplos de 32px. No carrinho, `ON_LINE` (`shop/cart/notebook.ts`) e o passo de `--ruled` no `globals.css` precisam continuar iguais.
- Módulos de `lib/` importados pelos testes em `node:test` usam imports relativos com extensão `.ts`.
