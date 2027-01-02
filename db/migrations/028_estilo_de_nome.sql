-- O estilo do nome: uma distinção que o administrador dá.
--
-- Não é dado do jogador nem conquista calculada: é enfeite concedido, como a
-- badge, e por isso mora na conta e não numa tabela de regra. Nulo é o normal —
-- a esmagadora maioria dos nomes não tem estilo nenhum.
--
-- A coluna guarda a **chave** do estilo, não a cor. Guardar "#d4af37" deixaria
-- cada pessoa com um tom próprio, e o dia de acertar o contraste no tema claro
-- viraria um passeio por centenas de valores soltos. A chave aponta para uma
-- lista curada (`lib/estilosDeNome.js`), conferida nos dois temas, e trocar a
-- receita de um estilo passa a valer para todo mundo que o tem.
ALTER TABLE `users`
  ADD COLUMN `nome_estilo` varchar(20) DEFAULT NULL AFTER `juiz`;

-- Mudar como alguém aparece na tela de todo mundo é ato de administrador, e fica
-- na mesma linha do tempo do papel, da marca de avaliador e da de juiz.
ALTER TABLE `user_history`
  MODIFY COLUMN `acao` enum('papel','nome','email','senha','status','visibilidade','avaliador','juiz','nome_estilo')
    NOT NULL DEFAULT 'papel';
