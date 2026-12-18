const router = require('express').Router();

/**
 * O nome do produto, como o cliente o conhece.
 *
 * Fica numa constante porque os identificadores do repositório dizem outra coisa
 * — as stacks, o banco e os pacotes são `manasync`, o clone de origem — e um
 * e-mail que não nomeia a loja tem a forma exata de um golpe de phishing. Quem
 * rebatizar o produto acha esta linha por aqui.
 */
const LOJA = 'MercadiaStore';

/** O que de um usuário pode ir para o cliente. `password_hash` nunca entra. */
const usuarioPublico = (u) => ({
  id: u.id,
  display_name: u.display_name,
  email: u.email,
  role: u.role,
  // Permissão de avaliar coleção; o papel dela continua sendo o da coluna.
  avaliador: !!u.avaliador,
  profile_public: u.profile_public,
  // Senha criada por um administrador: a tela manda trocar antes de seguir.
  must_change_password: !!u.must_change_password,
});
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const db = require('../db');
const validate = require('../middleware/validate');
const schemas = require('../schemas');
const { HttpError, asyncHandler } = require('../lib/http');
const { jwtSecret, jwtExpiresIn, appUrl } = require('../lib/config');
const { contaAtiva, instanteDaTroca } = require('../lib/contas');
const { novoPedido, impedimentoParaRedefinir, resumo, linkDeRedefinicao } = require('../lib/recuperacao');
const { obterEmail } = require('../lib/email');
const { obterClientes } = require('../lib/valkey');
const { ValkeyStore } = require('../lib/rateLimitStore');

