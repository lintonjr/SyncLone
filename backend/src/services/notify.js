const { v4: uuidv4 } = require('uuid');

/**
 * Quantas notificações cada pessoa guarda.
 *
 * A leitura mostra 50, então 100 nunca perde nada que a tela mostraria — e
 * limita a tabela a `usuários × 100` de forma determinística. Medido antes do
 * teto: 1.534 linhas para 51 pessoas, com 98,8% nunca lidas. Não é caixa de
 * entrada, é mural de avisos; o que importa não é a idade, é quantas cabem.
 */
const TETO_POR_USUARIO = 100;

/**
 * Grava notificações para os jogadores de um evento.
 *
 * Só jogadores com conta recebem: convidados avulsos (`user_id` NULL) existem
 * apenas dentro do evento e não têm caixa de entrada. Recebe o handle de conexão
 * (`db` ou uma transação) para que a notificação nasça e morra junto com a
 * mudança que a gerou — avisar sobre uma rodada que deu rollback seria pior do
 * que não avisar.
 *
 * Guarda o **código** e os parâmetros, nunca a frase montada: quem decide o
 * idioma é a tela de quem lê, não o servidor no instante em que escreveu. A
 * coluna `message` fica nula aqui — ela só existe para as linhas antigas.
 */
async function notifyUsers(conn, userIds, code, params = null) {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return;

  const serial = params ? JSON.stringify(params) : null;
  const values = unique.map(() => '(?, ?, ?, ?)').join(', ');
  const valores = unique.flatMap((userId) => [uuidv4(), userId, code, serial]);
  await conn.run(
    `INSERT INTO notifications (id, user_id, code, params) VALUES ${values}`,
    valores
  );

  await aparar(conn, unique);
}

/**
 * Descarta o que passou do teto, por pessoa.
 *
 * Na mesma transação da escrita de propósito: um expurgo em outro lugar — cron,
 * rotina de manutenção — seria mais uma peça para existir, configurar e
 * esquecer. Aqui o crescimento é limitado no instante em que acontece.
 *
 * Uma consulta, e não um laço. Antes eram duas por pessoa — achar o corte e
 * apagar daí para trás —, o que num evento de 64 jogadores dava até 128 idas ao
 * banco em série, com a linha do evento travada durante todas elas (a rota que
 * cria rodada trava o evento primeiro, desde o conserto do impasse). As consultas
 * eram rápidas; o custo era a viagem.
 *
 * E o laço tinha um defeito além da lentidão: ele apagava com
 * `created_at <= corte`, e `created_at` é `datetime(3)`. Vários avisos nascem da
 * MESMA ação e dividem o milissegundo — e aí o `<=` levava todos os empatados
 * junto. Medido: pessoa com 100 avisos no mesmo instante mais 10 novos ficava
 * com 11, não com 100.
 *
 * `ORDER BY created_at DESC, id DESC` torna a ordem total: com empate no
 * milissegundo, o desempate é arbitrário mas determinado, e sobram exatamente
 * `TETO_POR_USUARIO`.
 *
 * A tabela derivada não é enfeite: o MySQL recusa apagar de uma tabela que
 * aparece direto na subconsulta, e envolvê-la num `SELECT` à parte a materializa.
 */
async function aparar(conn, userIds) {
  const marcadores = userIds.map(() => '?').join(',');
  await conn.run(
    `DELETE FROM notifications
      WHERE id IN (
        SELECT id FROM (
          SELECT id,
                 ROW_NUMBER() OVER (PARTITION BY user_id
                                    ORDER BY created_at DESC, id DESC) AS pos
            FROM notifications
           WHERE user_id IN (${marcadores})
        ) AS ordenadas
       WHERE pos > ?
      )`,
    [...userIds, TETO_POR_USUARIO]
  );
}

/**
 * Todos os donos da plataforma.
 *
 * Plural porque um admin pode promover outro: o aviso de um pedido novo vai para
 * todos, e quem chegar primeiro decide. Lista vazia é possível — sem ADMIN_EMAIL
 * configurado não há dono, e aí o pedido fica na fila sem avisar ninguém, que é
 * melhor do que falhar a solicitação da pessoa por isso.
 */
async function adminUserIds(conn) {
  const rows = await conn.query("SELECT id FROM users WHERE role = 'admin'");
  return rows.map((r) => r.id);
}

/**
 * Quem cuida das avaliações: o dono da plataforma e quem tem a marca de
 * avaliador.
 *
 * Contas desativadas ficam de fora — a notificação encheria uma caixa que
 * ninguém vai abrir. O aviso vai para a equipe inteira porque quem avaliou não é
 * necessariamente quem paga: sem isso, alguém teria de recarregar a lista para
 * descobrir que um cliente aceitou.
 */
async function equipeDeAvaliacaoIds(conn) {
  const rows = await conn.query(
    "SELECT id FROM users WHERE (role = 'admin' OR avaliador = 1) AND status = 'ativa'"
  );
  return rows.map((r) => r.id);
}

// Todos os jogadores ativos de um evento que têm conta.
async function activeEventUserIds(conn, eventId) {
  const rows = await conn.query(
    "SELECT user_id FROM event_players WHERE event_id = ? AND status = 'active' AND user_id IS NOT NULL",
    [eventId]
  );
  return rows.map((r) => r.user_id);
}

// Donos das contas sentadas num pareamento (ignora convidados e assentos vazios).
async function pairingUserIds(conn, pairing) {
  const seats = [pairing.player1_id, pairing.player2_id, pairing.player3_id, pairing.player4_id].filter(Boolean);
  if (seats.length === 0) return [];
  const rows = await conn.query(
    `SELECT user_id FROM event_players WHERE user_id IS NOT NULL AND id IN (${seats.map(() => '?').join(',')})`,
    seats
  );
  return rows.map((r) => r.user_id);
}

module.exports = {
  notifyUsers,
  activeEventUserIds,
  pairingUserIds,
  adminUserIds,
  equipeDeAvaliacaoIds,
  TETO_POR_USUARIO,
};
