import { MoedaPipe } from './moeda.pipe';

describe('MoedaPipe', () => {
  const moeda = new MoedaPipe();

  it('formata o que vem do banco, que é texto com ponto', () => {
    expect(moeda.transform('900.00')).toBe('R$ 900,00');
    expect(moeda.transform('1500.00')).toBe('R$ 1.500,00');
  });

  it('separa o milhar', () => {
    expect(moeda.transform('1234567.89')).toBe('R$ 1.234.567,89');
  });

  it('aceita vírgula, que é como a pessoa digita', () => {
    expect(moeda.transform('1500,50')).toBe('R$ 1.500,50');
  });

  it('completa os centavos', () => {
    expect(moeda.transform('10.5')).toBe('R$ 10,50');
    expect(moeda.transform(0)).toBe('R$ 0,00');
  });

  it('vira travessão quando não há valor', () => {
    expect(moeda.transform(null)).toBe('—');
    expect(moeda.transform(undefined)).toBe('—');
    expect(moeda.transform('')).toBe('—');
    expect(moeda.transform('abc')).toBe('—');
  });
});
