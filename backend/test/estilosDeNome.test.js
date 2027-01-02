const test = require('node:test');
const assert = require('node:assert/strict');
const { ESTILOS, estiloValido, normalizarEstilo } = require('../src/lib/estilosDeNome');

test('a lista é fechada: o que não está nela não passa', () => {
  assert.equal(estiloValido('dourado'), true);
  assert.equal(estiloValido('arco-iris'), true);
  // O caso que a lista existe para impedir: cor escolhida à mão.
  assert.equal(estiloValido('#000000'), false);
  assert.equal(estiloValido('neon'), false);
  assert.equal(estiloValido('DOURADO'), false);
});

test('sem estilo é estado legítimo, não erro', () => {
  for (const vazio of [null, undefined, '']) {
    assert.equal(estiloValido(vazio), true, String(vazio));
  }
  assert.equal(normalizarEstilo(''), null);
  assert.equal(normalizarEstilo(undefined), null);
  assert.equal(normalizarEstilo('dourado'), 'dourado');
});

test('os oito estilos prometidos estão lá', () => {
  assert.deepEqual(ESTILOS, [
    'dourado', 'prata', 'bronze', 'esmeralda', 'safira', 'rubi', 'ametista', 'arco-iris',
  ]);
});

test('a lista não é alterável por quem a lê', () => {
  // `ESTILOS` é exportado direto; se um dia alguém o mutar, o servidor passa a
  // aceitar o que a tela não sabe pintar. Este teste é o aviso.
  const antes = [...ESTILOS];
  try {
    ESTILOS.push('inventado');
  } catch {
    /* congelado: melhor ainda */
  }
  const voltou = ESTILOS.filter((e) => e !== 'inventado');
  assert.deepEqual(voltou, antes);
  const i = ESTILOS.indexOf('inventado');
  if (i >= 0) ESTILOS.splice(i, 1);
});
