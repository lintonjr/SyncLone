const test = require('node:test');
const assert = require('node:assert');
const {
  VALIDADE_MS,
  resumo,
  novoPedido,
  impedimentoParaRedefinir,
  linkDeRedefinicao,
} = require('../src/lib/recuperacao');

test('recuperacao: o token sorteado nao aparece no que vai para o banco', () => {
  const p = novoPedido();
  assert.match(p.hash, /^[0-9a-f]{64}$/);
  assert.notEqual(p.hash, p.token);
  // O banco guarda o resumo; conferir um clique é resumir de novo e comparar.
  assert.equal(resumo(p.token), p.hash);
});

test('recuperacao: token longo o bastante e seguro em URL', () => {
  const { token } = novoPedido();
  // 32 bytes em base64url: 43 caracteres, sem + nem / que a pessoa quebraria ao
  // copiar o link à mão.
  assert.equal(token.length, 43);
  assert.match(token, /^[A-Za-z0-9_-]+$/);
});

test('recuperacao: dois pedidos nao colidem', () => {
  const vistos = new Set(Array.from({ length: 200 }, () => novoPedido().token));
  assert.equal(vistos.size, 200);
});

test('recuperacao: vale uma hora, truncada ao segundo', () => {
  const agora = 1_700_000_000_123;
  const { expiraEm } = novoPedido(agora);
  // Truncado porque a coluna é `datetime` sem casas e o MySQL arredondaria para
  // cima, dando um prazo maior que o escrito.
  assert.equal(expiraEm.getMilliseconds(), 0);
  assert.equal(expiraEm.getTime(), Math.floor((agora + VALIDADE_MS) / 1000) * 1000);
});

test('recuperacao: link inexistente, vencido e usado dao a MESMA resposta', () => {
  const agora = Date.now();
  const vencido = { expires_at: new Date(agora - 1000), used_at: null };
  const usado = { expires_at: new Date(agora + 1000), used_at: new Date(agora - 10) };

  // Distinguir contaria a um estranho se o token que ele testa um dia existiu.
  assert.equal(impedimentoParaRedefinir(null, agora), 'api.resetInvalido');
  assert.equal(impedimentoParaRedefinir(vencido, agora), 'api.resetInvalido');
  assert.equal(impedimentoParaRedefinir(usado, agora), 'api.resetInvalido');
});

test('recuperacao: o pedido no prazo e nao usado passa', () => {
  const agora = Date.now();
  assert.equal(impedimentoParaRedefinir({ expires_at: new Date(agora + 1000), used_at: null }, agora), null);
});

test('recuperacao: o instante exato da expiracao ja nao vale', () => {
  const agora = Date.now();
  // `<=` e não `<`: no segundo em que vence, vencido.
  assert.equal(impedimentoParaRedefinir({ expires_at: new Date(agora), used_at: null }, agora), 'api.resetInvalido');
});

test('recuperacao: o link nao duplica barra nem quebra o token', () => {
  assert.equal(
    linkDeRedefinicao('https://app.mercadiastore.online/', 'ab-c_d'),
    'https://app.mercadiastore.online/reset-password?token=ab-c_d'
  );
  // Caractere que precisaria de escape não sai cru na query string.
  assert.match(linkDeRedefinicao('https://x.y', 'a+b/c='), /token=a%2Bb%2Fc%3D$/);
});
