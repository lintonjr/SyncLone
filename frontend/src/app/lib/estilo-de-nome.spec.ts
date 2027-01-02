import { classeDoNome, ESTILOS_DE_NOME } from './estilo-de-nome';

/**
 * A ponte entre a chave gravada no banco e a classe do CSS.
 *
 * O que ela protege é o caso de um banco mais novo que a tela: chave que esta
 * versão não conhece não pode virar `nome-sei-la-o-que`, uma classe que não
 * existe no CSS — o nome sairia sem cor e ninguém saberia por quê.
 */
describe('classeDoNome', () => {
  it('monta a classe dos estilos que existem', () => {
    expect(classeDoNome('dourado')).toBe('nome-dourado');
    expect(classeDoNome('arco-iris')).toBe('nome-arco-iris');
    for (const e of ESTILOS_DE_NOME) {
      expect(classeDoNome(e)).toBe(`nome-${e}`);
    }
  });

  it('sem estilo é o normal: classe nenhuma', () => {
    expect(classeDoNome(null)).toBe('');
    expect(classeDoNome(undefined)).toBe('');
    expect(classeDoNome('')).toBe('');
  });

  it('chave desconhecida não vira classe', () => {
    expect(classeDoNome('neon')).toBe('');
    expect(classeDoNome('#d4af37')).toBe('');
    expect(classeDoNome('DOURADO')).toBe('');
  });
});
