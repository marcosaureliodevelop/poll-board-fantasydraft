# Relatório de instalação e uso — Poll Board

Este documento explica o que deve estar instalado no computador, como iniciar o ambiente local e como usar o mural de enquetes.

## 1. O que instalar na máquina

### Obrigatório

- Docker Desktop para Windows, com Docker Compose v2. Durante a instalação, habilite o backend WSL 2 ou a virtualização solicitada pelo Docker.
- Um navegador moderno, como Edge, Chrome ou Firefox.
- Acesso à internet na primeira execução, para baixar as imagens e dependências.

### Recomendado

- Git, caso o projeto seja clonado de um repositório.
- Um editor como Visual Studio Code.

### Não é necessário instalar

Com o fluxo recomendado por Docker, não é preciso instalar PHP, XAMPP, Composer, Node.js, npm ou PostgreSQL diretamente no Windows. Os containers fornecem PHP 8.3, PostgreSQL 16, Node.js 20, Composer e as extensões do PHP.

Antes de iniciar, confirme que as portas 5173, 8000 e 8080 não estão ocupadas por outros programas.

## 2. Preparar o projeto

Abra o PowerShell na raiz do projeto:

    cd C:\Users\aurli\projects\portfolio\poll-board-fantasydraft

Crie os arquivos locais de configuração:

    Copy-Item .env.example .env
    Copy-Item backend/.env.example backend/.env
    Copy-Item frontend/.env.example frontend/.env

Abra o arquivo .env recém-criado e troque, pelo menos, os valores de POSTGRES_PASSWORD e REALTIME_WEBHOOK_TOKEN. Use valores locais próprios e não os envie ao Git.

O arquivo backend/.env receberá a chave da aplicação no passo de inicialização. O arquivo frontend/.env receberá o token de acesso da API mais adiante.

## 3. Subir os servidores

Inicie todos os serviços:

    docker compose up --build -d
    docker compose ps

Na primeira vez, a construção pode levar alguns minutos. O comando sobe cinco serviços:

| Serviço | Endereço | Função |
| --- | --- | --- |
| frontend | http://localhost:5173 | Interface React usada no navegador |
| backend | http://localhost:8000 | API Laravel |
| realtime | ws://localhost:8080 | Relay WebSocket dos votos em tempo real |
| postgres | interno ao Docker | Banco de dados PostgreSQL |

O relay também responde em http://localhost:8080/health.

## 4. Inicializar banco e acesso à API

Depois de o backend aparecer como em execução, gere a chave do Laravel e prepare o banco:

    docker compose exec backend php artisan key:generate
    docker compose exec backend php artisan migrate --seed

O seed cria o usuário de demonstração demo@pollwall.test. Não há tela de login; o usuário serve somente para criar um token Sanctum que a interface usa.

Abra o Tinker:

    docker compose exec backend php artisan tinker

Execute as duas linhas abaixo e copie o token retornado:

    $user = App\Models\User::where('email', 'demo@pollwall.test')->firstOrFail();
    $user->createToken('frontend')->plainTextToken;

Digite exit para sair do Tinker. Em frontend/.env, preencha a variável VITE_API_TOKEN com o token copiado. Em seguida, reinicie o frontend para que o Vite leia a nova variável:

    docker compose restart frontend

## 5. Como usar o mural

1. Acesse http://localhost:5173.
2. Na lateral, preencha a pergunta e pelo menos duas opções. É possível adicionar opções até o limite de dez.
3. Clique em Publicar enquete.
4. A enquete criada exibe o Código #id e atualiza a URL para ?poll=id. Compartilhe esse código ou essa URL para que outra pessoa abra a mesma enquete.
5. Para abrir uma enquete existente, informe o código no campo Código da enquete e clique em Abrir.
6. Clique em uma opção para registrar um voto. Cada navegador pode votar uma única vez em cada enquete; depois disso, todas as opções ficam desabilitadas nessa tela.
7. Abra a mesma URL em uma segunda aba ou navegador e vote. Os totais, percentuais e a quantidade de votos devem mudar imediatamente nas duas telas, sem recarregar a página.

A interface acompanha apenas uma enquete por vez. O indicador de conexão no topo informa se o WebSocket está conectado.

## 6. Comandos úteis

Acompanhar logs de todos os serviços:

    docker compose logs -f backend frontend realtime scheduler

