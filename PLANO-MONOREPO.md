# Plano de Migração para Monorepo (Next.js + NestJS)

Este documento descreve o plano para transformar o repositório `site-dea` em um monorepo com **frontend (Next.js)** e **backend dedicado (NestJS + Swagger)** usando **npm workspaces**.

## 1. Objetivo e Escopo Inicial

- **Preservar o frontend exatamente como está:** a vitrine em Next.js 16 continua funcionando e lendo o catálogo de `products.json`, agora dentro de `apps/web/`.
- **Subir o esqueleto do backend:** criar uma API NestJS mínima em `apps/api/` com **Swagger** configurado e apenas uma rota **Hello World**.
- **Validar os dois rodando em conjunto** no mesmo repositório, com um único `package-lock.json`, lint/formatação centralizados e CI verde.

### Fora de escopo nesta etapa
- Migrar `products.json` para o backend ou alterar qualquer tela/fluxo do front.
- Criar `packages/shared` (pode entrar quando existir contrato real entre front e back).
- Banco de dados, ORM, autenticação, Docker ou Turborepo.

---

## 2. Decisões Técnicas

| Decisão | Escolha inicial | Motivo |
| :--- | :--- | :--- |
| Gerenciador de workspaces | **npm workspaces** | Já usa `npm`, `package-lock.json` e `npm ci` no CI; sem trocar de ferramenta. |
| Orquestrador | Nenhum (scripts npm na raiz) | Apenas 2 apps; Turborepo pode ser adicionado depois se os builds crescerem. |
| Versão do Node | `>=24` (`.nvmrc` existente) | Mantém compatibilidade com o ambiente e o CI atuais. |
| Lint e formatação | **Biome** único na raiz | Mantém padrão único com `overrides` por app. |
| Porta do front (`@dea/web`) | `3000` (padrão Next.js) | Sem mudança no fluxo atual. |
| Porta da API (`@dea/api`) | `3001` (via `PORT`) | Evita conflito com o front. |
| Documentação da API | Swagger em `/docs` (`@nestjs/swagger`) | Validação visual imediata da API e base para os endpoints futuros. |

---

## 3. Estrutura Alvo

```text
site-dea/
├── apps/
│   ├── web/                       # Frontend Next.js 16 atual (@dea/web)
│   │   ├── public/
│   │   ├── src/
│   │   ├── tests/
│   │   │   ├── browser/
│   │   │   └── featured-product.test.mjs
│   │   ├── .env                   # (local, ignorado pelo Git)
│   │   ├── .env.example
│   │   ├── components.json
│   │   ├── next.config.ts
│   │   ├── package.json
│   │   ├── playwright.config.ts
│   │   └── tsconfig.json
│   └── api/                       # Backend NestJS (@dea/api)
│       ├── src/
│       │   ├── app.controller.ts
│       │   ├── app.module.ts
│       │   ├── app.service.ts
│       │   └── main.ts
│       ├── .env.example
│       ├── nest-cli.json
│       ├── package.json
│       ├── tsconfig.build.json
│       └── tsconfig.json
├── .github/
│   └── workflows/
│       └── ci.yml                 # Atualizado para checar ambos os apps
├── docs/                          # Mantido na raiz
├── .cursorrules                   # Atualizado para refletir apps/web e apps/api
├── .gitattributes                 # Mantido na raiz
├── .gitignore                     # Atualizado para caminhos de monorepo
├── .nvmrc                         # Mantido na raiz
├── AGENTS.md                      # Atualizado para refletir apps/web e apps/api
├── biome.json                     # Único na raiz, com overrides por app
├── duvidas-questionamentos.txt    # Mantido na raiz
├── package.json                   # Workspaces + scripts raiz
├── package-lock.json              # Lockfile único
├── PLANO-MONOREPO.md              # Este plano
└── README.md                      # Atualizado com instruções de web e api
```

---

## 4. Passo a Passo da Migração

### Etapa 1 — Mover o frontend para `apps/web/`

Criar uma branch (ex.: `chore/monorepo-nestjs`) e mover os arquivos com `git mv` para preservar o histórico do Git:

| Origem (raiz) | Destino |
| :--- | :--- |
| `src/` | `apps/web/src/` |
| `public/` | `apps/web/public/` |
| `tests/` | `apps/web/tests/` |
| `components.json` | `apps/web/components.json` |
| `next.config.ts` | `apps/web/next.config.ts` |
| `playwright.config.ts` | `apps/web/playwright.config.ts` |
| `tsconfig.json` | `apps/web/tsconfig.json` |
| `.env.example` | `apps/web/.env.example` |

Arquivos locais/gerados (não versionados):
- Mover `.env` manualmente para `apps/web/.env` (não está no Git).
- Remover `.next/`, `test-results/`, `next-env.d.ts` e `tsconfig.tsbuildinfo` antigos da raiz (serão regenerados dentro de `apps/web/`).

