const jwt = require('jsonwebtoken');
const db = require('../db');
const { HttpError, asyncHandler } = require('../lib/http');
const { jwtSecret } = require('../lib/config');
const { contaAtiva } = require('../lib/contas');

const authMiddleware = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw new HttpError(401, 'No token provided', 'api.noToken');
  }
  const token = header.split(' ')[1];
  let decoded;
  try {
    decoded = jwt.verify(token, jwtSecret());
  } catch {
    throw new HttpError(401, 'Invalid or expired token', 'api.badToken');
  }

  // A structurally valid token can still reference a user that no longer exists
  // (deleted account, or a token issued against a database that's since been reset).
  // Catching that here avoids raw FK-constraint errors leaking from downstream routes.
  const user = await db.get(
    'SELECT id, role, avaliador, status, must_change_password, senha_trocada_em FROM users WHERE id = ?',
    [decoded.id]
  );
  if (!user) throw new HttpError(401, 'Session no longer valid, please log in again', 'api.sessionExpired');
  // Desativar tem de valer no clique seguinte, como a revogação de papel: o token
  // dura sete dias, e uma conta bloqueada não pode seguir usando o crachá velho.
  if (!contaAtiva(user.status)) throw new HttpError(401, 'This account is disabled', 'api.contaDesativada');

  // Trocar a senha derruba as sessões antigas, pela mesma razão da conta
  // desativada acima: o crachá velho não pode continuar valendo por sete dias
  // justamente quando a pessoa trocou a senha porque desconfia de alguém.
  //
  // A comparação é contra o `iat` do token, que já vem assinado — não há lista de
  // revogação a manter, e a consulta é a mesma de sempre com uma coluna a mais.
  //
  // Em segundos, e não em milissegundos: `iat` é truncado ao segundo, e a coluna
  // é gravada pelo relógio deste mesmo processo (routes/users.js), não pelo
  // `NOW()` do banco — comparar relógios diferentes deslogaria quem acabou de
  // trocar a senha sempre que houvesse um segundo de diferença entre os dois.
  //
  // shortcut: token emitido no MESMO segundo da troca sobrevive, que é o limite
  // da granularidade do `iat`. É também o que mantém de pé o token novo que a
  // troca devolve. Precisão de milissegundo exigiria um campo próprio no token.
  if (user.senha_trocada_em && decoded.iat < Math.floor(user.senha_trocada_em.getTime() / 1000)) {
    throw new HttpError(401, 'Session no longer valid, please log in again', 'api.sessionExpired');
  }

  // O papel vem do banco, não do token. O token dura sete dias; desde que
  // organizar passou a depender de aprovação, o papel muda no meio da validade
  // dele — nos dois sentidos. Lendo do banco, a aprovação vale no próximo
  // clique e a revogação também: um organizador rebaixado não continua criando
  // eventos por uma semana só porque o crachá no bolso ainda diz o contrário.
  // O token segue respondendo quem é a pessoa; o que ela pode fazer é do banco.
  req.user = {
    ...decoded,
    role: user.role,
    // Permissão de avaliar vem junto e pela mesma razão: tirá-la vale agora.
    avaliador: !!user.avaliador,
    must_change_password: !!user.must_change_password,
  };
  next();
});

module.exports = authMiddleware;
