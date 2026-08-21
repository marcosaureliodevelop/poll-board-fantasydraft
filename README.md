# Mural de Enquetes

Aplicação full stack para criar enquetes simples e acompanhar os votos em tempo real. Cada voto é persistido no PostgreSQL pelo Laravel e publicado pelo relay WebSocket para todas as pessoas que estejam visualizando aquela enquete — sem recarregar a página.

## Stack

- **API:** Laravel 11 / PHP 8.3
- **Banco:** PostgreSQL
- **Interface:** React 18 com Vite
- **Tempo real:** Node.js com `ws`
- **Autorização da API:** Laravel Sanctum

Não há tela de login/cadastro porque ela está fora do escopo. Ainda assim, todas as rotas da API estão protegidas por `auth:sanctum`; para o desenvolvimento local, o README mostra como emitir um token para o usuário de demonstração.

## Arquitetura

```text
React (http://localhost:5173)
  ├─ REST + Bearer token ───────────────► Laravel (http://localhost:8000/api)
  │                                         └─ PostgreSQL
  └─ WebSocket ?pollId=<id> ────────────► Node/ws (ws://localhost:8080)
                                              ▲
                                              └─ POST /events/poll-updated após um voto
```

O navegador se conecta ao relay somente para a enquete aberta. Depois de gravar o voto, o Laravel envia um retrato completo e atualizado da enquete ao relay, que o retransmite apenas aos inscritos naquele `pollId`.

## Estrutura

```text
backend/   API Laravel, migrations, modelos e regras de votação
frontend/  Interface React organizada em componentes, hooks e CSS Modules
realtime/  Relay HTTP + WebSocket Node.js, configuração e testes do contrato
```

## Pré-requisitos

- Docker Desktop com Docker Compose v2.

As imagens fornecem PHP 8.3, PostgreSQL 16, Node.js 20, Composer e as extensões necessárias; não é preciso instalar essa stack no host.
Para executar sem Docker, use os pré-requisitos nativos descritos na seção opcional abaixo.

## Executar com Docker (recomendado)

A composição cria os serviços `postgres`, `backend`, `frontend` e `realtime`. Os fontes são montados como volumes para desenvolvimento, enquanto dependências e dados do PostgreSQL ficam em volumes nomeados.

### 1. Criar os arquivos locais de ambiente

No PowerShell, a partir da raiz do projeto:

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Edite `.env` e informe uma senha e um `REALTIME_WEBHOOK_TOKEN` próprios. O `APP_KEY` é mantido em `backend/.env` e será gerado no passo 3.

### 2. Construir e iniciar os serviços

```bash
docker compose up --build -d
docker compose ps
```

A API fica em `http://localhost:8000`, a interface em `http://localhost:5173`, o relay em `ws://localhost:8080` e o health check do relay em `http://localhost:8080/health`.

### 3. Inicializar Laravel e emitir o token

```bash
docker compose exec backend php artisan key:generate
docker compose exec backend php artisan migrate --seed
docker compose exec backend php artisan tinker
```

No Tinker:

```php
$user = App\Models\User::where('email', 'demo@pollwall.test')->firstOrFail();
$user->createToken('frontend')->plainTextToken;
```

Copie o token retornado para `VITE_API_TOKEN` em `frontend/.env` e reinicie somente a interface:

```bash
docker compose restart frontend
```

Abra `http://localhost:5173`. Para acompanhar os logs, use `docker compose logs -f backend frontend realtime`.
No Windows, o frontend usa polling para recarregar alteracoes. Se o relay nao detectar uma alteracao de fonte, execute `docker compose restart realtime`.

### 4. Verificar os serviços

```bash
docker compose exec backend php artisan test
docker compose exec realtime npm test
docker compose exec frontend npm run build
```

### Encerrar ou reiniciar do zero

```bash
docker compose down
docker compose down -v
```

