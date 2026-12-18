-- Trocar a senha passa a derrubar as sessões antigas.
--
-- O token dura sete dias e nada nele sabia da troca de senha, então quem já
-- tinha um continuava entrando pelos sete dias inteiros — justamente no caso em
-- que alguém troca a senha: a conta foi usada por outra pessoa, o notebook do
-- balcão, a senha compartilhada. A pessoa trocava, achava que tinha resolvido, e
-- quem estava dentro continuava dentro.
--
-- O sistema já resolvia essa mesma armadilha para a conta desativada —
-- `middleware/auth.js` relê o estado do banco a cada requisição de propósito —
-- e a senha era o buraco que faltava.
--
-- Uma coluna basta porque a comparação é contra o `iat` do próprio token, que já
-- viaja assinado: token emitido antes da troca morre, token emitido depois vive.
-- Não há lista de revogação para manter, nem estado por sessão para guardar.
--
-- NULL em toda conta que já existe: ninguém é deslogado pela migration. A
-- revogação só passa a valer a partir da primeira troca de senha de cada um.
ALTER TABLE users
  ADD COLUMN `senha_trocada_em` datetime DEFAULT NULL AFTER `must_change_password`;
