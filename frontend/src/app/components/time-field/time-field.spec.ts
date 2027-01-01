import { TestBed } from '@angular/core/testing';
import { TimeFieldComponent, mascararHora } from './time-field';
import { I18nService } from '../../i18n/i18n';

function montar(valor = '') {
  const fixture = TestBed.createComponent(TimeFieldComponent);
  fixture.componentRef.setInput('valor', valor);
  TestBed.inject(I18nService).lang.set('pt-BR');
  fixture.detectChanges();
  return fixture;
}

describe('TimeFieldComponent', () => {
  it('oferece as meias horas da janela em que loja abre', async () => {
    const c = montar().componentInstance;
    expect(c.horarios[0]).toBe('08:00');
    expect(c.horarios.at(-1)).toBe('23:30');
    expect(c.horarios).toContain('19:00');
    expect(c.horarios.length).toBe(32);
  });

  it('põe os dois pontos enquanto se digita', () => {
    // É o caso do print: digitar 1420 tem que virar 14:20.
    expect(mascararHora('1')).toBe('1');
    expect(mascararHora('14')).toBe('14');
    expect(mascararHora('142')).toBe('14:2');
    expect(mascararHora('1420')).toBe('14:20');
    expect(mascararHora('')).toBe('');
  });

  it('hora impossível empurra o dígito para os minutos', () => {
    // Quem digita 9 e depois 3 queria 09:3x, não as 93 horas.
    expect(mascararHora('93')).toBe('09:3');
    expect(mascararHora('930')).toBe('09:30');
    expect(mascararHora('2359')).toBe('23:59');
  });

  it('minuto acima de 59 não entra', () => {
    expect(mascararHora('1299')).toBe('12:9');
    expect(mascararHora('1260')).toBe('12:6');
  });

  it('aceita texto já pontuado e ignora o que não é dígito', () => {
    expect(mascararHora('19:30')).toBe('19:30');
    expect(mascararHora('19h30')).toBe('19:30');
    expect(mascararHora('abc')).toBe('');
  });

  it('só manda para o formulário quando a hora está completa', async () => {
    const c = montar().componentInstance;
    const horas: string[] = [];
    c.escolhido.subscribe((h) => horas.push(h));

    c.digitou('1');
    c.digitou('14');
    c.digitou('142');
    expect(horas).toEqual([]);

    c.digitou('1420');
    expect(horas).toEqual(['14:20']);
    // E o campo mostra a máscara, não o que foi teclado.
    expect(c.texto()).toBe('14:20');
  });

  it('apagar o campo limpa a hora', async () => {
    const c = montar('19:00').componentInstance;
    const horas: string[] = [];
    c.escolhido.subscribe((h) => horas.push(h));

    c.digitou('');
    expect(horas).toEqual(['']);
  });

  it('apagar para trás funciona: de 14:2 sobra 14, não 14:', () => {
    // Máscara que remonta o que se acabou de apagar é máscara que prende.
    expect(mascararHora('14:')).toBe('14');
  });

  it('escolher na lista fecha a lista', async () => {
    const c = montar().componentInstance;
    c.abrirOuFechar();
    c.escolher('14:00');
    expect(c.aberto()).toBe(false);
  });
});
