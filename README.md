# Site Deus é Amor (DEA) · Monorepo (Web + API)

Este repositório é um monorepo com **npm workspaces** do **Grupo de Jovens Deus é Amor**:

- **`apps/web` (`@dea/web`):** Vitrine virtual em **Next.js 16**, **React 19** e **Tailwind CSS v4** (porta `3000`).
- **`apps/api` (`@dea/api`):** Backend dedicado em **NestJS 12** com documentação **Swagger** em `/docs` (porta `3001`).

O frontend funciona como uma vitrine virtual com carrinho de compras integrado, permitindo que os jovens selecionem produtos (camisetas, terços, artigos de oração e acessórios) e confirmem o pedido através de uma mensagem pré-formatada consolidada no WhatsApp.

---

## 🛍️ Modelo do MVP

1. **Catálogo de Produtos:** Dados centralizados em `apps/web/src/data/products.json`.
2. **Imagens:** Cada produto conta com 1 ou 2 imagens (armazenadas localmente em `apps/web/public/` ou hospedadas externamente em bucket S3/CDN).
3. **Carrinho de Compras:** Salva os itens selecionados no `localStorage` do navegador para não perder o pedido caso a página recarregue.
4. **Fechamento via WhatsApp:** O botão de confirmação compila a lista de itens e o valor total em uma mensagem pronta enviada para o WhatsApp do grupo, onde é combinada a entrega e o pagamento presencial no encontro de quinta-feira.

---

## 🚀 Começando

### Pré-requisitos
- Node.js 24+ instalado (`nvm use`)
- npm 11+

### Instalação e Execução

Execute os comandos a partir da **raiz do repositório**:

```bash
# Instalar dependências de todos os workspaces
npm install

# Variáveis de ambiente
cp apps/web/.env.example apps/web/.env.local
cp apps/api/.env.example apps/api/.env

# Rodar web e api juntos
npm run dev

# Ou rodar separadamente em terminais distintos
npm run dev:web
npm run dev:api

# Validar lint, formatação, tipos, testes e build
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
```

