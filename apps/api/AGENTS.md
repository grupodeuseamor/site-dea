# Diretrizes para Agentes de IA e Desenvolvedores · `@dea/api`

Este arquivo define as regras exclusivas do backend **`apps/api/`** do **Grupo de Jovens Deus é Amor (DEA)**. Complementa o [`AGENTS.md`](../../AGENTS.md) da raiz.

---

## 1. Stack e Decisões Fixas

- **Runtime:** Node.js 24+ (`.nvmrc`), **ESM puro** (`"type": "module"`).
- **Framework:** NestJS 12 (`@nestjs/core@12`, `@nestjs/platform-express@12`).
- **Configuração:** `@nestjs/config@12` + **Zod 4** (`src/config/env.schema.ts`, validação *fail-fast* no boot).
- **Validação de entrada:** **`StandardSchemaValidationPipe`** nativo do `@nestjs/common@12` + **Zod 4**.
  - **Não** instale `class-validator`, `class-transformer` nem `nestjs-zod` (o `nestjs-zod@5.x` ainda não declara peer para NestJS 12).
- **Banco de dados e ORM:** **PostgreSQL 17** + **Prisma 7** (`@prisma/client@7`, `@prisma/adapter-pg@7`, `pg`).
  - Client gerado em `apps/api/src/generated/prisma` (com `importFileExtension = "js"`, ignorado no `.gitignore` e no `biome.json`).
  - Configuração em `apps/api/prisma.config.ts` (usa `process.env.DATABASE_URL ?? ""` para permitir `prisma generate` no build/CI sem `.env`).
  - Infraestrutura local unificada em **`docker-compose.yml`** na raiz (`postgres` + `otel-lgtm`).
- **OpenAPI / Swagger:** `@nestjs/swagger@12` em `/docs` e `/docs-json`, controlado por `ENABLE_DOCS` (padrão `true` fora de `production`). Use `toOpenApiSchema(zodSchema)` de `src/common/openapi/setup-openapi.ts` (usa `z.toJSONSchema` nativo do Zod 4).
- **Segurança:** `helmet`, CORS por lista (`CORS_ORIGINS`, obrigatório em `production`) e `@nestjs/throttler` global.
- **Health checks:** `@nestjs/terminus` em `GET /health/live` e `GET /health/ready` (valida `SELECT 1` no PostgreSQL, com `@SkipThrottle()`).
- **Erros:** `ProblemDetailsFilter` global no formato **RFC 9457 (`application/problem+json`)**, com `requestId` e `traceId` e sem vazar stack trace em `production`.
- **Observabilidade (logs, metrics, traces):**
  - Logs: `nestjs-pino` (`pino` 10 + `pino-http` 11, `pino-pretty` em `development`).
  - Traces & Metrics: **OpenTelemetry** (`@opentelemetry/sdk-node@0.303.0` + instrumentações direcionadas, incluindo **`@opentelemetry/instrumentation-pg`**) carregado **antes** do `main.js` via `node --import ./dist/instrumentation.js dist/main.js`.
  - Métricas Prometheus: `GET /metrics` (controlado por `ENABLE_METRICS_ENDPOINT`, padrão `true` fora de `production`).
  - Sem vendor lock-in: qualquer collector OTLP HTTP (Grafana LGTM, Jaeger, SigNoz, Aspire Dashboard, Datadog etc.) funciona apenas definindo `OTEL_EXPORTER_OTLP_ENDPOINT`.
- **Testes:** **Vitest** + `unplugin-swc` (para `emitDecoratorMetadata`) + `@nestjs/testing` + `supertest`.

---

## 2. Regras Obrigatórias

### ESM e TypeScript
- Imports relativos dentro de `apps/api/src/` e `apps/api/test/` **devem usar extensão `.js`** (ex.: `import { PrismaService } from "../prisma/prisma.service.js";`).
- `strict: true` e `noUncheckedIndexedAccess: true` ativos. Evite `any`.
- **Nunca** converta imports de classes injetadas (services, providers, guards, interceptors) para `import type`. O Biome está configurado com `useImportType: "off"` em `apps/api/**` justamente para preservar o `emitDecoratorMetadata` do NestJS.

