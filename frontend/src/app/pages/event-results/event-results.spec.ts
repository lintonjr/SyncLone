import { TestBed } from '@angular/core/testing';
import { EventResultsComponent } from './event-results';
import { umEvento, umaMesa, umaRodada } from '../../testing/fixtures';
import { I18nService } from '../../i18n/i18n';

/**
 * A aba de resultados tem o histórico inteiro: sete rodadas de cinquenta mesas
 * são mil linhas numa página só. Recolher é o que a torna utilizável — e é
 * comportamento de template, que nenhum teste de serviço pega.
 */
function montar(qtdRodadas = 3) {
  const rodadas = Array.from({ length: qtdRodadas }, (_, i) => ({
    ...umaRodada({ id: `r${i + 1}`, round_number: i + 1, status: 'completed' }),
    pairings: [umaMesa({ id: `m${i}a` }), umaMesa({ id: `m${i}b` })],
  }));
  const fixture = TestBed.createComponent(EventResultsComponent);
  fixture.componentRef.setInput('ev', umEvento({ pod_size: 2 }));
  fixture.componentRef.setInput('isOwner', true);
  fixture.componentRef.setInput('rounds', rodadas);
  fixture.detectChanges();
  TestBed.inject(I18nService).lang.set('pt-BR');
  return fixture;
}

describe('EventResultsComponent', () => {
  it('nasce com tudo aberto: a aba existe para ser lida', async () => {
    const fixture = montar();
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.tudoRecolhido()).toBe(false);
    expect(html.querySelectorAll('tbody tr').length).toBe(6);
  });

  it('recolhe uma rodada sem mexer nas outras', async () => {
    const fixture = montar();
    await fixture.whenStable();
    const c = fixture.componentInstance;

    c.alternarRodada('r2');
    fixture.detectChanges();

    expect(c.estaRecolhida('r2')).toBe(true);
    expect(c.estaRecolhida('r1')).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(4);
  });

  it('o mesmo clique abre de volta', async () => {
    const fixture = montar();
    await fixture.whenStable();
    const c = fixture.componentInstance;

    c.alternarRodada('r1');
    c.alternarRodada('r1');
    fixture.detectChanges();

    expect(c.estaRecolhida('r1')).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(6);
  });

  it('recolher todas e abrir todas é o mesmo botão', async () => {
    const fixture = montar();
    await fixture.whenStable();
    const c = fixture.componentInstance;

    c.alternarTodas();
    fixture.detectChanges();
    expect(c.tudoRecolhido()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(0);

    c.alternarTodas();
    fixture.detectChanges();
    expect(c.tudoRecolhido()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(6);
  });

  it('a rodada recolhida diz quantas mesas esconde', async () => {
    const fixture = montar();
    await fixture.whenStable();
    fixture.componentInstance.alternarRodada('r1');
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.rt-resumo')?.textContent,
    ).toContain('2');
  });
});