Permanecem na raiz: `.git/`, `.github/`, `.gitattributes`, `.gitignore`, `.nvmrc`, `AGENTS.md`, `.cursorrules`, `biome.json`, `docs/`, `README.md`, `duvidas-questionamentos.txt`, `package.json` e `package-lock.json`.

### Etapa 2 — Configurar os `package.json` (raiz e `apps/web`)

1. **`apps/web/package.json`:**
   - Recebe as `dependencies` e `devDependencies` atuais do front (Next.js, React, Radix, Tailwind, shadcn, Playwright, `@types/react*`, etc.).
   - Renomear `"name"` para `"@dea/web"`.
   - Manter os scripts do front (`dev`, `build`, `start`, `typecheck`, `test`, `test:e2e`).
   - Remover os scripts globais de Biome (`lint`, `format`, etc.) se ficarem centralizados na raiz — ou delegá-los ao `biome` da raiz.

2. **`package.json` raiz:**
   - Adicionar `"private": true` e `"workspaces": ["apps/*"]`.
   - Manter `"engines": { "node": ">=24" }`.
   - Manter ferramentas globais de desenvolvimento em `devDependencies`: `@biomejs/biome`, `typescript` e, opcionalmente, `concurrently` (para rodar `web` e `api` juntos em um único comando `npm run dev`).
   - Definir scripts de orquestração:

```json
{
  "scripts": {
    "dev": "concurrently -n web,api \"npm run dev:web\" \"npm run dev:api\"",
    "dev:web": "npm run dev --workspace=@dea/web",
    "dev:api": "npm run dev --workspace=@dea/api",
    "build": "npm run build --workspaces --if-present",
    "build:web": "npm run build --workspace=@dea/web",
    "build:api": "npm run build --workspace=@dea/api",
    "typecheck": "npm run typecheck --workspaces --if-present",
    "lint": "biome lint --error-on-warnings",
    "lint:fix": "biome check --write",
    "format": "biome format --write",
    "format:check": "biome format",
    "check": "biome check --error-on-warnings && npm run typecheck",
    "test": "npm run test --workspaces --if-present",
    "test:e2e": "npm run test:e2e --workspace=@dea/web"
  }
}
```

> Se preferir evitar a dependência `concurrently`, basta manter `dev:web` e `dev:api` em dois terminais separados.

### Etapa 3 — Ajustar configurações existentes

1. **`.gitignore`:**
   As entradas atuais estão ancoradas na raiz (`/.next/`, `/node_modules`, `/test-results/`, etc.). Atualizar para cobrir os workspaces:
   - `**/node_modules/`
   - `apps/web/.next/`, `apps/web/out/`, `apps/web/test-results/`, `apps/web/playwright-report/`
   - `apps/api/dist/`
   - `**/coverage/`
   - `**/next-env.d.ts`, `**/*.tsbuildinfo`
   - Manter `.env*` e `!.env.example` (adicionando `!apps/**/.env.example` se necessário).

2. **`apps/web/playwright.config.ts`:**
   Hoje o comando usa `node_modules/next/dist/bin/next` diretamente, o que falha quando o `node_modules` é hoisted para a raiz do monorepo. Trocar para usar o binário resolvido pelo npm/workspace (ex.: `npx next dev --hostname 127.0.0.1 --port 3100`, ou resolver `require.resolve("next/dist/bin/next")`).

3. **`biome.json` (raiz):**
   - Atualizar `files.includes` para ignorar artefatos gerados de ambos os apps (ex.: `["**", "!docs", "!apps/api/dist"]`).
   - Remover `domains.next` e `domains.react` do escopo global e aplicá-los via `overrides` somente em `apps/web/**`.
   - Adicionar um `override` para `apps/api/**` se necessário (por exemplo, `javascript.parser.unsafeParameterDecoratorsEnabled: true` caso passe a usar decorators de parâmetro como `@Body()`, `@Query()` ou `@Param()`, e ajustar regras que entrem em conflito com o estilo do NestJS).

4. **Verificações rápidas (sem mudança esperada):**
   - `apps/web/components.json` continua apontando para `src/app/globals.css` e aliases `@/*`; rodar `npx shadcn@latest add ...` de dentro de `apps/web/`.
   - `apps/web/tests/featured-product.test.mjs` importa `../src/lib/featured-product.ts`, que continua válido ao rodar `npm test` dentro de `@dea/web`.

5. **Documentação de agentes e repositório:**
   - Atualizar `AGENTS.md` e `.cursorrules` para refletir `apps/web/src/` e registrar as convenções básicas de `apps/api/`.
   - Atenção: o `next dev` gerencia automaticamente os blocos `nextjs-agent-rules` e `nextjs-agent-feedback` dentro do diretório do app Next.js (`apps/web/AGENTS.md` quando iniciado a partir de `apps/web`). Validar isso na primeira execução e manter o repositório limpo.
   - Atualizar `README.md` com os comandos para subir front e back.

