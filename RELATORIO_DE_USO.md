# Relatório de uso — poll-board-fantasydraft

Este guia reúne apenas o necessário para preparar, iniciar e usar o sistema. Para detalhes técnicos, consulte o [README](README.md); para as regras e comportamentos do produto, consulte o [Relatório de funcionalidades](RELATORIO_FUNCIONALIDADES.md); para testes, consulte o [Relatório de testes automatizados](RELATORIO_TESTES_AUTOMATIZADOS.md).

## 1. Pré-requisitos

- Docker Desktop com Docker Compose v2.
- Navegador moderno, como Chrome, Edge ou Firefox.
- Acesso à internet na primeira execução, para baixar imagens e dependências.

Com o fluxo por Docker, não é necessário instalar PHP, Composer, Node.js, npm ou PostgreSQL separadamente. Antes de iniciar, confirme que as portas 5173, 8000 e 8080 estão disponíveis.

## 2. Preparar o projeto

Abra um terminal na pasta raiz do repositório:

```powershell
cd poll-board-fantasydraft
```

Crie os arquivos locais de configuração:

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

No arquivo `.env`, defina valores próprios para `POSTGRES_PASSWORD` e `REALTIME_WEBHOOK_TOKEN`. Não envie esses valores ao Git.

## 3. Iniciar o sistema

Na raiz de `poll-board-fantasydraft`, execute:

```bash
docker compose up --build -d
docker compose ps
```

Na primeira execução, a construção pode levar alguns minutos. Continue quando os serviços estiverem em execução.

## 4. Preparar o banco e o acesso à interface

Gere a chave do Laravel e crie as tabelas com o usuário de demonstração:

```bash
docker compose exec backend php artisan key:generate
docker compose exec backend php artisan migrate --seed
```

Abra o Tinker:

```bash
docker compose exec backend php artisan tinker
```

Execute as linhas abaixo e copie o token retornado:

```php
$user = App\Models\User::where('email', 'demo@pollwall.test')->firstOrFail();
$user->createToken('frontend')->plainTextToken;
```

Saia do Tinker com `exit`. Em `frontend/.env`, preencha `VITE_API_TOKEN` com o token copiado e reinicie a interface:

```bash
docker compose restart frontend
```

## 5. Criar e abrir uma enquete

1. Acesse http://localhost:5173.
2. Preencha a pergunta, escolha a duração e informe pelo menos duas opções. É possível adicionar até dez opções.
3. Clique em **Publicar enquete**.
4. A aplicação mostra o código da enquete e atualiza a URL para `?poll={id}`. Compartilhe o código ou a URL para que outra pessoa abra a mesma enquete.
5. Para abrir uma enquete existente pela Home, informe o código no campo **Código da enquete** e clique em **Abrir**.

## 6. Votar e acompanhar o resultado

1. Abra uma enquete pela URL `?poll={id}` e escolha uma opção para registrar o voto.
2. Cada navegador pode votar apenas uma vez em cada enquete; depois do voto, as opções ficam desabilitadas.
3. Abra a mesma URL em outra aba ou navegador para acompanhar totais e percentuais mudarem sem recarregar a página.
4. Consulte o indicador no topo da tela para verificar o estado da conexão em tempo real.

Para as regras do voto único e os estados visuais da enquete, consulte o [Relatório de funcionalidades](RELATORIO_FUNCIONALIDADES.md).

## 7. Acompanhar o encerramento automático

Ao criar a enquete, selecione a duração desejada. A tela mostra a contagem regressiva; quando o prazo termina, a enquete passa para o estado **ENCERRADA** e as opções deixam de aceitar votos.

Nenhuma ação adicional é necessária durante o uso normal. O comportamento completo do encerramento está descrito no [Relatório de funcionalidades](RELATORIO_FUNCIONALIDADES.md).

## 8. Usar o Mural de enquetes

Acesse http://localhost:5173/ sem o parâmetro `?poll` para visualizar o Mural antes do formulário de criação.

Cada card apresenta código, título, estado, prazo restante ou quantidade de votos. Clique em um card para abrir a enquete correspondente.

A lista é atualizada automaticamente: novas enquetes e encerramentos aparecem imediatamente, enquanto os totais de votos são confirmados periodicamente. Não existe botão de atualização manual.

## 9. Operação e solução de problemas

### Comandos úteis

Acompanhar os logs:

```bash
docker compose logs -f
```

Parar os serviços e manter os dados:

```bash
docker compose down
```

Parar os serviços e remover também banco e volumes de dependências:

```bash
docker compose down -v
```

> **Atenção:** `docker compose down -v` remove os dados das enquetes.

### Problemas comuns

| Situação | Ação sugerida |
| --- | --- |
| A interface mostra erro 401 | Gere um novo token no Tinker, atualize `VITE_API_TOKEN` em `frontend/.env` e execute `docker compose restart frontend`. |
| O Mural não atualiza após criação ou encerramento | Consulte os logs e execute `docker compose restart realtime` para recarregar a configuração. |
| Uma porta já está em uso | Libere a porta 5173, 8000 ou 8080 e execute `docker compose up -d` novamente. |
| O banco está inconsistente no desenvolvimento | Execute `docker compose down -v` e repita as etapas 3 e 4. |
| O backend não inicia | Execute `docker compose logs backend` e confirme com `docker compose ps` que o PostgreSQL está saudável. |

Para validar o projeto após uma alteração, use os comandos descritos no [Relatório de testes automatizados](RELATORIO_TESTES_AUTOMATIZADOS.md).
