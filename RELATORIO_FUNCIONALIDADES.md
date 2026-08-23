# Relatório de funcionalidades — Mural de Enquetes

Este documento descreve o comportamento funcional do sistema, seus fluxos de uso e a comunicação que mantém os resultados atualizados.

## Visão geral e escopo

O Mural de Enquetes permite criar enquetes simples, compartilhá-las por código ou URL e votar em uma opção. Os resultados da enquete aberta são atualizados em tempo real para quem estiver visualizando o mesmo painel, sem necessidade de recarregar a página.

O projeto não possui login nem cadastro. Mesmo assim, a API exige um token Sanctum para todas as rotas. No ambiente local, esse token é emitido para um usuário de demonstração. Consulte o [Relatório de uso](RELATORIO_DE_USO.md) para gerar e configurar o token.

## Criação e acesso às enquetes

Na Home, o usuário pode criar uma enquete informando:

- título/pergunta;
- duração entre 5 minutos e 1 dia;
- de 2 a 10 opções.

Após a publicação, a aplicação apresenta o código numérico da enquete e navega para a URL no formato:

```text
http://localhost:5173/?poll={id}
```

Esse endereço pode ser aberto em outra aba ou navegador. A tela de detalhe exibe uma enquete por vez; quando há `?poll={id}` na URL, o formulário de criação e o campo para abrir por código não são exibidos.

## Votação e resultados em tempo real

Ao escolher uma opção, o frontend registra o voto na API Laravel. O voto é persistido no PostgreSQL e o backend publica um snapshot atualizado no relay WebSocket.

As pessoas que estão na tela daquela enquete recebem o evento `poll.updated` com o retrato completo dos resultados. A interface atualiza totais, percentuais e barras de resultado sem F5. O campo `results_version` cresce a cada voto e permite que o frontend descarte snapshots que chegarem fora de ordem.

A API também pode ser consumida diretamente:

| Método | Rota | Finalidade |
| --- | --- | --- |
| `GET` | `/api/polls` | Lista os resumos das enquetes para o Mural. |
| `POST` | `/api/polls` | Cria uma enquete. |
| `GET` | `/api/polls/{poll}` | Consulta uma enquete e seus totais. |
| `POST` | `/api/polls/{poll}/vote` | Registra um voto em uma opção da enquete. |

Todas as chamadas exigem:

```http
Authorization: Bearer <VITE_API_TOKEN>
Accept: application/json
```

As respostas são objetos JSON diretos, sem wrapper `data`.

Exemplo de criação:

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

## Voto único por navegador

Cada navegador recebe uma identidade anônima persistida no armazenamento local e a envia no cabeçalho `X-Voter-Id`. A regra de negócio permite somente um voto por combinação de **enquete + navegador**.

Depois de votar:

- a API recusa uma nova tentativa na mesma enquete com HTTP 422;
- o total de votos não é alterado pela tentativa recusada;
- todas as opções ficam desabilitadas no frontend;
- o snapshot REST expõe `voted_option_ids` apenas para o navegador que fez a consulta.

O WebSocket transmite somente os resultados públicos e não revela a escolha de outras pessoas.

> Como não há contas de usuário, abrir uma janela anônima, usar outro navegador ou apagar os dados do site cria uma nova identidade local. Em uma aplicação de produção, essa regra deve estar vinculada a uma conta autenticada.

## Encerramento automático

O criador define o prazo da enquete no momento da publicação. A API persiste esse prazo em `closes_at`.

O serviço `scheduler` executa uma verificação imediatamente ao iniciar e, depois, verifica enquetes vencidas a cada segundo. Quando uma enquete chega ao prazo:

1. ela é marcada como encerrada no banco;
2. `closed_at`, `is_closed` e a versão dos resultados são atualizados;
3. votos tardios são recusados pela API com HTTP 422;
4. o snapshot final é publicado pelo WebSocket;
5. a tela de detalhe desabilita as opções e o Mural muda o status para **ENCERRADA**.

A tela de detalhe também mostra uma contagem regressiva e bloqueia a interação no instante final, sem depender de atualização manual.

## Mural de enquetes na Home

Ao acessar `http://localhost:5173/` sem o parâmetro `?poll`, o Mural aparece antes do formulário de criação. Ele lista todas as enquetes já cadastradas com:

