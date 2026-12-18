-- Recuperação de senha por e-mail.
--
-- Até aqui a tela de "Esqueci a senha" respondia que um link tinha sido enviado
-- e não enviava nada: não havia envio de e-mail no sistema. Quem esquecia a
-- senha só voltava pela mão do dono da loja, com uma senha temporária ditada no
-- balcão.
--
-- Três decisões moram nesta tabela:
--
-- 1. **O token vai em hash, nunca em claro.** Ele vale uma senha: quem o tem
--    redefine a conta. Um backup vazado, ou um olhar sobre a tela de quem abre o
--    banco, não pode virar acesso. Difere de propósito do `token_publico` das
--    avaliações, que fica em claro — aquele dá acesso a uma proposta, e o pior
--    caso é nome e telefone; este dá acesso à conta.
-- 2. **Uso único, por `used_at`.** Dois cliques no mesmo link do e-mail são dois
--    consumos do mesmo token, e o segundo não pode redefinir de novo.
-- 3. **Validade curta, gravada na linha.** O prazo vive aqui e não numa
--    constante do código, para que um link antigo continue inválido mesmo que o
--    prazo mude depois.
--
-- Sem índice por `expires_at`: a limpeza do que venceu não é rotina (a tabela
-- cresce por pedido de recuperação, não por uso do sistema), e `used_at` já
-- impede o reaproveitamento.
CREATE TABLE IF NOT EXISTS `password_resets` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  -- SHA-256 em hex do token sorteado. O token em claro nunca é gravado.
  `token_hash` char(64) NOT NULL,
  `expires_at` datetime NOT NULL,
  `used_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `token_hash` (`token_hash`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `password_resets_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
