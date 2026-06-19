# Azure Manager POC

Plataforma web para criar e gerenciar Virtual Machines na Azure, com suporte a múltiplas subscriptions.

![Stack](https://img.shields.io/badge/Backend-Node.js%20%2B%20TypeScript-blue)
![Stack](https://img.shields.io/badge/Frontend-React%2018%20%2B%20TypeScript-61dafb)
![Stack](https://img.shields.io/badge/Deploy-Docker%20Compose%20%2B%20Traefik-2496ed)

## Funcionalidades

- **Autenticação** com JWT (server-side)
- **Multi-subscription** — conecte múltiplos ambientes Azure via Service Principal
- **Gerenciamento de VMs** — criar, iniciar, parar, reiniciar e deletar
- **Métricas em tempo real** — CPU, memória e disco via Azure Monitor + AMA
- **Sincronização** — importa VMs já existentes na Azure
- **Estimativa de custo** — consulta preços da Azure Pricing API em tempo real
- **Logs de operação** — histórico de cada ação executada na VM

## Stack

| Camada     | Tecnologia                                                   |
|------------|--------------------------------------------------------------|
| Backend    | Node.js, Express, TypeScript, PostgreSQL                     |
| Azure SDK  | `@azure/identity`, `@azure/arm-compute`, `@azure/arm-network`, `@azure/monitor-query` |
| Frontend   | React 18, TypeScript, Vite, TailwindCSS, TanStack Query 5    |
| Deploy     | Docker Compose, Traefik (HTTPS automático via Let's Encrypt) |

## Pré-requisitos

- Docker e Docker Compose
- Traefik configurado na rede `proxy`
- Service Principal Azure com permissões no Resource Group alvo

## Configuração

### 1. Clonar e configurar variáveis

```bash
git clone https://github.com/kelvindarocha/azure-manager-poc.git
cd azure-manager-poc
cp .env.example .env
```

Edite o `.env` com seus valores:

```env
APP_DOMAIN=seu-dominio.com

# Gere com: openssl rand -hex 64
JWT_SECRET=...

# Gere com: openssl rand -hex 32
ENCRYPTION_KEY=...

ADMIN_EMAIL=admin@sua-empresa.com
ADMIN_PASSWORD=SenhaForte123!

# Senha do PostgreSQL local
POSTGRES_PASSWORD=...

# CIDR de acesso SSH/RDP nas VMs (ex: 203.0.113.10/32)
# Deixar vazio abre para a internet — não recomendado em produção
ADMIN_CIDR=
```

### 2. Subir os containers

```bash
docker compose build
docker compose up -d
```

### 3. Acessar

Abra `https://<APP_DOMAIN>` e faça login com as credenciais definidas em `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

### 4. Conectar uma subscription Azure

1. Crie um Service Principal no Azure: **Portal → Microsoft Entra ID → App registrations → New registration**
2. Gere um Client Secret em **Certificates & secrets**
3. Atribua o papel **Contributor** ao Resource Group alvo
4. Na plataforma, acesse **Ambientes → Conectar** e insira `Tenant ID`, `Client ID` e `Client Secret`

## Estrutura do projeto

```
azure-manager-poc/
├── backend/
│   ├── src/
│   │   ├── controllers/     # vmController, environmentController, authController
│   │   ├── middleware/      # auth.ts (JWT)
│   │   ├── routes/          # vmRoutes, environmentRoutes, authRoutes
│   │   ├── services/        # azureVMService (Azure SDK)
│   │   ├── utils/           # crypto.ts (AES-256-GCM)
│   │   └── db/              # schema e pool PostgreSQL
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── pages/           # Dashboard, VMsPage, VMDetail, Login, Environments
│   │   ├── components/      # CreateVMModal, LogViewer, StatusBadge, Sidebar
│   │   ├── contexts/        # AuthContext, EnvironmentContext
│   │   └── api/             # client.ts (Axios + interceptors JWT)
│   ├── nginx.conf
│   └── Dockerfile
├── docker-compose.yml
└── .env.example
```

## Segurança

- Autenticação JWT server-side em todas as rotas da API
- `client_secret` dos Service Principals criptografado com AES-256-GCM no banco
- Rate limiting: global (120 req/min), login (20 req/15min), criação de VM (5/min)
- Headers de segurança via Helmet (Express) e nginx
- Variáveis sensíveis nunca no código-fonte — apenas via `.env`

## Limitações (POC)

- Usuário único (admin)
- Sem testes automatizados
- Sem migrations de banco (schema criado via `CREATE TABLE IF NOT EXISTS`)
- Operações Azure assíncronas sem job queue — use **Sincronizar** para reconciliar estado
- Infraestrutura Azure compartilhada entre environments na mesma subscription

## Licença

MIT