### Configuração e Variáveis de Ambiente
- **Nunca** leia `process.env` diretamente em controllers ou services.
- Toda nova variável entra em:
  1. `src/config/env.schema.ts` (com default seguro ou `.superRefine` obrigatório em `production`)
  2. `apps/api/.env.example`
- Consuma via `ConfigService<Env, true>` injetado.

### Prefixo e Versionamento
- Prefixo global: `/api` (excluindo `health/{*path}` e `metrics`).
- Versionamento URI padrão: `v1` (ex.: `GET /api/v1`).
- Controllers e rotas ficam finos: parsing/HTTP no controller, regra de negócio e integrações no service.

### Validação com Standard Schema + Zod 4
Use o pipe global `StandardSchemaValidationPipe` passando `schema` diretamente nos decorators:

```ts
import { Body, Controller, Post } from "@nestjs/common";
import { z } from "zod";

const createOrderSchema = z.object({
  customerName: z.string().min(2),
}).strict();

type CreateOrderInput = z.infer<typeof createOrderSchema>;

@Controller("orders")
export class OrdersController {
  @Post()
  create(@Body({ schema: createOrderSchema }) body: CreateOrderInput) {
    return body;
  }
}
```

### Observabilidade (Logs, Metrics e Traces)
- **Ordem de carregamento (crítico em ESM):** nunca importe `./instrumentation.js` dentro de `main.ts` — imports estáticos em ESM são *hoisted* e carregam Nest/Express antes dos hooks do OpenTelemetry. O bootstrap sempre usa `node --import ./dist/instrumentation.js dist/main.js`.
- **Logs:** use `Logger` do `@nestjs/common` (ou `PinoLogger`). **Nunca** use `console.log` (regra `noConsole` do Biome). **Nunca** logue senhas, tokens, cookies ou dados pessoais sensíveis.
- **Métricas:** use `getMeter()` de `src/telemetry/telemetry.ts`. Use apenas labels de **baixa cardinalidade** (`http.route`, `http.request.method`, `http.response.status_code`) — **nunca** use URL crua, IDs de usuário/pedido ou emails como label.
- **Traces:** use `getTracer()` de `src/telemetry/telemetry.ts` para spans de operações importantes (ex.: queries, chamadas externas). Sempre chame `span.end()` no `finally`.
- **Erros:** lance exceções semânticas do `@nestjs/common` (`NotFoundException`, `BadRequestException`, `ConflictException` etc.). O `ProblemDetailsFilter` cuida do formato RFC 9457, `requestId`, `traceId` e log.

---

## 3. Arquitetura e Padrões de Domínio (Obrigatório)

### Fluxo de Requisição

Todos os módulos de domínio devem seguir o fluxo em camadas pragmático:

```text
Controller (Zod 4 via StandardSchemaValidationPipe)
  → Service (regras de negócio, transações, erros semânticos, logs, métricas, spans)
    → Repository (queries Prisma, paginação, filtros, transações)
      → PostgreSQL
    ← payload tipado do Prisma
  ← Response Mapper (público vs. admin)
Controller → resposta HTTP / RFC 9457
```

- **Sem over-engineering de entidades paralelas:** não crie uma classe `Domain Entity` com 4 mappers campo-a-campo para CRUDs simples. Use o schema Zod na entrada, payloads inferidos do Prisma no repository e **Response Mappers** dedicados na saída (`toPublic*Response` / `toAdmin*Response`).
- **Fronteira de módulos (Aggregate Root):**
  - Recursos **independentes** (com ciclo de vida próprio, ex.: `tags/`, `store-settings/`) ganham módulo próprio.
  - Recursos **vinculados** (que não existem sem o pai, ex.: `product_sizes`, `product_images`, `product_tags`) são gravados junto com o agregado pai (`products/`), no mesmo payload de criação ou salvamento.