- código da enquete;
- título;
- estado **ABERTA** ou **ENCERRADA**;
- prazo restante para enquetes abertas;
- quantidade de votos para enquetes encerradas.

Clicar em um card navega para `http://localhost:5173/?poll={id}` e abre o painel correspondente.

### Atualização reduzida da Home

A Home combina WebSocket e REST de forma intencional:

| Mudança | Como a Home é atualizada |
| --- | --- |
| Criação de enquete | WebSocket imediato: o card é incluído como **ABERTA**. |
| Encerramento de enquete | WebSocket imediato: o card muda para **ENCERRADA**. |
| Quantidade de votos | REST: `GET /api/polls` na carga inicial, ao abrir/reconectar o socket e a cada 60 segundos. |

Não há botão de atualização manual nem cooldown. Eventos de voto não são enviados ao canal do Mural, e as opções da enquete não são expostas nele. Ao ocorrer criação ou encerramento durante uma conexão ou reconexão, a Home agenda uma reconciliação REST para não perder o estado atual.

Quando uma enquete está aberta, o texto `Termina em X minutos` é calculado a partir do prazo recebido pela API. Quando ela encerra, esse espaço passa a apresentar a quantidade de votos.

## Estados visuais da enquete

A interface ajuda a interpretar o resultado sem confundir voto próprio e vencedor:

- a opção escolhida pelo usuário permanece com borda azul e fundo leve quando não for a vencedora;
- depois do encerramento, apenas uma vencedora única recebe borda e fundo dourados;
- em caso de empate na maior porcentagem, nenhuma opção recebe o estilo dourado;
- as barras de resultado possuem animação quando um novo voto chega.

## Comunicação em tempo real

O relay Node.js mantém dois tipos de assinatura WebSocket.

| Tela | Conexão | Eventos recebidos |
| --- | --- | --- |
| Detalhe da enquete | `ws://localhost:8080/?pollId=12` | Snapshots completos `poll.updated`, incluindo votos e encerramento. |
| Home / Mural | `ws://localhost:8080/?channel=poll-list` | Apenas eventos resumidos de ciclo de vida: `created` e `closed`. |

Também é possível assinar por mensagem depois de conectar:

```json
{ "type": "poll.subscribe", "pollId": 12 }
```

```json
{ "type": "poll.list.subscribe" }
```

O Laravel envia o snapshot ao relay por `POST /events/poll-updated`:

```json
{
  "poll_id": 12,
  "change_type": "updated",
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

Os tipos de ciclo de vida têm os seguintes efeitos:

- `updated`: atualiza somente as pessoas inscritas naquela enquete; representa voto ou atualização normal.
- `created`: entrega o resumo da nova enquete ao Mural, com estado **ABERTA**.
- `closed`: entrega o resumo final ao Mural, com estado **ENCERRADA**.

Exemplo de evento que o Mural recebe:

```json
{
  "type": "poll.list.changed",
  "action": "closed",
  "pollId": 12,
  "payload": {
    "id": 12,
    "title": "Qual opção você prefere?",
    "votes_count": 4,
    "closes_at": "2030-01-01T12:00:00.000Z",
    "closed_at": "2030-01-01T12:00:00.000Z",
    "is_closed": true
  }
}
```

Para facilitar atualizações independentes dos serviços, o relay aceita temporariamente o caminho legado `/events/vote`, as chaves camelCase `pollId` e `payload`, e mantém `poll` como alias de compatibilidade na saída.

## Limitações conhecidas

- Não há cadastro nem autenticação de usuário final.
- A garantia de voto único está ligada ao navegador, não a uma identidade verificável.
- A Home não recebe cada voto em tempo real; seus totais são reconciliados pela API a cada minuto.
- O relay mantém assinaturas em memória, adequado ao ambiente atual com uma instância. Uma arquitetura com várias réplicas exigiria um mecanismo compartilhado de publicação e presença.

## Documentação relacionada

- [README](README.md): visão geral técnica e inicialização com Docker.
- [Relatório de uso](RELATORIO_DE_USO.md): preparação da máquina e roteiro de operação.
- [Relatório de testes automatizados](RELATORIO_TESTES_AUTOMATIZADOS.md): cobertura automatizada e comandos de validação.