### Etapa 4 — Criar o backend NestJS em `apps/api/`

1. **Dependências (`apps/api/package.json`, `"name": "@dea/api"`):**
   - Produção: `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/swagger`, `reflect-metadata`, `rxjs` (conferir se a versão escolhida do `@nestjs/swagger` exige `swagger-ui-express`).
   - Desenvolvimento: `@nestjs/cli`, `@types/express`, `@types/node`, `typescript`.
   - Scripts:
     - `dev`: `nest start --watch`
     - `build`: `nest build`
     - `start`: `node dist/main`
     - `typecheck`: `tsc --noEmit -p tsconfig.json`

2. **TypeScript e CLI:**
   - `apps/api/nest-cli.json` apontando `sourceRoot: "src"`.
   - `apps/api/tsconfig.json` com `experimentalDecorators: true`, `emitDecoratorMetadata: true`, `module` / `target` compatíveis com Node 24 e NestJS, e `outDir: "./dist"`.
   - `apps/api/tsconfig.build.json` estendendo `tsconfig.json` e excluindo `dist` e arquivos de teste.

3. **Código mínimo (Hello World + Swagger):**
   - `apps/api/src/app.service.ts`: método `getHello()` retornando `{ message: "Hello World" }`.
   - `apps/api/src/app.controller.ts`: rota `GET /` decorada com `@ApiTags("Health")`, `@ApiOperation(...)` e `@ApiOkResponse(...)`.
   - `apps/api/src/app.module.ts`: registra `AppController` e `AppService`.
   - `apps/api/src/main.ts`:
     - Habilita CORS com origem via `process.env.CORS_ORIGIN ?? "http://localhost:3000"`.
     - Configura o `DocumentBuilder` do Swagger (título `"DEA API"`, versão `"0.1.0"`, descrição curta) e publica em `/docs` via `SwaggerModule.setup("docs", app, document)`.
     - Escuta em `Number(process.env.PORT ?? 3001)`.

4. **`apps/api/.env.example`:**
   ```env
   PORT=3001
   CORS_ORIGIN=http://localhost:3000
   ```

> **Compatibilidade:** ao instalar o NestJS na raiz do workspace com Node 24, validar que não há conflito de peer dependencies (especialmente entre `typescript`, `@nestjs/swagger` e `react`/`@types/node` do `apps/web`).

### Etapa 5 — Reinstalar dependências e atualizar CI

1. Rodar `npm install` na raiz para atualizar o `package-lock.json` único e linkar os workspaces `@dea/web` e `@dea/api`.
2. Atualizar `.github/workflows/ci.yml`:
   - `npm ci` (continua na raiz, Node 24).
   - `npm run lint`
   - `npm run format:check`
   - `npm run typecheck` (checa `web` e `api`)
   - `npm test` (testes unitários de `web`)
   - `npm run build` (build de `web` e `api`)

---

## 5. Checklist de Validação (Critério de Pronto)

Executar a partir da raiz do repositório após a migração:

- [ ] `npm ci` completa sem erros de peer dependency.
- [ ] `npm run lint` passa sem warnings/erros (sem regras de React/Next vazando para `apps/api`).
- [ ] `npm run format:check` passa.
- [ ] `npm run typecheck` passa em `@dea/web` e `@dea/api`.
- [ ] `npm test` passa (teste `featured-product.test.mjs`).
- [ ] `npm run test:e2e` passa (Playwright sobe `@dea/web` corretamente com `node_modules` hoisted).
- [ ] `npm run build` gera `apps/web/.next` e `apps/api/dist` sem erros.
- [ ] `npm run dev:web` sobe a vitrine em `http://localhost:3000` lendo `apps/web/src/data/products.json`.
- [ ] `npm run dev:api` sobe a API em `http://localhost:3001`:
  - `GET http://localhost:3001/` retorna `200` com `Hello World`.
  - `http://localhost:3001/docs` exibe a interface do Swagger com a rota documentada.
- [ ] `git status` não mostra `.next`, `dist`, `.env` ou `node_modules` fora do `.gitignore`.

---

## 6. Observações para o Futuro

- **Deploy:**
  - Frontend (ex.: Vercel): configurar o *Root Directory* do projeto para `apps/web`.
  - Backend (NestJS): hospedar como serviço Node separado (ex.: Railway, Render, Fly.io ou VPS), apontando o build/start para `apps/api`.
- **Evolução do monorepo:**
  - Quando o front começar a consumir a API, criar `packages/shared/` para compartilhar tipos (`Product`, `CartItem`, DTOs).
  - Quando o catálogo deixar de ser JSON estático, configurar no `apps/web/.env` algo como `NEXT_PUBLIC_API_URL=http://localhost:3001`.
  - Adicionar Turborepo apenas se o tempo de build/CI ou o número de pacotes justificar.
