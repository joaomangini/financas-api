# 💰 Finanças API

API de gerenciamento financeiro pessoal: contas, categorias, transações, orçamentos e relatórios — com autenticação JWT (access + refresh token) e automações via n8n.

> Projeto #2 do roteiro de portfólio. O módulo de **auth** desta API serve de **template** reaproveitável nos demais projetos.

## 🔗 Demo ao vivo

- 🔌 **API:** https://financas-api-wssv.onrender.com/api (teste: `/health`)
- 🌐 **App (frontend):** https://financas-web-lac.vercel.app — repositório [`financas-web`](https://github.com/joaomangini/financas-web)

> A API roda no plano gratuito da Render e "dorme" após ~15 min sem uso (o 1º acesso leva ~50s pra acordar).

## 🧱 Stack

- **NestJS** (Node + TypeScript)
- **PostgreSQL** (Neon, na nuvem)
- **Prisma** (ORM)
- **JWT** (`@nestjs/jwt` + Passport) com access + refresh token rotacionado
- **bcrypt** (hash de senha)
- **class-validator** (validação de DTOs)

## 🚀 Como rodar

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Crie um banco grátis no [Neon](https://neon.tech) e copie a connection string.
3. Configure o `.env` (use o `.env.example` como base) com a `DATABASE_URL` e os segredos JWT.
4. Aplique as migrations:
   ```bash
   npx prisma migrate dev
   ```
5. Suba a API em modo dev:
   ```bash
   npm run start:dev
   ```

A API sobe em `http://localhost:3000/api`.

## 🔐 Autenticação

Todas as rotas exigem `Authorization: Bearer <accessToken>` por padrão, exceto as marcadas com `@Public()`.

> **Automações (n8n):** rotas protegidas também aceitam o header `x-api-key: <chave>` (autenticação máquina-a-máquina), no lugar do Bearer token. Gere chaves em `POST /api/keys`.

| Método | Rota                 | Descrição                    | Auth          |
| ------ | -------------------- | ---------------------------- | ------------- |
| POST   | `/api/auth/register` | Cadastro                     | Pública       |
| POST   | `/api/auth/login`    | Login                        | Pública       |
| POST   | `/api/auth/refresh`  | Renova os tokens             | Refresh token |
| POST   | `/api/auth/logout`   | Invalida o refresh token     | Access token  |
| GET    | `/api/auth/me`       | Dados do usuário autenticado | Access token  |
| GET    | `/api/health`        | Health check                 | Pública       |

### Recursos (todos exigem access token e são isolados por usuário)

| Recurso        | Rotas                                                      |
| -------------- | --------------------------------------------------------- |
| Contas         | `GET/POST /api/accounts`, `GET/PATCH/DELETE /api/accounts/:id` (cada conta retorna o `balance` calculado) |
| Categorias     | `GET/POST /api/categories` (filtro `?type=`), `GET/PATCH/DELETE /api/categories/:id` |
| Transações     | `GET/POST /api/transactions` (filtros `?type=&accountId=&categoryId=&from=&to=`), `POST /api/transactions/import` (CSV em massa), `GET/PATCH/DELETE /api/transactions/:id` |
| Orçamentos     | `GET/POST /api/budgets` (filtro `?month=&year=`, retorna planejado vs gasto real), `GET/PATCH/DELETE /api/budgets/:id` |
| Relatórios     | `GET /api/reports/summary?month=&year=` (receitas, despesas e saldo), `GET /api/reports/by-category?month=&year=&type=` (total por categoria) |
| API Keys       | `GET/POST /api/keys` (a chave em texto puro só aparece na criação), `DELETE /api/keys/:id` — usadas pelo n8n via header `x-api-key` |

## 🗺️ Roadmap

- [x] Fase 0 — Fundação (Prisma + config)
- [x] Fase 1 — Auth JWT (template)
- [x] Fase 2 — Domínio financeiro (contas, categorias, transações)
- [x] Fase 3 — Relatórios (resumo mensal, gastos por categoria) + Orçamentos (planejado vs gasto real)
- [x] Fase 4 — Automações n8n
  - [x] API Key — autenticação máquina-a-máquina (header `x-api-key`)
  - [x] Relatório mensal automático (n8n agendado → `/reports/summary` → Telegram)
  - [x] Alerta de gasto — endpoint `GET /budgets/alerts` (estourados + aviso por `threshold`)
  - [x] Import de transações via CSV — `POST /transactions/import` (importação parcial + relatório de erros)