// Credential endpoints are the brute-force surface, and bcrypt makes each attempt
// expensive for us too — so the limit is per IP *and* per targeted account: one
// attacker can't spend another user's budget, and spraying many accounts from one
// address still trips the IP half of the key.
//
// Com Valkey, o contador é um só para todas as tasks e sobrevive a deploy (sem
// ele, cada task conta sozinha e o limite zera a cada subida). Se o Valkey cair,
// `passOnStoreError` deixa o login passar sem limite em vez de bloquear todo
// mundo: o bcrypt continua encarecendo cada tentativa, e uma queda do cache não
// pode virar queda do site.
const valkey = obterClientes();
const credentialLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${String(req.body?.email ?? '').toLowerCase()}`,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
  ...(valkey && { store: new ValkeyStore({ cliente: valkey.comandos }), passOnStoreError: true }),
});

router.post('/register', credentialLimiter, validate(schemas.register), asyncHandler(async (req, res) => {
  const { display_name, email, password } = req.body;

  const existing = await db.get('SELECT id FROM users WHERE email = ?', [email]);
  if (existing) throw new HttpError(409, 'Email already in use', 'api.emailInUse');

  const password_hash = await bcrypt.hash(password, 10);
  const id = uuidv4();
  await db.run('INSERT INTO users (id, display_name, email, password_hash) VALUES (?, ?, ?, ?)',
    [id, display_name, email, password_hash]);

  const role = 'player';
  const token = jwt.sign({ id, email, display_name, role }, jwtSecret(), {
    expiresIn: jwtExpiresIn(),
  });
  // `profile_public` acompanha desde o cadastro: sem ele a tela de conta nasceria
  // sem saber a preferência e teria de ir buscá-la só para desenhar um interruptor.
  res.status(201).json({ token, user: { id, display_name, email, role, profile_public: 1 } });
}));

router.post('/login', credentialLimiter, validate(schemas.login), asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await db.get('SELECT * FROM users WHERE email = ?', [email]);
  if (!user || !(await bcrypt.compare(password, user.password_hash)))
    throw new HttpError(401, 'Invalid credentials', 'api.invalidCredentials');
  // Mensagem própria: "credenciais inválidas" faria a pessoa tentar de novo a
  // noite inteira com a senha certa.
  if (!contaAtiva(user.status)) throw new HttpError(401, 'This account is disabled', 'api.contaDesativada');

  const token = jwt.sign(
    { id: user.id, email: user.email, display_name: user.display_name, role: user.role },
    jwtSecret(),
    { expiresIn: jwtExpiresIn() }
  );
  res.json({ token, user: usuarioPublico(user) });
}));

/**
 * Pedir um link de redefinição.
 *
 * A resposta é a mesma frase em todos os casos — conta que existe, conta que não
 * existe, conta desativada. Distinguir transformaria esta rota num verificador de
 * quem tem conta na loja, e ela é pública.
 *
 * E a resposta sai **antes** de qualquer trabalho, de propósito. A frase igual
 * não bastava: conta inexistente voltava numa consulta, conta existente voltava
 * depois de duas escritas e de uma chamada de rede ao SES. Centenas de
 * milissegundos de diferença, que um script que cronometre mil endereços lê sem
 * errar. E o limitador não cobre isso — a chave dele é IP mais e-mail, então cada
 * endereço testado estreia um orçamento novo. Ele barra martelar uma conta, não
 * varrer uma lista.
 *
 * Respondendo primeiro, o tempo até o primeiro byte é o mesmo para todo mundo, e
 * o que acontece depois é invisível de fora.
 */
router.post('/forgot-password', credentialLimiter, validate(schemas.forgotPassword), asyncHandler(async (req, res) => {
  res.json({ message: 'If that email exists, a reset link was sent.' });

  // Daqui para baixo a resposta já saiu. Nada pode lançar para o handler de erro:
  // ele tentaria escrever num response fechado. Por isso o `catch` abraça tudo.
  //
  // O `await` fica: é ele que prende o trabalho ao tempo de vida da requisição,
  // e o desligamento gracioso (lib/desligamento.js) espera as requisições em voo
  // — sem ele, um deploy poderia matar o processo no meio de um envio.
  await enviarLinkDeRedefinicao(req.body.email).catch((err) => {
    console.error('[forgot-password] envio falhou', err);
  });
}));

/**
 * Grava o pedido e manda o e-mail. Não devolve nada, e falhar aqui não chega a
 * quem pediu: a resposta já foi dada, e é a mesma em todos os casos.
 */
async function enviarLinkDeRedefinicao(email) {
  const user = await db.get('SELECT id, email, status FROM users WHERE email = ?', [email]);
  if (!user || !contaAtiva(user.status)) return;

  const pedido = novoPedido();
  await db.transaction(async (tx) => {
    // Pedir de novo invalida o anterior: dois links vivos na mesma caixa é um a
    // mais do que o necessário para entrar na conta.
    await tx.run('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL',
      [instanteDaTroca(), user.id]);
    await tx.run('INSERT INTO password_resets (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)',
      [uuidv4(), user.id, pedido.hash, pedido.expiraEm]);
  });

  // Depois do commit, e nunca dentro da transação: e-mail não tem rollback, e
  // mandar antes faria um link que talvez não exista chegar ao destinatário.
  await obterEmail().enviar({
    para: user.email,
    assunto: `Redefinir a sua senha na ${LOJA}`,
    texto: [
      `Alguém pediu para redefinir a senha da sua conta na ${LOJA}.`,
      '',
      'Para escolher uma senha nova, abra este link:',
      linkDeRedefinicao(appUrl(), pedido.token),
      '',
      'O link vale por uma hora e só pode ser usado uma vez.',
      '',
      'Se não foi você quem pediu, pode ignorar este e-mail: a sua senha atual continua valendo.',
    ].join('\n'),
  });
}

/**
 * Consumir o link e trocar a senha.
 *
 * Pública por definição: é para quem **não** consegue entrar. O que autoriza é o
 * token, e por isso tudo acontece dentro da transação, com a linha travada —
 * dois cliques no mesmo link do e-mail são dois consumos do mesmo token.
 */
router.post('/reset-password', credentialLimiter, validate(schemas.resetPassword), asyncHandler(async (req, res) => {
  const hash = resumo(req.body.token);

  await db.transaction(async (tx) => {
    const pedido = await tx.get('SELECT * FROM password_resets WHERE token_hash = ? FOR UPDATE', [hash]);
    const impedimento = impedimentoParaRedefinir(pedido);
    if (impedimento) throw new HttpError(400, 'This reset link is no longer valid', impedimento);

    const senha = await bcrypt.hash(req.body.nova_senha, 10);
    // `senha_trocada_em` derruba as sessões antigas (middleware/auth.js). Quem
    // redefine a senha costuma fazê-lo porque desconfia de alguém: deixar o token
    // velho de pé seria redefinir nada.
    await tx.run(
      'UPDATE users SET password_hash = ?, must_change_password = 0, senha_trocada_em = ? WHERE id = ?',
      [senha, instanteDaTroca(), pedido.user_id]
    );
    // Este pedido e todos os outros da mesma conta: pedir três links e usar um não
    // pode deixar dois válidos no histórico do e-mail.
    await tx.run('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL',
      [instanteDaTroca(), pedido.user_id]);
  });

  // Sem token na resposta, de propósito: quem redefiniu a senha ainda não provou
  // ser o dono da conta para o sistema — provou ter acesso ao e-mail. Entrar é o
  // passo seguinte, pela tela de login, com a senha que acabou de escolher.
  res.json({ ok: true });
}));

module.exports = router;