- **Frontend:** [http://localhost:3000](http://localhost:3000)
- **API (v1):** [http://localhost:3001/api/v1](http://localhost:3001/api/v1) (`GET /api/v1` retorna `{ "message": "Hello World" }`)
- **Health probes:** [http://localhost:3001/health/live](http://localhost:3001/health/live) e [http://localhost:3001/health/ready](http://localhost:3001/health/ready)
- **Swagger (OpenAPI):** [http://localhost:3001/docs](http://localhost:3001/docs) (JSON em `/docs-json`)
- **Métricas Prometheus:** [http://localhost:3001/metrics](http://localhost:3001/metrics) (quando `ENABLE_METRICS_ENDPOINT=true` e iniciado com `start`/`dev:otel`)

### Infraestrutura local (PostgreSQL + Observabilidade Grafana LGTM)

Para subir o **PostgreSQL** e a stack de **observabilidade** (Loki, Prometheus e Tempo via Grafana):

```bash
docker compose up -d
```

Configure `DATABASE_URL` e descomente `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` em `apps/api/.env`, suba a API e acesse o Grafana em [http://localhost:3002](http://localhost:3002).

### Variáveis de ambiente

#### Frontend (`apps/web/.env.local`)

| Variável | Obrigatória | Uso |
| --- | --- | --- |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Recomendada | Número que recebe os pedidos do carrinho, só dígitos (DDI + DDD + número), ex.: `5544999701412`. Sem ela, o carrinho esconde o botão "Confirmar pelo WhatsApp" e mostra um aviso. |
| `NEXT_PUBLIC_API_URL` | Recomendada para login | URL pública da API sem `/api/v1` (ex.: `http://localhost:3001`). Usada pelo navegador para iniciar o login Google e renovar/encerrar a sessão. Sem ela, `/login` mostra aviso de indisponibilidade. |

Na Vercel, configure o **Root Directory** para `apps/web` e cadastre as variáveis em **Settings → Environment Variables** (Production e Preview). Por serem `NEXT_PUBLIC_`, os valores entram no bundle no build: depois de mudar, faça um novo deploy.

#### Backend (`apps/api/.env`)

| Variável | Padrão | Uso |
| --- | --- | --- |
| `NODE_ENV` | `development` | Ambiente (`development`, `test`, `production`). |
| `PORT` | `3001` | Porta HTTP da API NestJS. |
| `PUBLIC_API_URL` | `http://localhost:3001` | URL pública da API; monta o `redirect_uri` do callback OAuth (`${PUBLIC_API_URL}/api/v1/auth/google/callback`). |
| `CORS_ORIGINS` | `http://localhost:3000` | Origens permitidas separadas por vírgula (obrigatória em `production`). |
| `LOG_LEVEL` | `info` | Nível de log do Pino. |
| `ENABLE_DOCS` | `true` fora de `production` | Controla exposição de `/docs` e `/docs-json`. |
| `ENABLE_METRICS_ENDPOINT` | `true` fora de `production` | Controla exposição de `/metrics` (Prometheus). |
| `RATE_LIMIT_TTL_MS` / `RATE_LIMIT_LIMIT` | `60000` / `100` | Janela e limite do rate limit global por IP. |
| `WEB_APP_URL` | `http://localhost:3000` | URL pública do frontend usada nos redirecionamentos pós-login e de erro. |
| `AUTH_SECRET` | — (obrigatória com Google) | Segredo aleatório com 32+ caracteres; deriva as chaves do access token e da transação OAuth. |
| `AUTH_ACCESS_TTL_SECONDS` / `AUTH_REFRESH_TTL_SECONDS` | `86400` / `604800` | Validade do access token (1 dia) e do refresh token em segundos (7 dias absolutos, sem extensão a cada renovação). |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | — | Credenciais do cliente Web do Google (definir em par). |
| `OTEL_SERVICE_NAME` | `dea-api` | Nome do serviço nos traces, métricas e logs OTel. |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | — | Endpoint OTLP HTTP (ex.: `http://localhost:4318`). |

#### Login com Google em desenvolvimento

1. No Google Cloud Console, crie um cliente OAuth do tipo **Aplicativo da Web** com a URI de redirecionamento `http://localhost:3001/api/v1/auth/google/callback` e cadastre seu Gmail como usuário de teste (tela de consentimento em modo de teste).
2. Preencha `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `AUTH_SECRET` em `apps/api/.env` (e `NEXT_PUBLIC_API_URL=http://localhost:3001` em `apps/web/.env.local`).
3. Gere um `AUTH_SECRET` com `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"` e aplique as migrations com `npm run prisma:migrate:deploy --workspace=@dea/api`.
4. Suba o app (`npm run dev`), acesse `/login` ou clique em **Entrar** no cabeçalho e autentique com a conta de teste.

### Home e produto em destaque

A home abre com o produto definido por `featuredHeroProductId` em [`apps/web/src/config/home.ts`](apps/web/src/config/home.ts) e, logo abaixo, mostra a grade com todo o catálogo. O CTA do destaque e os cards da grade levam para `/produtos/[slug]`. IDs inexistentes, produtos inativos ou sem variação disponível ocultam a faixa; `undefined` desativa o destaque.

### Testes

Use Node.js 24+ (declarado em `engines` e `.nvmrc`).

- `npm test` (ou `npm run test:specs`) executa os testes unitários dos workspaces (`apps/web/tests/featured-product.test.mjs`, via `node:test`).
- `npm run test:e2e` valida a home no Chromium do Playwright (`npx playwright install chromium` antes da primeira execução). O servidor de testes usa a porta `3100` e um número fictício próprio.

O Next 16 não permite dois `next dev` no mesmo diretório: pare o `npm run dev` / `npm run dev:web` antes de rodar `npm run test:e2e` (o Playwright sobe o servidor de testes sozinho).

---

## 🎨 Design Tokens & Estilos

O site utiliza a identidade visual baseada no conceito **"Novo Lote + Caderno"**, integrando o tema através do Tailwind CSS v4 em [`apps/web/src/app/globals.css`](apps/web/src/app/globals.css).

### Cores Principais
- `bg-dea-blue` (`#00479F`): Azul principal da marca
- `bg-dea-sand` (`#E7E0CA`): Areia quente de contraste
- `bg-dea-paper` (`#F6F2E7`): Fundo padrão de papel/caderno
- `bg-dea-night` (`#0B2550`): Azul escuro profundo para seções noturnas
- `bg-dea-heart` (`#C8372D`): Vermelho para carimbos e etiquetas de destaque
- `bg-dea-sky` (`#84ADBD`): Azul suave para pautas e acentos
- `bg-dea-cream` (`#FBF8F0`): Creme para cartões e selos

### Fontes Tipográficas
- `font-display`: **Fraunces** (Títulos, preços e logotipo com `font-black font-soft`)
- `font-ui`: **Jost** (Interface, botões, dados e navegação)
- `font-hand`: **Gochi Hand** (Anotações manuscritas, recados afetivos)
- `font-read`: **Newsreader** (Versículos e citações reflexivas)

---

## 🤖 Guia para Desenvolvimento com IA e Padrões de Código

Todos os desenvolvedores e assistentes de inteligência artificial (Cursor, Copilot, ChatGPT, Antigravity) devem seguir os padrões descritos em:

* 📄 **[`AGENTS.md`](AGENTS.md)**: Regras obrigatórias de tokens, convenção de pastas, carrinho, avisos conhecidos e padrões de código para IAs.
* 🛠️ **[`apps/api/AGENTS.md`](apps/api/AGENTS.md)**: Guia exclusivo do backend NestJS 12 (ESM, Zod 4, Pino, OpenTelemetry, RFC 9457, Vitest e checklist de novos módulos).
* 📐 **[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)**: Arquitetura detalhada do MVP, fluxo do carrinho, gestão de imagens e formatação do WhatsApp.
* 🧩 **[`docs/ESTRUTURA-COMPONENTES.md`](docs/ESTRUTURA-COMPONENTES.md)**: Estrutura de componentes da loja (server/client, dependências, pontos de extensão e melhorias).
* 🎨 **[`docs/design/`](docs/design/)**: Modelos e protótipos originais de referência (`design.html` e `galeria.html`).
* ⚙️ **[`.cursorrules`](.cursorrules)**: Regras rápidas para editores baseados em IA.

---

## 📁 Estrutura de Pastas

```text
site-dea/
├── apps/
│   ├── web/                  # Frontend Next.js 16 (@dea/web)
│   │   ├── public/           # Ativos estáticos e imagens locais
│   │   ├── src/
│   │   │   ├── app/          # Rotas e páginas (Next.js App Router)
│   │   │   ├── components/
│   │   │   │   ├── ui/       # Primitivas visuais genéricas (estilo shadcn/ui)
│   │   │   │   ├── shop/     # Componentes específicos da vitrine e carrinho
│   │   │   │   └── providers/# CartProvider.tsx: contexto + hook useCart com localStorage
│   │   │   ├── config/       # Configurações da aplicação (home.ts)
│   │   │   ├── types/        # Contratos e tipos TypeScript (product.ts, cart.ts)
│   │   │   ├── data/         # Catálogo de produtos em JSON (products.json)
│   │   │   └── lib/          # Funções utilitárias (gerador WhatsApp, formatadores)
│   │   └── tests/            # Testes unitários e Playwright e2e
│   └── api/                  # Backend NestJS 12 (@dea/api)
│       └── src/              # Módulo principal, controller, service e Swagger
├── docs/                     # Documentação e guias de arquitetura
├── biome.json                # Configuração única de lint e formatação
└── package.json              # Workspaces e scripts raiz
```