- **Separação Público vs. Admin:**
  - Endpoints públicos: `/api/v1/<recurso>` — forçam `active: true` e `deletedAt: null` e **nunca** expõem campos internos (ex.: `internalNote`).
  - Endpoints administrativos: `/api/v1/admin/<recurso>` — expõem campos internos e timestamps, prontos para receber guards de autenticação/role.

### Estrutura Padrão de um Módulo

```text
src/<modulo>/
├── <modulo>.module.ts
├── <modulo>.schema.ts              # Schemas Zod 4 (create, update, filtros, responses)
├── <modulo>.mapper.ts              # toPublic*Response e toAdmin*Response (+ include tipado)
├── <modulo>.repository.ts          # Queries Prisma, paginação, filtros, transações
├── <modulo>.service.ts             # Regras de negócio, logs, spans, métricas
├── <modulo>.controller.ts          # Rotas públicas (/api/v1/<modulo>)
├── <modulo>-admin.controller.ts    # Rotas admin (/api/v1/admin/<modulo>)
└── <modulo>.service.spec.ts        # Testes unitários (repository mockado)
```

### Banco de Dados (PostgreSQL + Prisma 7)

- **Nomenclatura:** tabelas e colunas em **`snake_case`** no Postgres (`@@map` / `@map`); propriedades Prisma, TypeScript e JSON em **`camelCase`**.
- **IDs:** **UUID v7** (`@default(uuid(7)) @db.Uuid`).
- **Valores monetários:** sempre `Int` em centavos com sufixo **`Cents`** (ex.: `priceCents` / `price_cents`).
- **Auditoria e exclusão:**
  - Use `createdAt`, `updatedAt` e **`deletedAt`** (soft delete) em entidades de domínio preservadas para histórico/auditoria (`products`, `product_sizes`, `tags`).
  - Exclusão física apenas quando não houver valor histórico (ex.: `product_images`).
  - Quando uma coluna `slug` precisar ser única com soft delete, crie **índice único parcial** na migration SQL (`WHERE "deleted_at" IS NULL`) em vez de `@unique` global.
- **Constraints defensivas:** inclua `CHECK` em SQL nas migrations para invariantes críticas (`price_cents >= 0`, `stock_quantity >= 0`, `position >= 1`, `id = 1` em singletons).
- **Reordenação com `UNIQUE(parent_id, position)`:** atualize posições em **duas fases** dentro de `prisma.$transaction` (primeiro deslocar com offset `+1000`, depois gravar `1..N`) para evitar erro `P2002` transitório.
- **Erros do Prisma:** sempre converta erros conhecidos usando `rethrowPrismaAsHttpException(error, resourceName)` de `src/common/prisma/prisma-error.ts` (`P2002` → `409 Conflict`, `P2025` → `404 Not Found`, `P2003` → `400 Bad Request`).
- **Migrations:** ao alterar `prisma/schema.prisma`, gere e versione a migration em `prisma/migrations/` (revise manualmente índices parciais e `CHECK`).

### Utilitários Compartilhados (`src/common/`)

- **Paginação:** use `paginationQuerySchema`, `createPaginatedResponseSchema` e `buildPaginatedResponse` de `src/common/pagination/pagination.schema.ts` (formato `{ items, meta: { page, pageSize, total, totalPages } }`, `pageSize` máximo `50`).
- **Validação comum:** reutilize `uuidSchema`, `uuidParamSchema`, `slugSchema`, `slugParamSchema`, `booleanQuerySchema`, `imageUrlSchema` e `slugify` de `src/common/validation/common.schema.ts`.
- **Resiliência de `prisma generate`:** nunca falhe em `prisma generate` por falta de `.env` (`prisma.config.ts` lê `process.env.DATABASE_URL ?? ""`), mas mantenha `DATABASE_URL` obrigatória no boot via `env.schema.ts`.

