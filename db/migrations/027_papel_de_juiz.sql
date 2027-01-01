-- O papel de juiz: quem arbitra o salão.
--
-- Três camadas, e elas são separadas de propósito:
--
-- 1. `users.juiz` é a **credencial**, como `avaliador`: o admin reconhece que
--    aquela pessoa arbitra. Sozinha, não dá acesso a torneio nenhum.
-- 2. `event_judges` é a **escala**: quem arbitra ESTE torneio. É ela que abre as
--    ações, e é por ela que um juiz credenciado não enxerga o evento da loja do
--    outro lado da cidade.
-- 3. As colunas e a tabela abaixo são o **registro** do que o juiz fez.
--
-- Separar credencial de escala é o que permite a busca ("digite o nome") achar
-- só quem de fato arbitra, sem transformar a rota num listador da base inteira.

ALTER TABLE `users`
  ADD COLUMN `juiz` tinyint(1) NOT NULL DEFAULT 0 AFTER `avaliador`;

-- A promoção a juiz entra na mesma linha do tempo da conta (user_history) que o papel e a
-- marca de avaliador: ganhar acesso a dado de outra pessoa nunca é silencioso.
ALTER TABLE `user_history`
  MODIFY COLUMN `acao` enum('papel','nome','email','senha','status','visibilidade','avaliador','juiz')
    NOT NULL DEFAULT 'papel';

-- A escala do torneio. Espelha `league_organizers`: par único, quem adicionou
-- fica gravado, e sair do evento é apagar a linha — a credencial na conta não se
-- mexe por isso.
CREATE TABLE IF NOT EXISTS `event_judges` (
  `event_id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `added_by` varchar(36) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`event_id`, `user_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `event_judges_event_fk` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE CASCADE,
  CONSTRAINT `event_judges_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `event_judges_added_by_fk` FOREIGN KEY (`added_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `pairings`
  -- Quem assumiu a mesa. Um juiz por mesa de cada vez; soltar é voltar a NULL.
  ADD COLUMN `judge_id` varchar(36) DEFAULT NULL,
  -- Extensão de tempo: **anotação, não relógio**. O cronômetro da rodada continua
  -- saindo de `rounds.timer_started_at` + `events.round_minutes` e não olha para
  -- cá. Serve para o juiz que passa no salão saber que aquela mesa está estendida
  -- — e é por isso que lançar 10 minutos por engano não desorganiza a rodada.
  --
  -- O valor é o total da mesa, e cada lançamento **substitui** o anterior: errar
  -- para mais é comum, e corrigir tem que ser digitar o número certo, não fazer
  -- conta de subtração. Zero apaga a anotação.
  ADD COLUMN `extra_minutes` int NOT NULL DEFAULT 0,
  ADD COLUMN `extra_by` varchar(36) DEFAULT NULL,
  ADD COLUMN `extra_at` datetime DEFAULT NULL,
  -- A assinatura do resultado. Até aqui ninguém sabia quem tinha lançado o quê:
  -- a rota só distinguia "quem gerencia" de "jogador" para decidir se entrava
  -- confirmado. Com o juiz lançando com a mesma autoridade do organizador, a
  -- pergunta "quem marcou isto" passa a ter dono.
  --
  -- O papel fica gravado junto, e não é derivado depois, porque ele vale no
  -- instante do lançamento: quem sair da escala amanhã não pode transformar
  -- retroativamente um resultado de juiz em resultado de jogador qualquer.
  ADD COLUMN `result_by` varchar(36) DEFAULT NULL,
  ADD COLUMN `result_by_role` varchar(20) DEFAULT NULL,
  ADD CONSTRAINT `pairings_judge_fk` FOREIGN KEY (`judge_id`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `pairings_extra_by_fk` FOREIGN KEY (`extra_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `pairings_result_by_fk` FOREIGN KEY (`result_by`) REFERENCES `users` (`id`);

-- A penalidade aplicada no salão.
--
-- `descricao` é obrigatória: o tipo sozinho não responde nada no dia seguinte,
-- quando o jogador pergunta por que levou Game Loss. O que vale é o relato.
--
-- Errar não apaga: `revoked_at` revoga e a linha fica. Registro disciplinar que
-- some do banco não é registro — e, revogada, ela continua contando a história
-- para o próximo juiz que abrir aquela mesa.
--
-- A linha aponta para a inscrição (`event_players`), não para a conta: metade do
-- campo são convidados sem conta, e a penalidade é do jogador daquele torneio.
CREATE TABLE IF NOT EXISTS `penalties` (
  `id` varchar(36) NOT NULL,
  `event_id` varchar(36) NOT NULL,
  `event_player_id` varchar(36) NOT NULL,
  -- Rodada e mesa: NULL quando a penalidade é fora de mesa (atraso para a
  -- chamada, conduta no salão), que acontece e precisa caber.
  `round_id` varchar(36) DEFAULT NULL,
  `pairing_id` varchar(36) DEFAULT NULL,
  -- O tipo é validado contra a lista do jogo do evento (lib/penalidades.js):
  -- Pokémon tem Double/Quad Prize, os outros jogos não.
  `tipo` varchar(30) NOT NULL,
  `descricao` varchar(500) NOT NULL,
  `judge_id` varchar(36) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `revoked_at` datetime DEFAULT NULL,
  `revoked_by` varchar(36) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `event_id` (`event_id`),
  KEY `event_player_id` (`event_player_id`),
  CONSTRAINT `penalties_event_fk` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE CASCADE,
  CONSTRAINT `penalties_player_fk` FOREIGN KEY (`event_player_id`) REFERENCES `event_players` (`id`),
  CONSTRAINT `penalties_round_fk` FOREIGN KEY (`round_id`) REFERENCES `rounds` (`id`),
  CONSTRAINT `penalties_pairing_fk` FOREIGN KEY (`pairing_id`) REFERENCES `pairings` (`id`),
  CONSTRAINT `penalties_judge_fk` FOREIGN KEY (`judge_id`) REFERENCES `users` (`id`),
  CONSTRAINT `penalties_revoked_by_fk` FOREIGN KEY (`revoked_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
