# Diretrizes para Agentes de IA e Desenvolvedores · `@dea/api`

Este arquivo define as regras exclusivas do backend **`apps/api/`** do **Grupo de Jovens Deus é Amor (DEA)**. Complementa o [`AGENTS.md`](../../AGENTS.md) da raiz.

---

## 1. Stack e Decisões Fixas

- **Runtime:** Node.js 24+ (`.nvmrc`), **ESM puro** (`"type": "module"`).
- **Framework:** NestJS 12 (`@nestjs/core@12`, `@nestjs/platform-express@12`).
- **Configuração:** `@nestjs/config@12` + **Zod 4** (`src/config/env.schema.ts`, validação *fail-fast* no boot).
- **Validação de entrada:** **`StandardSchemaValidationPipe`** nativo do `@nestjs/common@12` + **Zod 4**.
  - **Não** instale `class-validator`, `class-transformer` nem `nestjs-zod` (o `nestjs-zod@5.x` ainda não declara peer para NestJS 12).
- **OpenAPI / Swagger:** `@nestjs/swagger@12` em `/docs` e `/docs-json`, controlado por `ENABLE_DOCS` (padrão `true` fora de `production`). Use `toOpenApiSchema(zodSchema)` de `src/common/openapi/setup-openapi.ts` (usa `z.toJSONSchema` nativo do Zod 4).
- **Segurança:** `helmet`, CORS por lista (`CORS_ORIGINS`, obrigatório em `production`) e `@nestjs/throttler` global.
- **Health checks:** `@nestjs/terminus` em `GET /health/live` e `GET /health/ready` (com `@SkipThrottle()`).
- **Erros:** `ProblemDetailsFilter` global no formato **RFC 9457 (`application/problem+json`)**, com `requestId` e `traceId` e sem vazar stack trace em `production`.
- **Observabilidade (logs, metrics, traces):**
  - Logs: `nestjs-pino` (`pino` 10 + `pino-http` 11, `pino-pretty` em `development`).
  - Traces & Metrics: **OpenTelemetry** (`@opentelemetry/sdk-node@0.303.0` + instrumentações direcionadas) carregado **antes** do `main.js` via `node --import ./dist/instrumentation.js dist/main.js`.
  - Métricas Prometheus: `GET /metrics` (controlado por `ENABLE_METRICS_ENDPOINT`, padrão `true` fora de `production`).
  - Sem vendor lock-in: qualquer collector OTLP HTTP (Grafana LGTM, Jaeger, SigNoz, Aspire Dashboard, Datadog etc.) funciona apenas definindo `OTEL_EXPORTER_OTLP_ENDPOINT`.
- **Testes:** **Vitest** + `unplugin-swc` (para `emitDecoratorMetadata`) + `@nestjs/testing` + `supertest`.

---

## 2. Regras Obrigatórias

### ESM e TypeScript
- Imports relativos dentro de `apps/api/src/` e `apps/api/test/` **devem usar extensão `.js`** (ex.: `import { AppService } from "./app.service.js";`).
- `strict: true` e `noUncheckedIndexedAccess: true` ativos. Evite `any`.
- **Nunca** converta imports de classes injetadas (services, providers, guards, interceptors) para `import type`. O Biome está configurado com `useImportType: "off"` em `apps/api/**` justamente para preservar o `emitDecoratorMetadata` do NestJS.

### Configuração e Variáveis de Ambiente
- **Nunca** leia `process.env` diretamente em controllers ou services.
- Toda nova variável entra em:
  1. `src/config/env.schema.ts` (com default seguro ou `.superRefine` obrigatório em `production`)
  2. `apps/api/.env.example`
- Consuma via `ConfigService<Env, true>` injetado.

### Prefixo e Versionamento
- Prefixo global: `/api` (excluindo `health/(.*)` e `metrics`).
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

## 3. Como Testar e Validar Localmente

```bash
# A partir da raiz do monorepo
npm run dev:api                          # Sobe a API (watch)
npm run build:api                        # Compila para dist/
npm run start --workspace=@dea/api       # Sobe com --import ./dist/instrumentation.js
npm test --workspace=@dea/api            # Testes unitários (Vitest)
npm run test:e2e --workspace=@dea/api    # Testes HTTP e2e (Supertest)
npm run typecheck --workspace=@dea/api
```

> **Stack local opcional (Grafana + Tempo + Loki + Prometheus):**
> ```bash
> docker compose -f docker-compose.observability.yml up -d
> ```
> Defina `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` em `apps/api/.env` (e opcionalmente em `apps/web/.env`) e abra o Grafana em `http://localhost:3002`.

---

## 4. Checklist para Criar um Novo Módulo

1. Criar pasta de domínio `src/<modulo>/` (`<modulo>.schema.ts`, `<modulo>.service.ts`, `<modulo>.controller.ts`, `<modulo>.module.ts`, `<modulo>.service.spec.ts`).
2. Validar entradas com Zod 4 (`.strict()`) via `schema` nos decorators `@Body`, `@Query`, `@Param`.
3. Documentar endpoints com `@ApiTags`, `@ApiOperation`, `@ApiOkResponse` / `@ApiCreatedResponse` usando `toOpenApiSchema(...)`.
4. Registrar o módulo em `AppModule`.
5. Se depender de serviço externo (banco, fila, storage), adicionar health indicator no `HealthController.ready()`.
6. Adicionar teste unitário (`*.spec.ts`) e teste HTTP e2e em `test/`.
7. Rodar `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run test:e2e --workspace=@dea/api` e `npm run build`.

---

## 5. Roadmap (Fase 2 — Quando Entrar Domínio Real)

- Extrair `packages/shared/` para compartilhar schemas Zod e tipos entre `apps/web` e `apps/api`.
- Adicionar banco de dados **PostgreSQL** com **Drizzle ORM** ou **Prisma** (migrações versionadas + `pingCheck` no `/health/ready`).
- Módulos `catalog` (produtos, variações, preços sempre em centavos) e `orders` (recalculando total server-side).
- Upload de imagens via URLs pré-assinadas (S3/R2).
- Store Redis para `@nestjs/throttler` se houver múltiplas réplicas.
- `Dockerfile` multi-stage enxuto para deploy em container.