### Observabilidade Obrigatória em Novos Fluxos

Todo novo módulo/endpoint deve instrumentar os três pilares:
- **Traces:** os helpers acima já abrem o span do `Service`; envolva as operações de `Repository` com `withSpan(name, attributes, fn)` de `src/telemetry/telemetry.ts` (marca `ERROR`, grava exceção e chama `span.end()` no `finally`). Queries SQL do driver `pg` já são instrumentadas automaticamente por `PgInstrumentation`.
- **Métricas e span de serviço:** use `traceCatalogOperation(entity, operation, spanName, fn)` (`src/telemetry/catalog-metrics.ts`) ou `traceAuthOperation` (`auth-metrics.ts`); para outro domínio, crie um helper equivalente sobre `observeDuration` (`duration.ts`). **Apenas labels de baixa cardinalidade** (`entity`, `operation`, `status`) — **nunca** use IDs, slugs, URLs ou termos de busca.
- **Logs:** use `Logger` do `@nestjs/common` para mutações (create, update, delete, restore, reorder) e avisos/erros. **Nunca** logue conteúdo de `internalNote`, tokens, senhas ou PII.

### Decisões de Domínio já Fechadas (Catálogo)

- **`products`:** sem `categoryId` (coberto por `tags`), sem `compareAtPrice`, sem `badge`, sem `order` manual (ordenação padrão `name asc`). Exige ≥ 1 registro em `product_sizes` (use `UNICO` quando não houver grade). `stockQuantity` e `available` (`deletedAt === null && active && stockQuantity > 0`) são expostos no endpoint público; a baixa de estoque ocorre em transação atômica na criação do pedido (`orders/`). O carrinho de quem está logado fica em `cart_items` (`cart/`) e não reserva estoque.
- **`wishlist_items`:** interesse por tamanho, com quantidade (1 a 99), só para quem está logado e só em tamanho esgotado. Não reserva estoque; o pedido daquele tamanho apaga o interesse. `GET /api/v1/admin/wishlist` agrupa só os tamanhos sem estoque e expõe nome, telefone e e-mails de quem marcou (nunca em log ou métrica).
- **`product_sizes`:** usa o enum `ProductSizeType` (`PP`, `P`, `M`, `G`, `GG`, `UNICO`), ordenado sempre por mapa fixo no mapper (`PP → P → M → G → GG → UNICO`). Adicionar um tamanho previamente soft-deletado restaura o registro existente. O payload exige ao menos um tamanho.
- **`product_images`:** até 5 por produto; exclusão física, com posições `1..N` regravadas no salvamento. A imagem `position = 1` é a capa da vitrine. Ao integrar storage (S3/R2), checar se `store_settings.featured_image_url` não referencia a mesma URL antes de deletar do bucket.
- **`store_settings`:** singleton (`id = 1`) com `featuredProductId?`, `featuredImageUrl?` e `featuredImageAlt?`. Quando `featuredImageUrl` é `null`, o endpoint público faz fallback automático para a imagem `position = 1` do produto destaque; se o produto estiver inativo, excluído ou sem estoque, retorna `featuredProduct: null, featuredImage: null`.

---

## 4. Como Testar e Validar Localmente

```bash
# A partir da raiz do monorepo
docker compose up -d                                # Sobe PostgreSQL + Grafana LGTM
npm run prisma:generate --workspace=@dea/api        # Gera o client Prisma 7
npm run prisma:migrate:deploy --workspace=@dea/api  # Aplica migrations
npm run prisma:seed --workspace=@dea/api            # Executa seed idempotente
npm run dev:api                                     # Sobe a API (watch)
npm run build:api                                   # prisma:generate + nest build
npm run start --workspace=@dea/api                  # Sobe com --import ./dist/instrumentation.js
npm test --workspace=@dea/api                       # Testes unitários (Vitest)
npm run test:e2e --workspace=@dea/api               # Testes HTTP e2e mockados (Supertest)
npm run test:e2e:db --workspace=@dea/api            # Testes e2e com PostgreSQL real (usa dea_test)
npm run typecheck --workspace=@dea/api
```

