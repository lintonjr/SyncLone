const test = require('node:test');
const assert = require('node:assert/strict');
const { penalidadesDe, penalidadeValida } = require('../src/lib/penalidades');
const {
  julgaMesa,
  autoridadeDoLancamento,
  lancaConfirmado,
  gerenciaEvento,
} = require('../src/lib/equipeLiga');

// ── A lista de penalidades depende do jogo ──────────────────────────────────

test('Pokémon tem a escala de prêmios; os outros jogos não', () => {
  const poke = penalidadesDe('Pokémon');
  assert.deepEqual(poke, ['Warning', 'Double Prize', 'Quad Prize', 'Game Loss', 'Match Loss', 'Disqualification']);

  for (const jogo of ['MTG', 'Yu-Gi-Oh!', 'Lorcana', 'Flesh and Blood', 'Other']) {
    assert.deepEqual(penalidadesDe(jogo), ['Warning', 'Game Loss', 'Match Loss', 'Disqualification'],
      `${jogo} não pode ter prêmio`);
  }
});

test('jogo desconhecido ou ausente cai na lista comum, nunca na de Pokémon', () => {
  assert.deepEqual(penalidadesDe(undefined), penalidadesDe('MTG'));
  assert.deepEqual(penalidadesDe(null), penalidadesDe('MTG'));
  assert.equal(penalidadeValida(null, 'Quad Prize'), false);
});

test('Quad Prize num evento de Magic não existe', () => {
  assert.equal(penalidadeValida('Pokémon', 'Quad Prize'), true);
  assert.equal(penalidadeValida('MTG', 'Quad Prize'), false);
  assert.equal(penalidadeValida('MTG', 'Game Loss'), true);
  assert.equal(penalidadeValida('Pokémon', 'Inventada'), false);
});

test('a lista devolvida é uma cópia: quem mexe nela não corrompe a regra', () => {
  const uma = penalidadesDe('Pokémon');
  uma.push('Banimento Eterno');
  assert.equal(penalidadesDe('Pokémon').includes('Banimento Eterno'), false);
});

// ── Quem arbitra, e com que autoridade ──────────────────────────────────────

test('juiz escalado arbitra sem gerenciar o evento', () => {
  // Esta é A regra do papel: se um dia `julgaMesa` e `gerenciaEvento` derem a
  // mesma resposta para o juiz, ele ganhou de graça gerar rodada e mexer no
  // elenco. O teste existe para esse dia não passar em silêncio.
  const juiz = { papel: null, escalado: true };
  assert.equal(julgaMesa(juiz), true);
  assert.equal(gerenciaEvento(juiz.papel), false);
});

test('quem gerencia o evento arbitra sem estar na escala', () => {
  for (const papel of ['dono', 'dono-liga', 'equipe']) {
    assert.equal(julgaMesa({ papel, escalado: false }), true, papel);
  }
});

test('jogador comum não arbitra', () => {
  assert.equal(julgaMesa({ papel: null, escalado: false }), false);
  // `escalado` só vale como `true` de verdade: um valor vindo torto do banco
  // (string vazia, 0, undefined) não pode abrir a mesa.
  for (const torto of [undefined, null, 0, '', 'sim']) {
    assert.equal(julgaMesa({ papel: null, escalado: torto }), false, String(torto));
  }
});

test('a autoridade do lançamento diz quem lançou, e organizador vence juiz', () => {
  assert.equal(autoridadeDoLancamento({ papel: 'dono', escalado: false }), 'organizador');
  assert.equal(autoridadeDoLancamento({ papel: null, escalado: true }), 'juiz');
  assert.equal(autoridadeDoLancamento({ papel: null, escalado: false }), 'jogador');
  // Organizador que também está na escala assina como organizador: é o papel
  // mais forte que ele tem naquele evento.
  assert.equal(autoridadeDoLancamento({ papel: 'dono', escalado: true }), 'organizador');
});

test('organizador e juiz lançam confirmado; jogador espera aprovação', () => {
  assert.equal(lancaConfirmado('organizador'), true);
  assert.equal(lancaConfirmado('juiz'), true);
  assert.equal(lancaConfirmado('jogador'), false);
});
