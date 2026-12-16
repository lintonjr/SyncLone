const test = require('node:test');
const assert = require('node:assert');
const { formatarMoeda, emCentavos } = require('../src/lib/moeda');

// O histórico da OS mostrava "R$ 1500.00" para quem confere o que foi pago:
// o DECIMAL do MySQL chega como texto e ia cru para a frase.

test('moeda: formata o texto que vem do banco', () => {
  assert.strictEqual(formatarMoeda('1500.00'), 'R$ 1.500,00');
  assert.strictEqual(formatarMoeda('900.00'), 'R$ 900,00');
});

test('moeda: separa o milhar', () => {
  assert.strictEqual(formatarMoeda('1234567.89'), 'R$ 1.234.567,89');
});

test('moeda: completa os centavos', () => {
  assert.strictEqual(formatarMoeda('10.5'), 'R$ 10,50');
  assert.strictEqual(formatarMoeda(0), 'R$ 0,00');
});

test('moeda: aceita vírgula, que é como a pessoa digita', () => {
  assert.strictEqual(formatarMoeda('1500,50'), 'R$ 1.500,50');
});

test('moeda: sem valor vira travessão, não "R$ NaN"', () => {
  assert.strictEqual(formatarMoeda(null), '—');
  assert.strictEqual(formatarMoeda(undefined), '—');
  assert.strictEqual(formatarMoeda(''), '—');
  assert.strictEqual(formatarMoeda('abc'), '—');
});

test('moeda: dinheiro é inteiro, não float', () => {
  // 0.1 + 0.2 não pode decidir quanto a loja paga
  assert.strictEqual(emCentavos('0.10'), 10);
  assert.strictEqual(emCentavos('0.20'), 20);
  assert.strictEqual(formatarMoeda('0.30'), 'R$ 0,30');
});