Executar os testes:

    docker compose exec backend php artisan test
    docker compose exec realtime npm test
    docker compose exec frontend npm run build

Parar os serviços, mantendo os dados do banco:

    docker compose down

Parar e apagar também o banco e os volumes de dependências:

    docker compose down -v

O último comando é destrutivo para os dados locais das enquetes.

## 7. Problemas comuns

| Sintoma | Ação sugerida |
| --- | --- |
| A interface mostra erro 401 | Gere um novo token no Tinker, atualize VITE_API_TOKEN em frontend/.env e execute docker compose restart frontend. |
| O Mural não atualiza após criação ou encerramento | Consulte os logs do relay. O serviço usa polling com nodemon no Docker Desktop/Windows; após atualizar o projeto, execute `docker compose restart realtime` uma vez para carregar a nova configuração. |
| A porta já está em uso | Feche o processo que usa a porta 5173, 8000 ou 8080 e execute docker compose up -d novamente. |
| O banco está inconsistente no desenvolvimento | Use docker compose down -v e refaça os passos das seções 3 e 4. |
| O backend não inicia | Execute docker compose logs backend e confirme que docker compose ps mostra o PostgreSQL saudável. |

## 8. Uso sem Docker

O projeto também pode ser iniciado diretamente no Windows, mas exige PHP 8.3 com pdo_pgsql, pgsql e pdo_sqlite, Composer 2, PostgreSQL e Node.js 20 ou superior. O passo a passo completo desse modo alternativo permanece no README.md.


## Encerramento automático de enquetes

Na criação, selecione a duração desejada. A tela exibe a contagem regressiva; no término, os botões ficam desabilitados e a enquete passa para o estado **ENCERRADA**.

O Laravel também valida o prazo no servidor e não aceita votos tardios. Ao iniciar, o serviço `scheduler` executa uma verificação imediata; depois verifica prazos a cada segundo, confirma o encerramento no banco e envia o estado final pelo WebSocket para as demais abas. Assim, o Mural troca para **ENCERRADA** no próximo ciclo de um segundo. Depois desta atualização, execute:

    docker compose up --build -d
    docker compose exec backend php artisan migrate

Para acompanhar esse serviço:

    docker compose logs -f scheduler


## Votos duplicados

Cada navegador possui uma identidade anônima local. Depois de votar em uma opção, todas as opções da enquete ficam desabilitadas nessa tela e uma nova tentativa de voto é recusada pela API.

Abra uma janela anônima ou use outro navegador para simular outra pessoa: ela receberá uma identidade diferente e poderá votar normalmente. Apagar os dados do site também cria uma nova identidade, pois o projeto não possui login/cadastro.

## 9. Tela inicial: Mural com atualização reduzida

1. Acesse `http://localhost:5173/` sem `?poll` na URL. O Mural é exibido antes do formulário de criação.
2. A tela mostra todas as enquetes já criadas, com título, estado **ABERTA** ou **ENCERRADA**, quantidade de votos e o prazo restante para encerrar.
3. A Home abre o canal WebSocket `poll-list`, usado somente para ciclo de vida: uma nova enquete aparece como **ABERTA** imediatamente e uma enquete que venceu o prazo muda para **ENCERRADA** no próximo ciclo do scheduler, de um segundo, sem recarregar a página. Ao abrir ou reconectar o socket, a lista também faz uma reconciliação REST imediata para não perder eventos emitidos durante a conexão.
4. Votos não são enviados pelo WebSocket da Home. Enquanto essa tela estiver aberta, o navegador faz `GET /api/polls` automaticamente a cada minuto para atualizar a quantidade de votos das enquetes abertas.
5. Não existe botão **Atualizar lista**, contador de cooldown ou atualização manual. Se uma enquete encerrar entre duas consultas REST, o status muda na hora e o total final é confirmado no próximo ciclo de um minuto.
6. O prazo `Termina em X minutos` é recalculado após cada sincronização REST e após eventos de criação ou encerramento. Em enquetes encerradas, esse espaço mostra a quantidade de votos.
7. Clique em uma enquete da lista para abrir `http://localhost:5173/?poll={id}`. Nessa tela, o formulário e o campo de código ficam ocultos; somente o painel da enquete permanece visível e recebe votos em tempo real. A opção votada que não vencer fica com borda e fundo azuis suaves; ao encerrar, somente uma vencedora única recebe borda e fundo dourados. Em caso de empate, nenhuma opção recebe o estilo dourado.