Os testes com PostgreSQL real rodam isolados em um database separado (`dea_test`, sobrescrevível via `TEST_DATABASE_URL`). O `globalSetup` do Vitest exige que o nome do database termine em `_test` (trava *fail-fast*), cria `dea_test` se ainda não existir, executa `prisma migrate deploy` e limpa as tabelas com `TRUNCATE ... RESTART IDENTITY CASCADE` antes e depois dos testes — sem tocar no banco `dea` de desenvolvimento.

No CI (`.github/workflows/ci.yml`), o job paralelo `e2e-db` sobe um container `postgres:17-alpine` efêmero via `services:`, executa `npm run test:e2e:db --workspace=@dea/api` e descarta o container ao finalizar.

Para apontar para outro PostgreSQL de teste localmente:

```powershell
$env:TEST_DATABASE_URL="postgresql://dea:dea@localhost:5432/meu_banco_test?schema=public"
npm run test:e2e:db --workspace=@dea/api
```

> **Stack local (PostgreSQL + Grafana + Tempo + Loki + Prometheus):**
> ```bash
> docker compose up -d
> ```
> Defina `DATABASE_URL` e `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` em `apps/api/.env` (e opcionalmente em `apps/web/.env`) e abra o Grafana em `http://localhost:3002`.

---

## 5. Checklist para Criar um Novo Módulo

1. Se houver alteração de banco: editar `prisma/schema.prisma`, criar/revisar migration em `prisma/migrations/` (incluindo índices parciais e `CHECK` SQL) e rodar `npm run prisma:generate --workspace=@dea/api`.
2. Criar `src/<modulo>/` seguindo a estrutura padrão (`module`, `schema`, `mapper`, `repository`, `service`, `controller`, `<modulo>-admin.controller`, `service.spec.ts`).
3. Validar entradas com Zod 4 (`.strict()`) via `schema` nos decorators `@Body`, `@Query`, `@Param`, reutilizando `src/common/validation/` e `src/common/pagination/`.
4. Separar mapeamento de saída (`toPublic*Response` omitindo campos internos e `toAdmin*Response`).
5. Instrumentar `Service` e `Repository` com `withSpan`, métricas de baixa cardinalidade e `Logger` (sem vazar dados sensíveis/internos).
6. Mapear erros conhecidos do Prisma com `rethrowPrismaAsHttpException`.
7. Documentar endpoints com `@ApiTags`, `@ApiOperation`, `@ApiOkResponse` / `@ApiCreatedResponse` usando `toOpenApiSchema(...)`.
8. Registrar o módulo em `AppModule`.
9. Se depender de novo serviço externo (fila, storage, cache), adicionar health indicator em `HealthController.ready()`.
10. Adicionar testes unitários (`*.spec.ts`, repository mockado) e cobrir o fluxo e2e (smoke sem banco em `test/app.e2e-spec.ts` e integração real em `test/*.e2e-spec.ts` com `describe.skipIf(process.env.RUN_DB_E2E !== "true")`).
11. Rodar `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run test:e2e --workspace=@dea/api` e `npm run build`.

---

## 6. Roadmap (Próximas Etapas)

- Aviso quando um item da lista de interesse voltar ao estoque.
- Cancelamento automático de pedidos não pagos (prazo a definir).
- Login com Microsoft (o modelo já prevê o provedor).
- Extrair `packages/shared/` para compartilhar schemas Zod e tipos entre `apps/web` e `apps/api`.
- Avaliar banco/tabela separada de auditoria de mutações admin.
- Store Redis para `@nestjs/throttler` se houver múltiplas réplicas.
- `Dockerfile` multi-stage enxuto para deploy em container.
