import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EventDetailComponent } from './event-detail';
import { environment } from '../../../environments/environment';
import { I18nService } from '../../i18n/i18n';

/**
 * O que esta spec guarda é uma coisa só, e ela é de experiência de uso.
 *
 * Todo o template vive dentro de um `@if (loading())`. Ligar esse sinal destrói o
 * conteúdo inteiro para mostrar o spinner, e o navegador perde a posição da
 * rolagem: a página volta montada do zero lá em cima. Quem aprova resultado num
 * torneio cheio aprova vários seguidos, e a cada clique precisava rolar de volta
 * até onde estava.
 *
 * Então a regra é: ação feita NA lista nunca acende o `loading`.
 */
const ID = 'e1';

/**
 * O jsdom não tem `EventSource`, e o `ngOnInit` abre o stream SSE. Sem este dublê
 * cada montagem deixa um erro solto na saída — e suíte que imprime erro em teste
 * verde é suíte que ensina a ignorar erro.
 */
class EventSourceFalso {
  onmessage: ((e: MessageEvent) => void) | null = null;
  close() {}
}
beforeAll(() => {
  (globalThis as Record<string, unknown>)['EventSource'] = EventSourceFalso;
});

function umEvento() {
  return {
    id: ID,
    name: 'Torneio',
    status: 'ongoing',
    current_round: 1,
    players: [],
    rounds: [],
    pairings: [],
    clans: [],
    clan_standings: [],
    league_organizer_ids: [],
  };
}

function montar() {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  TestBed.inject(I18nService).lang.set('pt-BR');
  const http = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(EventDetailComponent);
  fixture.componentRef.setInput('id', ID);
  fixture.detectChanges();

  // A carga inicial: essa PODE acender o spinner, e deve.
  http.expectOne(`${environment.apiUrl}/events/${ID}`).flush(umEvento());
  return { fixture, comp: fixture.componentInstance, http };
}

describe('EventDetailComponent · a lista não é jogada fora', () => {
  it('aprovar resultado não acende o spinner', () => {
    const { comp, http } = montar();
    expect(comp.loading()).toBe(false);

    comp.approveResult('m1');
    http.expectOne(`${environment.apiUrl}/events/${ID}/pairings/m1/approve`).flush({});

    // O momento que importa: a aprovação voltou, o refetch ainda não. Com `load`
    // o spinner estaria aceso aqui e a página já teria sido desmontada.
    expect(comp.loading()).toBe(false);

    http.expectOne(`${environment.apiUrl}/events/${ID}`).flush(umEvento());
    expect(comp.loading()).toBe(false);
  });

  it('lançar resultado também não, e fecha o modal', () => {
    const { comp, http } = montar();

    comp.submitResult('m1', 'player1');
    http.expectOne(`${environment.apiUrl}/events/${ID}/pairings/m1`).flush({});
    expect(comp.loading()).toBe(false);
    expect(comp.resultModal()).toBeNull();

    http.expectOne(`${environment.apiUrl}/events/${ID}`).flush(umEvento());
    expect(comp.loading()).toBe(false);
  });

  it('a carga inicial, essa sim, mostra o spinner', () => {
    // O contraste importa: o spinner não é um defeito, é certo na primeira carga.
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(I18nService).lang.set('pt-BR');
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(EventDetailComponent);
    fixture.componentRef.setInput('id', ID);

    expect(fixture.componentInstance.loading()).toBe(true);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/events/${ID}`).flush(umEvento());
    expect(fixture.componentInstance.loading()).toBe(false);
  });
});
