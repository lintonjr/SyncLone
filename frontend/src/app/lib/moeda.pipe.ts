import { Pipe, PipeTransform } from '@angular/core';
import { emCentavos } from './proposta';

/**
 * Dinheiro do jeito que se lê no balcão: R$ 1.500,00.
 *
 *   {{ a.valor_credito | moeda }}   R$ 900,00
 *   {{ null | moeda }}              —
 *
 * Existe porque o valor vinha do banco como texto ("1500.00") e era
 * interpolado cru numa chave de tradução, saindo `R$ 1500.00` — ponto no lugar
 * da vírgula e sem separador de milhar — na proposta que o cliente abre no
 * celular e na confirmação do aceite.
 *
 * O formato é sempre o brasileiro, mesmo com a interface em inglês: o valor é
 * em real, e trocar a pontuação conforme o idioma só atrapalha quem confere a
 * quantia. Passa por `emCentavos` em vez de `Number` porque daqui para dentro
 * dinheiro é inteiro — `0.1 + 0.2` não decide quanto a loja paga a ninguém.
 */
export function formatarMoeda(valor: string | number | null | undefined): string {
  const centavos = emCentavos(valor);
  if (centavos === null) return '—';
  const inteiros = Math.trunc(centavos / 100).toLocaleString('pt-BR');
  const resto = String(centavos % 100).padStart(2, '0');
  return `R$ ${inteiros},${resto}`;
}

/** O mesmo, para template. Fora dele — num diálogo montado no componente —
    chame `formatarMoeda` direto. */
@Pipe({ name: 'moeda' })
export class MoedaPipe implements PipeTransform {
  transform(valor: string | number | null | undefined): string {
    return formatarMoeda(valor);
  }
}
