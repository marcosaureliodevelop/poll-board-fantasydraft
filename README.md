# Mural de Enquetes

Aplicação full stack para criar enquetes simples e acompanhar os votos em tempo real. Cada voto é persistido no PostgreSQL pelo Laravel e publicado pelo relay WebSocket para as pessoas que estejam visualizando aquela enquete, sem recarregar a página.

## Documentação complementar

- [Relatório de funcionalidades](RELATORIO_FUNCIONALIDADES.md): descreve os fluxos de criação, voto, encerramento, Mural e atualização em tempo real.
- [Relatório de uso](RELATORIO_DE_USO.md): reúne os requisitos da máquina, a preparação do ambiente e o roteiro de uso.
- [Relatório de testes automatizados](RELATORIO_TESTES_AUTOMATIZADOS.md): detalha as ferramentas, cenários críticos e comandos de validação.

## Stack

- **API:** Laravel 11 / PHP 8.3
- **Banco:** PostgreSQL
- **Interface:** React 18 com Vite
- **Tempo real:** Node.js com `ws`
- **Autorização da API:** Laravel Sanctum

Não há tela de login/cadastro porque ela está fora do escopo. Ainda assim, todas as rotas da API estão protegidas por `auth:sanctum`; para o desenvolvimento local, este README mostra como emitir um token para o usuário de demonstração.

## Arquitetura

```text
React (http://localhost:5173)
  ├─ REST + Bearer token ─────────────────────────────► Laravel (http://localhost:8000/api)
  │                                                       └─ PostgreSQL
  ├─ WebSocket ?pollId=<id> (detalhe) ────────────────► Node/ws (ws://localhost:8080)
  └─ WebSocket ?channel=poll-list (Mural reduzido) ──► Node/ws
                                                          ▲
                                                          └─ POST /events/poll-updated após criação, voto ou encerramento
```

O desenho dos canais, o contrato de eventos e o que cada tela recebe estão no [Relatório de funcionalidades](RELATORIO_FUNCIONALIDADES.md).

## Estrutura

```text
backend/   API Laravel, migrations, modelos e regras de votação
frontend/  Interface React organizada em componentes, hooks e CSS Modules
realtime/  Relay HTTP + WebSocket Node.js, configuração e testes do contrato
```

## Pré-requisitos

- Docker Desktop com Docker Compose v2.

As imagens fornecem PHP 8.3, PostgreSQL 16, Node.js 20, Composer e as extensões necessárias; não é preciso instalar essa stack no host.

## Executar com Docker

A composição cria os serviços `postgres`, `backend`, `frontend`, `realtime` e `scheduler`. Os fontes são montados como volumes para desenvolvimento, enquanto dependências e dados do PostgreSQL ficam em volumes nomeados.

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

Para acompanhar os logs, use:

```bash
docker compose logs -f backend frontend realtime scheduler
```

No Windows, o frontend e o relay usam polling para detectar alterações nos volumes do Docker Desktop. O relay roda com `nodemon --legacy-watch`; se você acabou de atualizar uma instalação que já estava em execução, execute `docker compose restart realtime` uma vez para carregar essa configuração.

### 4. Validar os serviços

```bash
docker compose exec backend php artisan test
docker compose exec realtime npm test
docker compose exec frontend npm test -- --runInBand
docker compose exec frontend npm run build
```

Abra `http://localhost:5173` para utilizar a aplicação. O passo a passo de uso está no [Relatório de uso](RELATORIO_DE_USO.md), e a finalidade de cada teste está no [Relatório de testes automatizados](RELATORIO_TESTES_AUTOMATIZADOS.md).

## Minhas decisões técnicas

### 1. Monorepo para os três serviços

Mantive backend, frontend e relay Realtime no mesmo repositório para tornar o desafio simples de executar, revisar e evoluir. Essa escolha também deixa explícitos os contratos entre os serviços e permite que o Docker Compose inicialize o ambiente completo com um único comando.

### 2. Docker Desktop com WSL 2

Usei containers para padronizar PHP 8.3, PostgreSQL, Node.js e Composer, sem depender da versão disponível no XAMPP ou de instalações locais diferentes. O Docker Desktop com backend WSL 2 oferece um ambiente reproduzível para desenvolvimento e avaliação.

### 3. Separação de responsabilidades, sem abstração excessiva

No frontend, a interface foi dividida em componentes, hooks e CSS Modules. No backend, regras de domínio, persistência, validação e comunicação com o relay estão separadas por responsabilidade.

No relay, mantive uma estrutura deliberadamente enxuta: `server.js` concentra o ciclo de vida do servidor e o estado compartilhado das conexões, enquanto `config.js` e `poll-event.js` isolam configuração e protocolo. Para o tamanho atual do serviço, isso evita fragmentar os registros em memória de assinaturas ou alterar involuntariamente o contrato entre Laravel, Home e tela de detalhe. Uma modularização futura deve preservar uma única instância desse estado.

### 4. Autorização mesmo sem tela de login

Login e cadastro não fazem parte do escopo, mas as rotas da API continuam protegidas por Sanctum. Um usuário de demonstração gera um token pessoal usado pelo frontend local; assim, o requisito de proteção das rotas não é sacrificado pela simplificação do desafio.

### 5. Voto único por navegador como solução compatível com o escopo

Como não há contas de usuário, adotei uma identidade anônima persistida no navegador para limitar a um voto por enquete. A regra é aplicada no backend e refletida no frontend, que desabilita as opções depois do voto. É uma solução adequada à demonstração; em produção, a identidade deve ser vinculada a uma conta autenticada.

### 6. Atualização em tempo real proporcional a cada tela

A tela de detalhe recebe os resultados completos pelo WebSocket imediatamente após cada mudança. Já o Mural usa um canal reduzido: recebe apenas criação e encerramento em tempo real e reconcilia os totais de votos via REST a cada minuto. Essa divisão preserva a experiência imediata onde ela é mais importante, sem distribuir cada voto para todos os cards da Home.

## Tempo de desenvolvimento

**Total estimado: 10h30**

- Quinta: aproximadamente 2h30
- Sexta: aproximadamente 4h
- Sábado: aproximadamente 3h
- Domingo (dia da entrega): aproximadamente 1h

> **Importante:** utilizei Inteligência Artificial integrada à IDE durante todo o processo de desenvolvimento como ferramenta de produtividade.

## Principal desafio

A comunicação em tempo real entre frontend, backend e relay WebSocket foi a parte mais desafiadora. Ela exigiu compreender o fluxo de publicação, assinatura, atualização de estado e compatibilidade entre os três serviços.
