const jwt = require('jsonwebtoken');
const db = require('../db');
const { asyncHandler } = require('../lib/http');
const { jwtSecret } = require('../lib/config');
const { contaAtiva, tokenVencidoPelaSenha } = require('../lib/contas');

/**
 * Autenticação opcional: identifica quem está chamando, sem exigir que alguém
 * esteja.
 *
 * Existe para rotas que são públicas mas mudam de resposta quando quem pede é o
 * próprio dono do dado — o caso concreto é o perfil marcado como privado, que o
 * seu titular continua enxergando. Um token inválido ou expirado é tratado como
 * ausência de token, e não como erro: a rota é pública, e quebrar a visita de
 * quem tem um token velho no navegador seria pior que ignorá-lo.
 *
 * E "inválido" inclui o que o banco diz, não só o que a assinatura diz. Antes
 * daqui só se conferia a assinatura, e o resultado era uma exceção numa regra de
 * segurança: alguém trocava a senha porque desconfiava que a conta tinha sido
 * usada, o invasor perdia tudo — menos a página de perfil dessa pessoa, que ele
 * continuava abrindo com o crachá velho até ele vencer sozinho. O mesmo valia
 * para conta desativada.
 *
 * O custo é uma consulta, e só quando há token. A rota que usa isto já lê o
 * usuário logo em seguida de qualquer forma.
 */
const optionalAuth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next();

  let decoded;
  try {
    decoded = jwt.verify(header.split(' ')[1], jwtSecret());
  } catch {
    return next(); // segue anônimo
  }

  const user = await db.get('SELECT status, senha_trocada_em FROM users WHERE id = ?', [decoded.id]);
  // Conta que sumiu, conta desativada ou sessão derrubada pela troca de senha:
  // os três seguem anônimos, que é o que esta rota faz com qualquer token que
  // não vale.
  if (!user || !contaAtiva(user.status) || tokenVencidoPelaSenha(decoded.iat, user.senha_trocada_em)) {
    return next();
  }

  req.user = decoded;
  next();
});

module.exports = optionalAuth;
