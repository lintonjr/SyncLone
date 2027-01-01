import { TestBed } from '@angular/core/testing';
import { TimeFieldComponent } from './time-field';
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

  it('aceita o que foi digitado quando é hora de verdade', async () => {
    const c = montar().componentInstance;
    const horas: string[] = [];
    c.escolhido.subscribe((h) => horas.push(h));

    c.digitou('9:05'); // completa o zero
    c.digitou('19:30');
    expect(horas).toEqual(['09:05', '19:30']);
  });

  it('não deixa passar hora que não existe nem texto pela metade', async () => {
    const c = montar().componentInstance;
    const horas: string[] = [];
    c.escolhido.subscribe((h) => horas.push(h));

    c.digitou('25:00');
    c.digitou('12:99');
    c.digitou('1');
    c.digitou('abc');
    expect(horas).toEqual([]);
  });

  it('apagar o campo limpa a hora', async () => {
    const c = montar('19:00').componentInstance;
    const horas: string[] = [];
    c.escolhido.subscribe((h) => horas.push(h));

    c.digitou('');
    expect(horas).toEqual(['']);
  });

  it('escolher na lista fecha a lista', async () => {
    const c = montar().componentInstance;
    c.abrirOuFechar();
    c.escolher('14:00');
    expect(c.aberto()).toBe(false);
  });
});
