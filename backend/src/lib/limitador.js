const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { obterClientes } = require('./valkey');
const { ValkeyStore } = require('./rateLimitStore');

/**
 * A montagem de um limitador de taxa, num lugar só.
 *
 * Existia copiada em cinco rotas, e cada cópia repetia as mesmas quatro
 * decisões: cabeçalhos no padrão `draft-7` e não os antigos, contador
 * compartilhado no Valkey quando ele existe, e `passOnStoreError` — que deixa a
 * requisição passar sem limite se o cache cair, em vez de bloquear todo mundo.
 * Uma queda do Valkey não pode virar queda do site.
 *
 * O que varia fica por conta de quem chama: a janela, o teto, a chave e a
 * mensagem. É o que cada rota tem de decidir, e é a parte que merece comentário
 * no lugar de uso, não aqui.
 *
 * `obterClientes` é chamado uma vez na carga do módulo, como era em cada cópia.
 */
const valkey = obterClientes();

function limitador({ janelaMs, teto, chave, mensagem, codigo = null, pularSucesso = false }) {
  return rateLimit({
    windowMs: janelaMs,
    limit: teto,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // Por padrão TODA requisição conta, que é o padrão da biblioteca e o que três
    // dos cinco limitadores do projeto já faziam. Só quem protege credencial pede
    // `pularSucesso`: quem acerta a senha não deve gastar o orçamento de quem a
    // está adivinhando.
    //
    // Inverter este padrão seria silencioso e caro: foi exatamente a combinação de
    // `skipSuccessfulRequests` com uma rota que responde 200 sempre que deixou o
    // pedido de recuperação de senha sem limite nenhum (achado 21).
    skipSuccessfulRequests: pularSucesso,
    keyGenerator: chave,
    message: { error: mensagem, ...(codigo && { code: codigo }) },
    ...(valkey && { store: new ValkeyStore({ cliente: valkey.comandos }), passOnStoreError: true }),
  });
}

module.exports = { limitador, ipKeyGenerator };
