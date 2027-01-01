import { TestBed } from '@angular/core/testing';
import { JudgePanelComponent } from './judge-panel';
import { umEvento, umaMesa } from '../../testing/fixtures';
import { I18nService } from '../../i18n/i18n';

/**
 * A barra de arbitragem de uma mesa.
 *
 * O que estes testes protegem é a lista de penalidades (que depende do jogo) e
 * a regra do relato obrigatório — as duas coisas que, se quebrarem, só aparecem
 * quando um juiz estiver com o salão esperando.
 */
function montar(jogo: string, mesa = umaMesa(), registro: unknown = null) {
  const fixture = TestBed.createComponent(JudgePanelComponent);
  fixture.componentRef.setInput('ev', umEvento({ game: jogo }));
  fixture.componentRef.setInput('pairing', mesa);
  fixture.componentRef.setInput('registro', registro);
  fixture.componentRef.setInput('meuId', 'u1');
  fixture.detectChanges();
  TestBed.inject(I18nService).lang.set('pt-BR');
  return fixture;
}

describe('JudgePanelComponent', () => {
  it('oferece a escala de prêmios em Pokémon e não nos outros jogos', async () => {
    const poke = montar('Pokémon');
    await poke.whenStable();
    expect(poke.componentInstance.tipos()).toContain('Quad Prize');

    const mtg = montar('MTG');
    await mtg.whenStable();
    expect(mtg.componentInstance.tipos()).not.toContain('Quad Prize');
    expect(mtg.componentInstance.tipos()).toContain('Game Loss');
  });

  it('não deixa aplicar penalidade sem relato', async () => {
    const fixture = montar('Pokémon');
    await fixture.whenStable();
    const c = fixture.componentInstance;

    c.abrirPenalidade();
    fixture.detectChanges();
    expect(c.podeAplicar()).toBe(false);

    c.descricao.set('ab'); // menos que o mínimo do servidor
    expect(c.podeAplicar()).toBe(false);

    c.descricao.set('Mexeu nas cartas do adversário');
    expect(c.podeAplicar()).toBe(true);
  });

  it('o pedido de penalidade leva jogador, tipo, relato e a mesa', async () => {
    const fixture = montar('Pokémon', umaMesa({ id: 'm9', player1_id: 'p1', player2_id: 'p2' }));
    await fixture.whenStable();
    const c = fixture.componentInstance;

    const pedidos: unknown[] = [];
    c.penalizar.subscribe((p) => pedidos.push(p));

    c.abrirPenalidade();
    c.descricao.set('  Atraso de 10 minutos  ');
    c.tipo.set('Warning');
    c.aplicar();

    expect(pedidos).toEqual([
      {
        event_player_id: 'p1',
        tipo: 'Warning',
        descricao: 'Atraso de 10 minutos',
        pairing_id: 'm9',
      },
    ]);
    // O formulário fecha: a mesa volta a ser mesa.
    expect(c.abrindoPenalidade()).toBe(false);
  });

  it('o tempo extra respeita o teto, e o zero vale porque é o apagar', async () => {
    // Zero não é valor inválido: é como o juiz tira uma extensão lançada errado.
    const fixture = montar('MTG');
    await fixture.whenStable();
    const c = fixture.componentInstance;

    const lancados: number[] = [];
    c.tempoExtra.subscribe((m) => lancados.push(m));

    c.minutos.set(90);
    c.lancarTempo();
    c.minutos.set(-3);
    c.lancarTempo();
    c.minutos.set(7);
    c.lancarTempo();
    c.minutos.set(0);
    c.lancarTempo();

    expect(lancados).toEqual([7, 0]);
  });

  it('mostra a extensão anotada no registro, e não no cronômetro', async () => {
    const registro = {
      penalties: [],
      tables: [
        {
          pairing_id: 'm1',
          extra_minutes: 8,
          extra_at: null,
          extra_by_name: 'Juiz',
          result_by_name: null,
          result_by_role: null,
        },
      ],
    };
    const fixture = montar('MTG', umaMesa({ id: 'm1' }), registro);
    await fixture.whenStable();

    expect(fixture.componentInstance.extraMinutos()).toBe(8);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('8');
  });
});
