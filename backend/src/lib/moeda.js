/**
 * Dinheiro do jeito que se lê no balcão: R$ 1.500,00.
 *
 * O MySQL devolve DECIMAL como texto ("1500.00"), e isso ia cru para o
 * histórico da OS — que mostrava "R$ 1500.00 · 60% / 50%" na tela de quem
 * confere o que foi pago.
 *
 * Espelha `frontend/src/app/lib/moeda.pipe.ts`: mesmo formato brasileiro,
 * mesma travessia por centavos inteiros em vez de float, porque `0.1 + 0.2`
 * não decide quanto a loja paga a ninguém. Os dois existem separados porque
 * não há código compartilhado entre as pontas; se um mudar, o outro muda
 * junto.
 *
 * O histórico já gravado não é reescrito: é registro de auditoria, e um
 * formato diferente em linhas antigas incomoda menos que mexer no passado.
 */
function emCentavos(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  const texto = String(valor).trim().replace(',', '.');
  if (!/^-?\d+(\.\d{1,2})?$/.test(texto)) return null;
  const negativo = texto.startsWith('-');
  const [inteira, decimal = ''] = texto.replace('-', '').split('.');
  const total = Number(inteira) * 100 + Number(decimal.padEnd(2, '0'));
  return negativo ? -total : total;
}

function formatarMoeda(valor) {
  const centavos = emCentavos(valor);
  if (centavos === null) return '—';
  const sinal = centavos < 0 ? '-' : '';
  const abs = Math.abs(centavos);
  const inteiros = Math.trunc(abs / 100).toLocaleString('pt-BR');
  const resto = String(abs % 100).padStart(2, '0');
  return `${sinal}R$ ${inteiros},${resto}`;
}

module.exports = { formatarMoeda, emCentavos };
