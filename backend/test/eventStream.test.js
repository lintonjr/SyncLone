const test = require('node:test');
const assert = require('node:assert');
const {
  subscribe,
  unsubscribe,
  broadcast,
  closeAll,
  criarEventStream,
  TETO_STREAMS,
} = require('../src/services/eventStream');

/** Um `res` de mentira: guarda o que foi escrito e se foi encerrado. */
const umCliente = () => {
  const c = { escrito: [], encerrado: false };
  c.write = (t) => c.escrito.push(t);
  c.end = () => { c.encerrado = true; };
  return c;
};

test('stream: quem assina um evento recebe só o dele', () => {
  const a = umCliente();
  const b = umCliente();
  subscribe('ev1', a);
  subscribe('ev2', b);

  broadcast('ev1');

  assert.deepEqual(a.escrito, ['data: update\n\n']);
  assert.deepEqual(b.escrito, []);
  closeAll();
});

test('stream: closeAll encerra todos e devolve quantos eram', () => {
  const a = umCliente();
  const b = umCliente();
  subscribe('ev1', a);
  subscribe('ev1', b);
  subscribe('ev2', umCliente());

  assert.equal(closeAll(), 3);
  assert.equal(a.encerrado, true);
  assert.equal(b.encerrado, true);
});

test('stream: depois do closeAll o registro fica vazio', () => {
  // Importa porque um broadcast atrasado, entre o desligamento e a saída do
  // processo, escreveria num socket já fechado.
  const a = umCliente();
  subscribe('ev1', a);
  closeAll();

  broadcast('ev1');
  assert.deepEqual(a.escrito, [], 'ninguém mais está inscrito');
});

test('stream: cliente que morre ao ser encerrado não derruba os outros', () => {
  // Socket já quebrado do outro lado: `end()` lança, e o desligamento não pode
  // parar no meio por causa disso.
  const ruim = umCliente();
  ruim.end = () => { throw new Error('socket hung up'); };
  const bom = umCliente();
  subscribe('ev1', ruim);
  subscribe('ev1', bom);

  assert.equal(closeAll(), 2);
  assert.equal(bom.encerrado, true);
});

test('stream: desinscrever limpa o evento quando esvazia', () => {
  const a = umCliente();
  subscribe('ev1', a);
  unsubscribe('ev1', a);

  broadcast('ev1');
  assert.deepEqual(a.escrito, []);
  assert.equal(closeAll(), 0, 'nada ficou pendurado no registro');
});

test('teto: cheio recusa, e sair libera vaga', () => {
  // O teto existe para trocar "a task morre" por "espectador novo recebe 503".
  const es = criarEventStream({ teto: 2 });
  const resposta = () => ({ write() {}, end() {} });
  const a = resposta(), b = resposta();

  es.subscribe('e1', a);
  assert.equal(es.cheio(), false);
  es.subscribe('e1', b);
  assert.equal(es.cheio(), true);

  es.unsubscribe('e1', a);
  assert.equal(es.cheio(), false);
});

test('teto: assinar a mesma conexao duas vezes conta uma', () => {
  // `Set.add` devolve o Set, nunca um booleano: contar pelo retorno dele somava
  // duas vezes a mesma conexao e o teto chegaria cedo demais.
  const es = criarEventStream({ teto: 5 });
  const a = { write() {}, end() {} };
  es.subscribe('e1', a);
  es.subscribe('e1', a);
  assert.equal(es.abertos(), 1);
});

test('teto: um close repetido nao libera vaga que ja foi liberada', () => {
  const es = criarEventStream({ teto: 5 });
  const a = { write() {}, end() {} };
  es.subscribe('e1', a);
  es.unsubscribe('e1', a);
  es.unsubscribe('e1', a);
  assert.equal(es.abertos(), 0);
});

test('teto: closeAll devolve todas as vagas', () => {
  // Cada release fecha todos os streams e todos reconectam quase juntos: se o
  // contador nao zerasse aqui, o proprio deploy viraria negacao de servico.
  const es = criarEventStream({ teto: 2 });
  es.subscribe('e1', { write() {}, end() {} });
  es.subscribe('e2', { write() {}, end() {} });
  assert.equal(es.cheio(), true);
  es.closeAll();
  assert.equal(es.abertos(), 0);
  assert.equal(es.cheio(), false);
});

test('teto: o padrao do projeto e folgado para o maior evento real', () => {
  // 64 jogadores mais acompanhantes cabem muitas vezes dentro dele.
  assert.ok(TETO_STREAMS >= 500);
});
