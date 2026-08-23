# Relatório de testes automatizados

## Resumo executivo

O projeto possui testes automatizados para a API Laravel, o relay WebSocket e componentes críticos da interface React. Eles validam autenticação, criação e votação de enquetes, CORS, contrato de integração com o relay, entrega de eventos em tempo real e comportamentos essenciais do formulário e do cartão de resultados.

| Camada | Ferramenta | Tipo de validação |
| --- | --- | --- |
| Backend Laravel | PHPUnit 11, executado por php artisan test | Testes de funcionalidade da API |
| Relay WebSocket | node:test e node:assert/strict | Testes unitários e de integração real |
| Frontend React | Jest, React Testing Library e user-event | Testes de componentes e interação |
| Frontend React | Vite build | Verificação de compilação e dependências |

## Documentação relacionada

- [README](README.md): arquitetura, stack, decisões técnicas e inicialização com Docker.
- [Relatório de uso](RELATORIO_DE_USO.md): preparação do ambiente e operação manual do sistema.
- [Relatório de funcionalidades](RELATORIO_FUNCIONALIDADES.md): comportamento esperado dos fluxos cobertos pelos testes.

## Ferramentas utilizadas

### Backend: PHPUnit com recursos de teste do Laravel

A suíte do backend é executada por PHPUnit 11 através do comando php artisan test. Ela usa o ambiente testing configurado em backend/phpunit.xml.

O banco de teste é SQLite em memória. Cada teste de API usa RefreshDatabase, o que recria o estado necessário e evita que dados de uma execução contaminem outra. Assim, os testes não alteram o PostgreSQL usado pela aplicação Docker.

O Laravel também fornece recursos importantes para a suíte:

- Sanctum::actingAs e tokens pessoais para validar rotas protegidas.
- Métodos getJson e postJson para testar as respostas HTTP reais.
- Http::fake para simular a chamada do Laravel ao relay, sem depender da rede.
- Asserções de banco para confirmar persistência e totais.

Arquivos principais:

- backend/tests/Feature/PollApiTest.php
- backend/tests/Feature/CorsTest.php
- backend/tests/Feature/ClosingScheduleTest.php
- backend/phpunit.xml

### Relay: runner nativo de testes do Node.js

O relay usa o módulo nativo node:test, com node:assert/strict. Não há dependência de framework externo de testes.

Os testes de integração iniciam uma instância real do relay Node.js, abrem um cliente WebSocket real com ws e enviam uma requisição HTTP ao webhook. Isso valida protocolo, autenticação e entrega de evento de ponta a ponta dentro do relay.

Arquivos principais:

- realtime/test/poll-event.test.js
- realtime/test/server.integration.test.js

### Frontend: Jest com React Testing Library

O frontend usa Jest 29, ambiente jsdom, Babel e React Testing Library. A biblioteca user-event simula interações de usuário como digitação e clique.

A configuração está em frontend/jest.config.cjs e frontend/babel.config.cjs. O arquivo frontend/src/setupTests.js carrega os matchers de acessibilidade e DOM do pacote jest-dom. CSS Modules são resolvidos com identity-obj-proxy, permitindo renderizar os componentes sem depender do bundler Vite.

Arquivos principais:

- frontend/src/App.test.jsx
- frontend/src/components/CreatePollForm/CreatePollForm.test.jsx
- frontend/src/components/PollCard/PollCard.test.jsx
- frontend/src/components/PollList/PollList.test.jsx
- frontend/src/hooks/usePollList.test.jsx
- frontend/src/hooks/usePollListSocket.test.jsx

### Frontend: verificação automatizada complementar de build

O comando npm run build executa o Vite. Ele confirma que o código React pode ser transformado e empacotado sem erros de importação ou sintaxe.

O build complementa, mas não substitui, os testes Jest: ele não verifica comportamento de usuário nem estado do componente.

## Cenários críticos cobertos