O segundo comando também remove o banco de desenvolvimento. `.env`, `backend/.env` e `frontend/.env` permanecem ignorados pelo Git.
## Executar sem Docker (opcional)

Para esse modo, instale no host:

- PHP **8.3** com as extensoes `pdo_pgsql`, `pgsql` e `pdo_sqlite` (esta ultima e usada pelos testes)
- Composer 2
- PostgreSQL em execucao na porta `5432`
- Node.js **20+** e npm

### 1. Criar o banco

Crie um banco PostgreSQL chamado `poll_wall` (ajuste o usuário e a senha conforme sua instalação):

```bash
createdb -U postgres poll_wall
```

Como alternativa, no `psql`:

```sql
CREATE DATABASE poll_wall;
```

### 2. Configurar e preparar o backend

Em um terminal:

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
```

No PowerShell, substitua o comando de cópia por:

```powershell
Copy-Item .env.example .env
```

Edite `backend/.env` com as credenciais do PostgreSQL. Os valores importantes para o ambiente local são:

```dotenv
APP_URL=http://localhost:8000
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=poll_wall
DB_USERNAME=postgres
DB_PASSWORD=
REALTIME_WEBHOOK_URL=http://localhost:8080/events/poll-updated
REALTIME_WEBHOOK_TOKEN=um-segredo-compartilhado-opcional
```

Crie as tabelas e o usuário de demonstração:

```bash
php artisan migrate --seed
```

O seed cria `demo@pollwall.test` com a senha `password`. A senha não é usada pela interface; ela existe somente para disponibilizar um usuário local ao Sanctum.

Emita um token para a interface executando:

```bash
php artisan tinker
```

No prompt do Tinker, execute:

```php
$user = App\Models\User::where('email', 'demo@pollwall.test')->firstOrFail();
$user->createToken('frontend')->plainTextToken;
```

Copie o valor retornado, pois ele só é exibido uma vez.

### 3. Configurar o relay WebSocket

Em um segundo terminal:

```bash
cd realtime
npm ci
cp .env.example .env
npm run dev
```

No PowerShell, use `Copy-Item .env.example .env`. Para o fluxo padrão, mantenha:

```dotenv
PORT=8080
ALLOWED_ORIGINS=http://localhost:5173
REALTIME_WEBHOOK_TOKEN=um-segredo-compartilhado-opcional
```

Se usar `REALTIME_WEBHOOK_TOKEN`, defina o mesmo valor nos arquivos `backend/.env` e `realtime/.env`. O Laravel o envia como `Authorization: Bearer` e o relay rejeita chamadas sem o segredo. O relay expõe `GET http://localhost:8080/health` para verificação rápida. Ele também possui limite de corpo, heartbeat e lista de origens permitidas. Em produção, restrinja `ALLOWED_ORIGINS`; `*` deve ser usado apenas em ambientes confiáveis.

### 4. Configurar e iniciar o frontend

Em um terceiro terminal:

```bash
cd frontend
npm ci
cp .env.example .env
```

No arquivo `frontend/.env`, informe o token criado no passo 2:

```dotenv
VITE_API_URL=http://localhost:8000/api
VITE_WS_URL=ws://localhost:8080
VITE_API_TOKEN=cole_o_token_sanctum_aqui
```

Inicie a interface:

```bash
npm run dev
```

Por fim, volte ao primeiro terminal (ou abra outro) para subir a API:

```bash
cd backend
php artisan serve
```

Abra `http://localhost:5173`. Crie uma enquete, abra a mesma enquete em outra aba e vote: ambas as abas devem refletir os totais atualizados imediatamente.

## Contrato de tempo real

O frontend abre uma conexão por enquete:

```text
ws://localhost:8080/?pollId=12
```

Ele também pode enviar uma assinatura explícita (o relay aceita os dois formatos):

```json
{ "type": "poll.subscribe", "pollId": 12 }
```

Após um voto, o Laravel faz um `POST` para o relay:

