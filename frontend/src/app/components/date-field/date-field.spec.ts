import { TestBed } from '@angular/core/testing';
import { DateFieldComponent } from './date-field';
import { I18nService } from '../../i18n/i18n';

/**
 * O calendário da casa.
 *
 * Ele existe porque o do navegador abre no idioma do sistema operacional, com
 * os botões e as cores dele. Estes testes cuidam do que quebraria em silêncio:
 * o idioma, o contrato `YYYY-MM-DD` e a grade do mês.
 */
function montar(valor = '', lang: 'pt-BR' | 'en' = 'pt-BR') {
  const fixture = TestBed.createComponent(DateFieldComponent);
  fixture.componentRef.setInput('valor', valor);
  TestBed.inject(I18nService).lang.set(lang);
  fixture.detectChanges();
  return fixture;
}

describe('DateFieldComponent', () => {
  it('fala o idioma do app, não o do sistema', async () => {
    const pt = montar('2027-01-15');
    pt.componentInstance.abrirOuFechar();
    pt.detectChanges();
    expect(pt.componentInstance.tituloDoMes().toLowerCase()).toContain('janeiro');
    expect(pt.componentInstance.diasDaSemana()[0].toLowerCase()).toContain('dom');

    const en = montar('2027-01-15', 'en');
    expect(en.componentInstance.tituloDoMes().toLowerCase()).toContain('january');
  });

  it('abre no mês da data escolhida', async () => {
    const fixture = montar('2027-03-20');
    await fixture.whenStable();
    expect(fixture.componentInstance.tituloDoMes().toLowerCase()).toContain('março');
  });

  it('a grade tem 42 casas e marca o mês corrente', async () => {
    const fixture = montar('2027-01-15');
    await fixture.whenStable();
    const grade = fixture.componentInstance.grade();

    expect(grade.length).toBe(42);
    expect(grade.filter((d) => d.doMes).length).toBe(31); // janeiro
    // A primeira casa é o domingo da semana do dia 1º.
    expect(grade[0].valor).toBe('2026-12-27');
  });

  it('devolve YYYY-MM-DD, sem passar por fuso', async () => {
    const fixture = montar('2027-01-15');
    const c = fixture.componentInstance;
    const escolhas: string[] = [];
    c.escolhido.subscribe((v) => escolhas.push(v));

    c.abrirOuFechar();
    fixture.detectChanges();
    const dia15 = c.grade().find((d) => d.dia === 15 && d.doMes)!;
    c.escolher(dia15);

    expect(escolhas).toEqual(['2027-01-15']);
    // E o calendário fecha: escolher é o fim da tarefa.
    expect(c.aberto()).toBe(false);
  });

  it('limpar devolve vazio, para a data poder ser desfeita', async () => {
    const fixture = montar('2027-01-15');
    const c = fixture.componentInstance;
    const escolhas: string[] = [];
    c.escolhido.subscribe((v) => escolhas.push(v));

    c.limpar();
    expect(escolhas).toEqual(['']);
  });

  it('navegar de mês não muda a data escolhida', async () => {
    const fixture = montar('2027-01-15');
    const c = fixture.componentInstance;
    const escolhas: string[] = [];
    c.escolhido.subscribe((v) => escolhas.push(v));

    c.mudarMes(1);
    fixture.detectChanges();

    expect(c.tituloDoMes().toLowerCase()).toContain('fevereiro');
    expect(escolhas).toEqual([]);
  });

  it('vira o ano ao passar de dezembro', async () => {
    const fixture = montar('2027-12-10');
    await fixture.whenStable();
    fixture.componentInstance.mudarMes(1);
    expect(fixture.componentInstance.tituloDoMes()).toContain('2028');
  });
});