| Cenário | Camada e ferramenta | Risco evitado |
| --- | --- | --- |
| Rotas de enquete sem token retornam 401 | PHPUnit/Laravel | Exposição de criação, leitura e voto sem Sanctum |
| Criação autenticada retorna JSON direto, persiste opções e publica `created` | PHPUnit/Laravel com Http::fake | Criação parcial ou nova enquete ausente do Mural em tempo real |
| Consulta retorna totais atuais de cada opção | PHPUnit/Laravel | Resultado incorreto ao abrir uma enquete existente |
| Listagem autenticada retorna título, estado e total de votos | PHPUnit/Laravel | Mural inicial incompleto, dados sem proteção ou contrato REST incorreto |
| Cada voto é persistido e incrementa results_version | PHPUnit/Laravel | Perda de votos e snapshots de resultado inconsistentes |
| Voto não aceita opção de outra enquete | PHPUnit/Laravel | Violação de integridade entre enquetes |
| Voto envia snapshot `updated` completo, versionado e autenticado ao relay | PHPUnit/Laravel com Http::fake | Quebra do contrato da tela de detalhe ou votos indevidamente enviados ao Mural |
| Preflight CORS permite a origem do frontend | PHPUnit/Laravel | Bloqueio do navegador antes do POST da enquete |
| Job de encerramento é agendado a cada segundo | PHPUnit/Laravel | Mural permanecer aberto por até um minuto depois do prazo |
| IDs, tipo de ciclo de vida e inscrições do Mural são validados | node:test | Assinaturas inválidas ou eventos destinados a canal incorreto |
| Payload Laravel e formato camelCase de compatibilidade são normalizados | node:test | Incompatibilidade entre versões dos serviços |
| Webhook sem segredo retorna 401 | Integração Node.js | Publicação não autorizada no relay |
| Evento é entregue apenas aos inscritos na enquete correta | Integração Node.js + ws | Vazamento de resultados entre enquetes |
| Mural recebe apenas resumos `created` e `closed`, nunca votos | Integração Node.js + ws | Fan-out de votos, exposição das opções ou status atrasado na Home |
| Formulário impede publicação sem pergunta | Jest + React Testing Library | Requisição inválida e feedback ausente na interface |
| Formulário remove espaços, envia duas opções válidas e limpa os campos | Jest + React Testing Library + user-event | Dados inconsistentes e reaproveitamento indevido do formulário |
| Cartão calcula percentuais, destaca o voto próprio, marca uma vencedora única e não aplica dourado em empate | Jest + React Testing Library + user-event | Voto na opção errada, escolha sem feedback ou vencedora não identificada |
| Lista mostra prazo restante, estados e totais, explica a atualização automática e seleciona a enquete clicada | Jest + React Testing Library + user-event | Navegação para enquete incorreta, resumo visual incompleto ou retorno do botão manual |
| Home ativa o canal reduzido do Mural e URL com `?poll=id` o desativa | Jest + React Testing Library | Assinatura WebSocket na tela errada ou controles da home disputando espaço com a votação |
| Home consulta votos automaticamente a cada minuto, preserva criação/encerramento do WebSocket e reconcilia imediatamente a conexão | Jest + React Testing Library | Totais desatualizados, atualização manual indevida ou evento de ciclo de vida perdido durante conexão/reconexão |

## Quando executar os testes

### Antes de enviar alterações

Execute os comandos abaixo após modificar backend, relay, frontend ou dependências:

    docker compose exec backend php artisan test
    docker compose exec realtime npm test
    docker compose exec frontend npm test -- --runInBand
    docker compose exec frontend npm run build

### Durante correções críticas

Use a suíte correspondente sempre que alterar:

- autenticação Sanctum, rotas ou validações da API;
- cálculo de votos, versões de resultado ou migrations;
- configuração de CORS;
- formato do webhook e autenticação compartilhada;
- assinatura WebSocket e distribuição por `pollId` e pelo canal reduzido do Mural;
- formulário de criação, cálculo de percentuais ou acionamento de voto;
- dependências PHP ou Node.js.

### Em integração contínua

Esses comandos podem ser inseridos em uma pipeline de CI. O backend não exige PostgreSQL para os testes atuais, pois usa SQLite em memória. O relay abre uma porta local temporária durante seu teste de integração; a pipeline deve permitir o uso dessa porta.

## Cobertura não automatizada

Os itens abaixo ainda dependem de teste manual ou de expansão da suíte:

| Lacuna | Por que importa | Recomendação |
| --- | --- | --- |
| Integração completa do App e dos hooks usePoll, usePollSocket e usePollListSocket | A suíte agora cobre abertura/reconexão do canal do Mural e a fila de reconciliação; ainda não cobre o detalhe e snapshots atrasados em conjunto | Adicionar testes de App com fetch e WebSocket simulados para os demais fluxos |
| Fluxo completo no navegador | Confirma formulário, token, URL com poll, reconexão e atualização visual entre navegadores | Adicionar Playwright ou Cypress |
| Cadeia completa Laravel para relay para navegador | Os testes atuais validam as partes, mas não os três serviços juntos | Criar teste end-to-end com Docker e navegador |
| Votos simultâneos no PostgreSQL | Garante comportamento sob concorrência real | Criar teste de integração com múltiplas requisições paralelas |
| Indisponibilidade e recuperação do relay | Verifica timeout, reconexão e atualização posterior | Simular queda do relay e reconexão do cliente |
| Acesso por outro dispositivo da rede | Confirma CORS, URLs Vite e WebSocket fora de localhost | Criar perfil Docker de teste para rede local |
| Inicialização limpa com Docker | Confirma migrations, seed, token e variáveis em uma instalação nova | Executar teste smoke em ambiente descartável |

## Limitações e interpretação dos resultados

Um teste aprovado indica que o cenário exercitado funciona nas condições descritas. Ele não prova, sozinho, a experiência completa em um navegador real nem o comportamento sob carga.

A validação manual dos fluxos está no [Relatório de uso](RELATORIO_DE_USO.md). As regras funcionais esperadas estão no [Relatório de funcionalidades](RELATORIO_FUNCIONALIDADES.md).

## Resultado esperado atual

A execução atual contém 15 testes de funcionalidade no Laravel, 8 testes no relay e 17 testes Jest no frontend. O build do frontend deve concluir sem erros.