```http
POST /events/poll-updated
Content-Type: application/json

{
  "poll_id": 12,
  "poll": {
    "id": 12,
    "title": "Qual opção você prefere?",
    "results_version": 4,
    "options": [
      { "id": 31, "label": "Opção A", "votes_count": 4 }
    ]
  }
}
```

Os clientes inscritos recebem:

```json
{
  "type": "poll.updated",
  "pollId": 12,
  "payload": { "id": 12, "title": "Qual opção você prefere?", "results_version": 4, "options": [] },
  "poll": { "id": 12, "title": "Qual opção você prefere?", "results_version": 4, "options": [] }
}
```

`payload` é o campo canônico para clientes; `poll` permanece como alias de compatibilidade. `results_version` cresce a cada voto e faz o frontend ignorar um snapshot atrasado. O relay também aceita temporariamente o caminho legado `/events/vote` e as chaves camelCase (`pollId`/`payload`) para facilitar atualizações independentes dos serviços.

## API

Todas as rotas exigem o cabeçalho abaixo:

```http
Authorization: Bearer <VITE_API_TOKEN>
Accept: application/json
```

| Método | Rota | Finalidade |
| --- | --- | --- |
| `POST` | `/api/polls` | Cria uma enquete com 2 a 10 opções. |
| `GET` | `/api/polls/{poll}` | Consulta uma enquete e seus totais. |
| `POST` | `/api/polls/{poll}/vote` | Registra um voto na opção informada. |

Exemplo para criar uma enquete:

```json
{
  "title": "Qual linguagem você prefere?",
  "duration_minutes": 30,
  "options": [
    { "label": "PHP" },
    { "label": "JavaScript" }
  ]
}
```

As respostas são objetos JSON diretos, sem wrapper `data`.

Cada `POST` de voto acrescenta um registro. Como login e cadastro não fazem parte do escopo, o token de demonstração pode ser usado em mais de uma aba para demonstrar votos independentes e a atualização em tempo real.

## Verificações

```bash
cd realtime && npm test
cd backend && php artisan test
cd frontend && npm run build
```

O teste do relay inicia um servidor real, conecta um cliente WebSocket e confirma que o `POST /events/poll-updated` entrega o evento apenas ao assinante da enquete correspondente.


## Encerramento automático

Ao criar uma enquete, o responsável escolhe uma duração entre 5 minutos e 1 dia. A API grava o prazo em `closes_at`. Ao vencê-lo, ela recusa novos votos com HTTP 422, mesmo que alguém tente chamar o endpoint diretamente.

O serviço Docker `scheduler` executa o agendador Laravel, marca a enquete como encerrada, incrementa `results_version` e publica o retrato final pelo WebSocket. A tela mostra a contagem regressiva e desabilita as opções no instante final, sem F5. Os snapshots REST e WebSocket incluem `closes_at`, `closed_at` e `is_closed`.

Após atualizar o projeto, aplique a migration e recrie os serviços para iniciar o agendador:

```bash
docker compose up --build -d
docker compose exec backend php artisan migrate
```


## Prevenção de votos duplicados

Cada navegador recebe um identificador anônimo persistido em seu armazenamento local e o envia no cabeçalho \`X-Voter-Id\`. A API aceita somente um voto por **enquete + navegador**. Depois de votar, qualquer nova tentativa na mesma enquete retorna HTTP 422 e não altera o total.

O snapshot REST inclui \`voted_option_ids\` apenas para o navegador que o solicitou. O relay WebSocket continua transmitindo apenas o retrato público dos totais, sem revelar escolhas de outras pessoas. Na interface, todas as opções ficam desabilitadas após o voto único até a enquete encerrar.

> Como não há cadastro neste desafio, apagar o armazenamento do navegador ou usar uma janela anônima cria uma nova identidade local. Em produção, a garantia deve ser associada a uma conta autenticada.
