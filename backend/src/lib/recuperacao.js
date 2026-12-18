const crypto = require('crypto');

/**
 * As regras da recuperação de senha, sem banco e sem HTTP.
 *
 * Ficam aqui pelo mesmo motivo de `roles.js` e `contas.js`: são decisões, não
 * consultas — "o token vale uma hora", "link usado não serve de novo", "o que vai
 * para o banco é o resumo, não o token". Cada uma precisa valer igual na rota, no
 * teste e em qualquer outro lugar que pergunte a mesma coisa.
 */

/**
 * Quanto tempo o link vale.
 *
 * Uma hora cobre o caso real — a pessoa está no balcão, ou acabou de sentar em
 * casa — sem deixar uma credencial viva no histórico do e-mail até o dia
 * seguinte. Trinta minutos castigaria quem só abre a caixa à noite; 24 horas é
 * generoso demais para algo que redefine a conta.
 */
const VALIDADE_MS = 60 * 60 * 1000;

/**
 * O resumo que vai para o banco.
 *
 * SHA-256 e não bcrypt de propósito: o token é 32 bytes sorteados pelo gerador
 * criptográfico, não uma senha escolhida por gente. Não há dicionário a resistir,
 * e um hash lento aqui só atrasaria a conferência de cada clique. O que importa é
 * que o valor gravado não sirva para redefinir nada.
 */
const resumo = (token) => crypto.createHash('sha256').update(token, 'utf8').digest('hex');

/**
 * Um pedido novo: o token que vai no link e o que vai para o banco.
 *
 * `base64url` porque o token viaja na query string de uma URL — base64 comum
 * traria `+` e `/`, que a pessoa quebraria ao copiar o link à mão.
 */
function novoPedido(agora = Date.now()) {
  const token = crypto.randomBytes(32).toString('base64url');
  return {
    token,
    hash: resumo(token),
    // Truncado ao segundo: a coluna é `datetime` sem casas e o MySQL arredondaria
    // o resto para cima, dando um prazo alguns milissegundos maior que o escrito.
    expiraEm: new Date(Math.floor((agora + VALIDADE_MS) / 1000) * 1000),
  };
}

/**
 * Por que este pedido não pode redefinir a senha, ou null se puder.
 *
 * Devolve o motivo em vez de um booleano porque a tela precisa dizer o que houve
 * — e, aqui, as três respostas são a mesma frase de propósito: um link que não
 * existe, um que venceu e um que já foi usado são indistinguíveis para quem
 * recebeu o e-mail, e distingui-los contaria a um estranho se o token que ele
 * está testando um dia existiu.
 */
function impedimentoParaRedefinir(pedido, agora = Date.now()) {
  if (!pedido) return 'api.resetInvalido';
  if (pedido.used_at) return 'api.resetInvalido';
  if (new Date(pedido.expires_at).getTime() <= agora) return 'api.resetInvalido';
  return null;
}

/** O link que vai no e-mail. `base` é o endereço público da plataforma (APP_URL). */
const linkDeRedefinicao = (base, token) =>
  `${String(base).replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(token)}`;

module.exports = { VALIDADE_MS, resumo, novoPedido, impedimentoParaRedefinir, linkDeRedefinicao };
