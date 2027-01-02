/**
 * A classe CSS do estilo de nome de alguém.
 *
 * Espelha a lista fechada de `backend/src/lib/estilosDeNome.js`: o servidor é
 * quem valida, e aqui só se decide o que pintar. Chave desconhecida — vinda de
 * um banco mais novo que a tela — não vira classe, e o nome sai normal em vez
 * de sair sem cor nenhuma por causa de uma classe que não existe no CSS.
 */
export const ESTILOS_DE_NOME = [
  'dourado',
  'prata',
  'bronze',
  'esmeralda',
  'safira',
  'rubi',
  'ametista',
  'arco-iris',
] as const;

export type EstiloDeNome = (typeof ESTILOS_DE_NOME)[number];

export function classeDoNome(estilo: string | null | undefined): string {
  return estilo && (ESTILOS_DE_NOME as readonly string[]).includes(estilo) ? `nome-${estilo}` : '';
}
