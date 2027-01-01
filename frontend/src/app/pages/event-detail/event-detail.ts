import {
  Component,
  ElementRef,
  effect,
  inject,
  signal,
  input,
  viewChild,
  OnInit,
  OnDestroy,
  computed,
} from '@angular/core';
import { I18nService, mensagemDeErro } from '../../i18n/i18n';
import { DialogService } from '../../services/dialog';
import { CommonModule } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import {
  EventService,
  TournamentEvent,
  Player,
  Round,
  Pairing,
  ClanStanding,
  EventPlayerHistory,
} from '../../services/event';
import { AuthService } from '../../services/auth';
import { environment } from '../../../environments/environment';
import { phantomNameGenerator } from './phantom-names';
import { EventStandingsComponent } from '../event-standings/event-standings';
import { EventMyRoundComponent } from '../event-my-round/event-my-round';
import { EventShareComponent } from '../event-share/event-share';
import { EventAddPlayerComponent, NovoJogador } from '../event-add-player/event-add-player';
import { EventResultComponent } from '../event-result/event-result';
import { EventClanEnrollComponent, InscricaoDeCla } from '../event-clan-enroll/event-clan-enroll';
import { EventPairingsComponent } from '../event-pairings/event-pairings';
import { EventResultsComponent } from '../event-results/event-results';
import { DataEventoPipe } from '../../lib/data-evento.pipe';
import { ArbitragemService, RegistroDeArbitragem } from '../../services/arbitragem';
import { PedidoDePenalidade } from '../../components/judge-panel/judge-panel';
import { UserSearchComponent } from '../../components/user-search/user-search';

@Component({
  selector: 'app-event-detail',
  imports: [
    CommonModule,
    RouterLink,
    DataEventoPipe,
    EventStandingsComponent,
    EventPairingsComponent,
    EventResultsComponent,
    EventMyRoundComponent,
    EventShareComponent,
    EventAddPlayerComponent,
    EventResultComponent,
    EventClanEnrollComponent,
    UserSearchComponent,
  ],
  templateUrl: './event-detail.html',
  styleUrl: './event-detail.scss',
})
export class EventDetailComponent implements OnInit, OnDestroy {
  i18n = inject(I18nService);
  id = input<string>('');
  private eventSvc = inject(EventService);
  private arbSvc = inject(ArbitragemService);
  private router = inject(Router);
  private dialog = inject(DialogService);
  auth = inject(AuthService);
  apiUrl = environment.apiUrl.replace('/api', '');

  event = signal<TournamentEvent | null>(null);
  // O histórico do elenco: vazio para quem não gerencia o evento, porque a rota
  // que o serve é fechada — ela nomeia quem agiu.
  historico = signal<EventPlayerHistory[]>([]);
  /** O registro de arbitragem. Nulo para quem não pode vê-lo — a rota é fechada. */
  registro = signal<RegistroDeArbitragem | null>(null);
  loading = signal(true);
  tab = signal<'standings' | 'pairings' | 'results' | 'myround'>('standings');
  actionLoading = signal(false);
  error = signal('');
  resultModal = signal<{ pairing: Pairing } | null>(null);
  addPlayerModal = signal(false);
  addPlayerLoading = signal(false);
  addPlayerError = signal('');

  phantomLoading = signal(false);

  qrModal = signal(false);

  private randomName = phantomNameGenerator();

  /**
   * Massa de teste: quantos jogadores fictícios criar. Também era só um número
   * num modal, e também virou prompt.
   */
  async openPhantomModal() {
    const quantos = await this.dialog.prompt({
      titulo: this.i18n.t('event.addPhantomModal'),
      mensagem: this.i18n.t('event.phantomHelp'),
      valor: '8',
      tipo: 'number',
      min: 1,
      max: 100,
      confirmar: this.i18n.t('event.addPhantom'),
    });
    const n = Math.max(1, Math.min(Number(quantos) || 0, 100));
    if (!quantos || !n) return;

    this.phantomLoading.set(true);
    const nomes = Array.from({ length: n }, () => this.randomName());
    let feitos = 0;
    const terminou = () => {
      if (++feitos < n) return;
      this.load();
      this.phantomLoading.set(false);
    };
    for (const nome of nomes) {
      this.eventSvc.addPlayer(this.id(), { display_name: nome }).subscribe({
        next: terminou,
        error: terminou,
      });
    }
  }

  // "Owner" na tela é quem organiza o evento: quem o criou ou o time da liga dele
  // (dono e co-organizadores). A permissão de verdade é conferida no servidor.
  isOwner = computed(() => {
    const user = this.auth.currentUser();
    const ev = this.event();
    if (!user || !ev) return false;
    return ev.owner_id === user.id || !!ev.league_organizer_ids?.includes(user.id);
  });

  // Apagar leva os resultados junto: só quem criou o evento ou o dono da liga.
  canDelete = computed(() => {
    const user = this.auth.currentUser();
    const ev = this.event();
    return !!(user && ev && (ev.owner_id === user.id || ev.league_owner_id === user.id));
  });

  /** A inscrição de quem está logado, em qualquer status, ou undefined. */
  minhaInscricao = computed(() => {
    const user = this.auth.currentUser();
    if (!user) return undefined;
    return this.event()?.players?.find((p) => p.user_id === user.id);
  });

  /**
   * Inscrito *e ainda na disputa*.
   *
   * Olhava só a existência da linha, e a linha de quem sai continua lá (os
   * pareamentos apontam para ela). O resultado era o botão "Sair do evento"
   * continuar aparecendo para quem já tinha saído — um clique que repetiria o
   * drop e, se virasse "Entrar", bateria no 409 do servidor.
   */
  isJoined = computed(() => {
    const inscricao = this.minhaInscricao();
    return !!inscricao && inscricao.status !== 'dropped';
  });

  /** Saiu e não volta sozinho: a volta é pela mesa do organizador. */
  euSai = computed(() => this.minhaInscricao()?.status === 'dropped');

  // O servidor já devolve a lista na ordem oficial (pontos, OMW%, GW%, OGW%) —
  // a mesma que semeia os playoffs e alimenta a exportação. Aqui só filtramos.
  sortedStandings = computed(() =>
    (this.event()?.players ?? []).filter((p) => p.status === 'active'),
  );

  pendingPlayers = computed(() =>
    (this.event()?.players ?? []).filter((p) => p.status === 'pending'),
  );

  droppedPlayers = computed(() =>
    (this.event()?.players ?? []).filter((p) => p.status === 'dropped'),
  );

  roundsGrouped = computed(() => {
    const ev = this.event();
    if (!ev?.rounds) return [];
    return ev.rounds.map((r) => ({
      ...r,
      pairings: (ev.pairings ?? []).filter((p) => p.round_id === r.id),
    }));
  });

  // Clã Fronto joga sempre em mesa de 4, mesmo que `pod_size` tenha sido salvo
  // com outro valor: sem esta segunda condição, a tela desenha a mesa de quatro
  // como duelo e esconde os assentos 3 e 4.
  isPodMode = computed(() => (this.event()?.pod_size ?? 2) >= 3 || this.isTeamFormat());

  /* ---------- Clã Fronto ---------- */

  isClanFormat = computed(() => this.event()?.tournament_format === 'clafronto');
  isPartnerFormat = computed(() => this.event()?.tournament_format === 'partner');
  /** Clã Fronto e partner: inscrição por time, mesa de quatro, tabela por time. */
  isTeamFormat = computed(() => this.isClanFormat() || this.isPartnerFormat());
  /** Quatro no Clã Fronto, dois no partner — é o que o formulário desenha. */
  tamanhoDoTime = computed(() => (this.isPartnerFormat() ? 2 : 4));

  /**
   * Os rótulos de time mudam de substantivo entre os dois formatos. Mesma
   * sufixação do modal de inscrição, pela mesma razão: o layout é o mesmo, as
   * palavras é que não.
   */
  chaveDeTime(base: string): string {
    return `event.${base}${this.isPartnerFormat() ? 'Partner' : ''}`;
  }

  championClanName = computed(() => {
    const ev = this.event();
    if (!ev?.champion_clan_id) return null;
    return ev.clans?.find((c) => c.id === ev.champion_clan_id)?.name ?? null;
  });

  clanModal = signal(false);
  clanLoading = signal(false);
  clanError = signal('');

  openClanModal() {
    this.clanError.set('');
    this.clanModal.set(true);
  }

  /** Inscreve o clã que o modal montou. A validação de preenchimento é lá. */
  submitClan(payload: InscricaoDeCla) {
    this.clanLoading.set(true);
    this.clanError.set('');
    this.eventSvc.createClan(this.id(), payload).subscribe({
      next: () => {
        this.load();
        this.clanModal.set(false);
        this.clanLoading.set(false);
      },
      error: (err) => {
        this.clanError.set(mensagemDeErro(this.i18n, err));
        this.clanLoading.set(false);
      },
    });
  }

  async removeClan(clanId: string, nome: string) {
    const ok = await this.dialog.confirm({
      titulo: this.i18n.t('dialog.removeClan'),
      mensagem: this.i18n.t('dialog.removeClanBody', { nome }),
      confirmar: this.i18n.t('dialog.remove'),
      perigo: true,
    });
    if (!ok) return;
    this.eventSvc.deleteClan(this.id(), clanId).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  currentRoundPairings = computed(() => {
    const ev = this.event();
    if (!ev?.rounds?.length) return null;
    const latest = ev.rounds[ev.rounds.length - 1];
    return { round: latest, pairings: (ev.pairings ?? []).filter((p) => p.round_id === latest.id) };
  });

  pendingInCurrentRound = computed(() => this.resultadosPendentes() > 0);

  /** Quantas mesas da rodada atual ainda não têm resultado confirmado. */
  resultadosPendentes = computed(() => {
    const current = this.currentRoundPairings();
    return current
      ? current.pairings.filter((p) => !p.result || p.result_status === 'pending').length
      : 0;
  });

  /**
   * Por que os botões de avançar estão travados, ou vazio se não estão.
   *
   * O botão do mata-mata sumia da tela quando faltava resultado, e o de iniciar a
   * próxima rodada ficava habilitado sem funcionar: o organizador via só um
   * caminho, clicava, e levava um erro. Agora os dois ficam visíveis, desabilitados,
   * e dizem o que falta.
   */
  motivoTravado = computed(() => {
    const faltam = this.resultadosPendentes();
    if (!faltam) return '';
    return this.i18n.t('event.faltamResultados', {
      n: faltam,
      rodada: this.event()?.current_round ?? 0,
    });
  });

  hasPlayoffRound = computed(() => (this.event()?.rounds ?? []).some((r) => r.is_playoff));

  /**
   * O nome da estrutura de mata-mata, para o botão e para o diálogo.
   *
   * É um mapa e não um encadeamento de ternários desde A-13 — e é por ser um
   * mapa que os playoffs de time entraram sem tocar na lógica. As de clã, aliás,
   * nunca tinham sido cadastradas: caíam no genérico "Playoffs" desde que o
   * formato existe.
   */
  private readonly PLAYOFF_LABELS: Record<string, string> = {
    top4: 'playoff.top4',
    top8: 'playoff.top8',
    top16: 'playoff.top16',
    clan2: 'playoff.clan2',
    clan4: 'playoff.clan4',
    partner2: 'playoff.partner2',
    partner4: 'playoff.partner4',
    partner8: 'playoff.partner8',
  };

  playoffLabel = computed(() => {
    const chave = this.PLAYOFF_LABELS[this.event()?.playoff_structure ?? ''];
    return chave ? this.i18n.t(chave) : 'Playoffs';
  });

  /**
   * O botão do mata-mata aparece quando o evento tem estrutura configurada e a
   * chave ainda não começou. Resultado pendente **não** esconde mais o botão: ele
   * fica desabilitado com o motivo (`motivoTravado`).
   */
  canStartPlayoffs = computed(() => {
    const ev = this.event();
    if (!ev || ev.status === 'completed') return false;
    if (!ev.playoff_structure || ev.playoff_structure === 'none') return false;
    return !this.hasPlayoffRound();
  });

  showAdvancePlayoffs = computed(() => {
    const ev = this.event();
    const current = this.currentRoundPairings();
    return !!(ev && ev.status !== 'completed' && current?.round.is_playoff);
  });

  championName = computed(() => {
    const ev = this.event();
    if (!ev?.champion_id) return null;
    return ev.players?.find((p) => p.id === ev.champion_id)?.display_name ?? null;
  });

  myRound = computed(() => {
    const user = this.auth.currentUser();
    const ev = this.event();
    if (!user || !ev?.rounds?.length) return null;
    const latestRound = ev.rounds[ev.rounds.length - 1];
    const pairings = (ev.pairings ?? []).filter((p) => p.round_id === latestRound.id);
    const myPlayer = ev.players?.find((p) => p.user_id === user.id);
    if (!myPlayer) return null;
    const pairing = pairings.find(
      (p) =>
        p.player1_id === myPlayer.id ||
        p.player2_id === myPlayer.id ||
        p.player3_id === myPlayer.id ||
        p.player4_id === myPlayer.id,
    );
    return pairing ? { round: latestRound, pairing, myPlayer } : null;
  });

  // Relógio local: o fim da rodada é derivado de round.created_at + round_minutes,
  // então o servidor não precisa emitir nada a cada segundo — o SSE só avisa quando
  // a rodada em si muda.
  private now = signal(Date.now());
  private clock?: ReturnType<typeof setInterval>;

  roundTimer = computed(() => {
    const ev = this.event();
    const current = this.currentRoundPairings();
    if (!ev || !current || ev.status === 'completed') return null;
    if (current.round.status === 'completed') return null;

    // Rodada pareada mas sem cronômetro: é a janela para os jogadores acharem a
    // mesa. Quem decide encerrá-la é o organizador.
    if (!current.round.timer_started_at) {
      return { waiting: true, over: false, warning: false, label: 'aguardando início' };
    }

    const started = new Date(current.round.timer_started_at).getTime();
    if (Number.isNaN(started)) return null;

    const remaining = started + (ev.round_minutes ?? 50) * 60_000 - this.now();
    const over = remaining <= 0;
    const abs = Math.abs(remaining);
    const mm = Math.floor(abs / 60_000);
    const ss = Math.floor((abs % 60_000) / 1000);
    return {
      waiting: false,
      over,
      warning: !over && remaining <= 5 * 60_000,
      label: `${over ? '+' : ''}${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`,
    };
  });

  startRoundTimer() {
    const current = this.currentRoundPairings();
    if (!current) return;
    this.actionLoading.set(true);
    this.eventSvc.startRoundTimer(this.id(), current.round.id).subscribe({
      next: () => {
        this.load();
        this.actionLoading.set(false);
      },
      error: (err) => {
        this.error.set(mensagemDeErro(this.i18n, err));
        this.actionLoading.set(false);
      },
    });
  }

  exportUrl(type: 'standings' | 'pairings' | 'clans') {
    return this.eventSvc.exportUrl(this.id(), type);
  }

  private streamSub?: Subscription;
  private refreshTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    // Mede a faixa quando ela aparece, quando a janela muda de tamanho e quando
    // o evento carrega — que é quando uma aba a mais pode entrar ("Minha
    // rodada"). `rAF` porque a medida precisa do desenho já feito.
    effect((onCleanup) => {
      const faixa = this.faixaDeAbas()?.nativeElement;
      this.event(); // re-mede quando o evento (e o número de abas) muda
      if (!faixa) return;

      const medir = () =>
        requestAnimationFrame(() => this.abasRolam.set(faixa.scrollWidth > faixa.clientWidth + 1));
      medir();
      const observador = new ResizeObserver(medir);
      observador.observe(faixa);
      onCleanup(() => observador.disconnect());
    });
  }

  ngOnInit() {
    this.load();
    this.streamSub = this.eventSvc.streamEvent(this.id()).subscribe((sinal) => {
      if (sinal === 'deleted') {
        // O evento foi apagado por quem o organiza. Recarregar traria 404, então
        // a tela sai por conta própria em vez de ficar mostrando dados mortos.
        this.error.set('Este evento foi removido pelo organizador.');
        this.router.navigate(['/']);
        return;
      }
      this.agendarRefresh();
    });
    this.clock = setInterval(() => this.now.set(Date.now()), 1000);
  }

  /**
   * Recarrega daqui a pouco, e não agora.
   *
   * Ao iniciar uma rodada, TODOS os celulares do torneio recebem o aviso no mesmo
   * instante e pediam o evento inteiro juntos — quatro consultas cada, contra um
   * pool de dez conexões. Num evento de 64 pessoas é uma rajada de centenas de
   * consultas no mesmo segundo, justamente quando todo mundo está olhando a tela
   * procurando a própria mesa.
   *
   * O atraso aleatório espalha a rajada; o "já tem um agendado" junta vários
   * avisos seguidos numa recarga só, que é o caso de quem lança resultados em
   * sequência.
   */
  private agendarRefresh() {
    if (this.refreshTimer) return;
    this.refreshTimer = setTimeout(
      () => {
        this.refreshTimer = undefined;
        this.refresh();
      },
      300 + Math.random() * 700,
    );
  }

  ngOnDestroy() {
    this.streamSub?.unsubscribe();
    // Sem isto, uma recarga agendada dispararia depois da tela sair.
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    if (this.clock) clearInterval(this.clock);
  }

  load() {
    this.loading.set(true);
    this.eventSvc.getEvent(this.id()).subscribe({
      next: (ev) => {
        this.event.set(ev);
        this.loading.set(false);
        this.loadHistory();
        this.loadArbitragem();
      },
      error: () => this.loading.set(false),
    });
  }

  /**
   * O histórico do elenco, para a caixa dos removidos dizer quem saiu e quando.
   *
   * Só quem gerencia o evento pode ler (a resposta nomeia o autor), então a
   * chamada só sai nesse caso — e um erro aqui não estraga a página: sem
   * histórico a caixa volta a mostrar apenas os nomes.
   */
  private loadHistory() {
    if (!this.isOwner()) return this.historico.set([]);
    this.eventSvc.getEventHistory(this.id()).subscribe({
      next: (h) => this.historico.set(h),
      error: () => this.historico.set([]),
    });
  }

  /**
   * Quem arbitra este torneio: juiz escalado, ou quem organiza (que também vê).
   *
   * É o que decide se a barra do juiz é desenhada. Conveniência, não segurança:
   * cada ação é conferida de novo no servidor, e o registro de penalidades nem
   * chega ao navegador de quem não pode lê-lo.
   */
  /**
   * A faixa de abas rola de verdade? É o que decide a sombra na borda direita.
   *
   * Medido, e não suposto: a sombra anterior era pintada sempre, com uma cor
   * chapada que só funcionaria se atrás da faixa houvesse fundo liso — e o
   * `body` tem um gradiente. Aparecia como um borrão no canto, inclusive com
   * todas as abas visíveis.
   */
  private faixaDeAbas = viewChild<ElementRef<HTMLElement>>('faixaDeAbas');
  abasRolam = signal(false);

  /** Ids já na escala: a busca os mostra marcados em vez de deixar escalar de novo. */
  escalados = computed(() => (this.event()?.judges ?? []).map((j) => j.user_id));

  souJuiz = computed(() => {
    const eu = this.auth.currentUser();
    if (!eu) return false;
    return this.isOwner() || !!this.event()?.judges?.some((j) => j.user_id === eu.id);
  });

  /**
   * O registro fechado: penalidades, relatos e extensões.
   *
   * Só sai a chamada para quem pode — e um 403 aqui não estraga a página: sem
   * registro, a mesa continua desenhada, só sem as anotações.
   */
  private loadArbitragem() {
    if (!this.souJuiz()) return this.registro.set(null);
    this.arbSvc.registro(this.id()).subscribe({
      next: (r) => this.registro.set(r),
      error: () => this.registro.set(null),
    });
  }

  /** Depois de qualquer ação de arbitragem: o evento muda, o registro também. */
  private recarregarArbitragem() {
    this.refresh();
    this.loadArbitragem();
  }

  assumirMesa(pairingId: string) {
    this.arbSvc.assumirMesa(this.id(), pairingId).subscribe({
      next: () => this.recarregarArbitragem(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  soltarMesa(pairingId: string) {
    this.arbSvc.soltarMesa(this.id(), pairingId).subscribe({
      next: () => this.recarregarArbitragem(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  lancarTempoExtra({ pairingId, minutos }: { pairingId: string; minutos: number }) {
    this.arbSvc.tempoExtra(this.id(), pairingId, minutos).subscribe({
      next: () => this.recarregarArbitragem(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  aplicarPenalidade(pedido: PedidoDePenalidade) {
    this.arbSvc.penalizar(this.id(), pedido).subscribe({
      next: () => this.loadArbitragem(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  async revogarPenalidade(id: string) {
    const ok = await this.dialog.confirm({
      titulo: this.i18n.t('judge.penaltyRevoke'),
      mensagem: this.i18n.t('judge.penaltyRevokeConfirm'),
    });
    if (!ok) return;
    this.arbSvc.revogar(this.id(), id).subscribe({
      next: () => this.loadArbitragem(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  /** Escalar e desescalar: do organizador, não do juiz. */
  escalarJuiz(userId: string) {
    this.arbSvc.escalar(this.id(), userId).subscribe({
      next: () => this.recarregarArbitragem(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  async tirarDaEscala(userId: string, nome: string) {
    const ok = await this.dialog.confirm({
      titulo: this.i18n.t('judge.remove'),
      mensagem: this.i18n.t('judge.removeConfirm', { nome }),
    });
    if (!ok) return;
    this.arbSvc.tirarDaEscala(this.id(), userId).subscribe({
      next: () => this.recarregarArbitragem(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  // Silent refetch used when the SSE stream pings that something changed elsewhere —
  // deliberately doesn't touch `loading`, so it never flashes the full-page spinner.
  refresh() {
    this.eventSvc.getEvent(this.id()).subscribe({
      next: (ev) => {
        this.event.set(ev);
        this.loadHistory();
        this.loadArbitragem();
      },
    });
  }

  join() {
    this.actionLoading.set(true);
    this.eventSvc.joinEvent(this.id()).subscribe({
      next: (res: any) => {
        this.load();
        this.actionLoading.set(false);
        if (res?.pending) alert('Solicitação enviada — aguardando aprovação do organizador.');
      },
      error: (err) => {
        this.error.set(mensagemDeErro(this.i18n, err));
        this.actionLoading.set(false);
      },
    });
  }

  /**
   * Sair do torneio.
   *
   * Era a única ação destrutiva desta página sem confirmação — todas as outras
   * (remover, iniciar rodada, desfazer, aprovar, recusar, dropar, encerrar) já
   * passavam por aqui. Um clique tirava o jogador da classificação sem perguntar
   * e sem caminho de volta, e foi exatamente assim que alguém que havia jogado
   * todas as rodadas de uma etapa de liga sumiu do ranking.
   *
   * O erro também passou a aparecer: antes era engolido, então um 400 do
   * servidor (torneio já encerrado, por exemplo) não dizia nada a ninguém.
   */
  async leave() {
    const ok = await this.dialog.confirm({
      titulo: this.i18n.t('dialog.leaveEvent'),
      mensagem: this.i18n.t('dialog.leaveEventBody'),
      confirmar: this.i18n.t('dialog.leave'),
      perigo: true,
    });
    if (!ok) return;

    this.actionLoading.set(true);
    this.eventSvc.leaveEvent(this.id()).subscribe({
      next: () => {
        this.load();
        this.actionLoading.set(false);
      },
      error: (err) => {
        this.error.set(mensagemDeErro(this.i18n, err));
        this.actionLoading.set(false);
      },
    });
  }

  startRound() {
    this.actionLoading.set(true);
    this.eventSvc.startRound(this.id()).subscribe({
      next: () => {
        this.load();
        this.actionLoading.set(false);
        this.tab.set('results');
      },
      error: (err) => {
        this.error.set(mensagemDeErro(this.i18n, err));
        this.actionLoading.set(false);
      },
    });
  }

  /** O modal cuida do placar a partir do que a mesa já tem. */
  openResultModal(pairing: Pairing) {
    this.resultModal.set({ pairing });
  }

  /**
   * Lança um resultado, com ou sem placar.
   *
   * A tradução de "placar escolhido" para "games de cada assento" agora mora em
   * `lib/placar.ts`, com quem monta os botões — aqui só se repassa. Antes era
   * esta função que decidia, e por isso ela nunca conseguia mandar placar num
   * empate: a conta assumia que todo placar tinha um vencedor.
   */
  submitResult(pairingId: string, result: string, games?: { p1: number; p2: number } | null) {
    this.eventSvc.submitResult(this.id(), pairingId, result, games ?? undefined).subscribe({
      next: () => {
        // `refresh` e não `load`: ver o comentário em `approveResult`.
        this.refresh();
        this.resultModal.set(null);
      },
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  /**
   * Aprova o resultado que um jogador reportou.
   *
   * `refresh` e não `load`, e a diferença não é detalhe: `load` acende o
   * `loading`, e o template inteiro vive dentro de um `@if (loading())`. Ligá-lo
   * destrói todo o conteúdo para mostrar o spinner, o navegador perde a posição
   * da rolagem, e a página volta montada do zero lá em cima.
   *
   * Num torneio com muita gente, quem aprova resultado aprova vários seguidos: a
   * cada clique a lista era jogada fora e ele precisava rolar de volta até onde
   * estava. `refresh` troca os dados sem desmontar nada, e as listas já são
   * rastreadas por id — então as linhas são reaproveitadas e a rolagem fica onde
   * estava.
   */
  approveResult(pairingId: string) {
    this.eventSvc.approveResult(this.id(), pairingId).subscribe({
      next: () => this.refresh(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  async startPlayoffs() {
    const ok = await this.dialog.confirm({
      titulo: this.i18n.t('dialog.startPlayoffs'),
      mensagem: this.i18n.t('dialog.startPlayoffsBody', { estrutura: this.playoffLabel() }),
      confirmar: this.i18n.t('dialog.start'),
    });
    if (!ok) return;
    this.actionLoading.set(true);
    this.eventSvc.startPlayoffs(this.id()).subscribe({
      next: () => {
        this.load();
        this.actionLoading.set(false);
        this.tab.set('results');
      },
      error: (err) => {
        this.error.set(mensagemDeErro(this.i18n, err));
        this.actionLoading.set(false);
      },
    });
  }

  advancePlayoffs() {
    this.actionLoading.set(true);
    this.eventSvc.startRound(this.id()).subscribe({
      next: () => {
        this.load();
        this.actionLoading.set(false);
      },
      error: (err) => {
        this.error.set(mensagemDeErro(this.i18n, err));
        this.actionLoading.set(false);
      },
    });
  }

  async undoRound() {
    const ok = await this.dialog.confirm({
      titulo: this.i18n.t('dialog.undoRound', { n: this.event()?.current_round ?? 0 }),
      mensagem: this.i18n.t('dialog.undoRoundBody'),
      confirmar: this.i18n.t('dialog.undo'),
      perigo: true,
    });
    if (!ok) return;
    this.actionLoading.set(true);
    this.eventSvc.undoRound(this.id()).subscribe({
      next: () => {
        this.load();
        this.actionLoading.set(false);
      },
      error: (err) => {
        this.error.set(mensagemDeErro(this.i18n, err));
        this.actionLoading.set(false);
      },
    });
  }

  swapMode = signal(false);
  swapSelected = signal<string | null>(null);

  toggleSwapMode() {
    this.swapMode.update((v) => !v);
    this.swapSelected.set(null);
  }

  selectForSwap(playerId: string) {
    if (!this.swapMode()) return;
    const current = this.swapSelected();
    if (!current) {
      this.swapSelected.set(playerId);
      return;
    }
    if (current === playerId) {
      this.swapSelected.set(null);
      return;
    }
    this.actionLoading.set(true);
    this.eventSvc.swapPlayers(this.id(), current, playerId).subscribe({
      next: () => {
        this.load();
        this.swapMode.set(false);
        this.swapSelected.set(null);
        this.actionLoading.set(false);
      },
      error: (err) => {
        this.error.set(mensagemDeErro(this.i18n, err));
        this.swapSelected.set(null);
        this.actionLoading.set(false);
      },
    });
  }

  async approvePlayer(playerId: string) {
    const rodada = this.event()?.current_round ?? 0;
    if (rodada > 0) {
      const nome =
        this.pendingPlayers().find((p) => p.id === playerId)?.display_name ?? 'Este jogador';
      const ok = await this.dialog.confirm({
        titulo: this.i18n.t('dialog.approvePlayer', { nome }),
        mensagem: this.i18n.t('dialog.lateEntryOne', { rodada: rodada + 1, n: rodada }),
        confirmar: this.i18n.t('dialog.approve'),
      });
      if (!ok) return;
    }
    this.eventSvc.updatePlayer(this.id(), playerId, { status: 'active' }).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  // Aprovar 16 pedidos um a um é trabalho de mesa que o sistema pode poupar.
  async approveAllPending() {
    const pendentes = this.pendingPlayers();
    if (!pendentes.length) return;
    const rodada = this.event()?.current_round ?? 0;
    const ok = await this.dialog.confirm({
      titulo: this.i18n.t('dialog.approveAll', { n: pendentes.length }),
      // Com o torneio em andamento, quem aprova precisa saber que está deixando
      // gente entrar com rodadas a menos — é a diferença entre uma decisão e um
      // clique distraído.
      mensagem:
        rodada > 0
          ? this.i18n.t('dialog.lateEntryMany', { rodada: rodada + 1, n: rodada })
          : undefined,
      confirmar: this.i18n.t('dialog.approve'),
    });
    if (!ok) return;

    this.actionLoading.set(true);
    let restantes = pendentes.length;
    for (const p of pendentes) {
      this.eventSvc.updatePlayer(this.id(), p.id, { status: 'active' }).subscribe({
        next: () => {
          if (--restantes === 0) {
            this.load();
            this.actionLoading.set(false);
          }
        },
        error: (err) => {
          this.error.set(mensagemDeErro(this.i18n, err));
          if (--restantes === 0) {
            this.load();
            this.actionLoading.set(false);
          }
        },
      });
    }
  }

  async rejectPlayer(playerId: string) {
    const nome =
      this.pendingPlayers().find((p) => p.id === playerId)?.display_name ??
      this.i18n.t('common.player');
    const ok = await this.dialog.confirm({
      titulo: this.i18n.t('dialog.rejectJoin'),
      mensagem: this.i18n.t('dialog.rejectJoinBody', { nome }),
      confirmar: this.i18n.t('dialog.reject'),
      perigo: true,
    });
    if (!ok) return;
    this.eventSvc.removePlayer(this.id(), playerId).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  async dropPlayer(playerId: string) {
    const nome =
      this.sortedStandings().find((p) => p.id === playerId)?.display_name ??
      this.i18n.t('common.player');
    const ok = await this.dialog.confirm({
      titulo: this.i18n.t('dialog.dropPlayer'),
      mensagem: this.i18n.t('dialog.dropPlayerBody', { nome }),
      confirmar: this.i18n.t('dialog.drop'),
      perigo: true,
    });
    if (!ok) return;
    this.eventSvc.removePlayer(this.id(), playerId).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  /**
   * Trazer de volta quem saiu.
   *
   * Só o organizador: foi a decisão de produto. O jogador que sai não reentra
   * sozinho em momento nenhum — a mesa é de quem organiza.
   *
   * Reativa a inscrição existente em vez de criar outra, e é isso que preserva
   * todos os pareamentos e resultados dele: eles apontam para aquele id.
   */
  async restorePlayer(playerId: string) {
    const nome =
      this.droppedPlayers().find((p) => p.id === playerId)?.display_name ??
      this.i18n.t('common.player');
    const ok = await this.dialog.confirm({
      titulo: this.i18n.t('dialog.restorePlayer', { nome }),
      mensagem: this.i18n.t('dialog.restorePlayerBody', { nome }),
      confirmar: this.i18n.t('dialog.restore'),
    });
    if (!ok) return;

    this.eventSvc.updatePlayer(this.id(), playerId, { status: 'active' }).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  // Passada ao filho como valor: a regra depende do usuário logado e do evento,
  // que só o pai conhece.
  canEditDeckFn = (player: Player): boolean => this.canEditDeck(player);

  canEditDeck(player: Player): boolean {
    if (this.isOwner() || player.user_id === this.auth.currentUser()?.id) return true;
    return !!(this.event()?.collaborative_deck && this.isJoined());
  }

  /**
   * Vincula a inscrição de um convidado a uma conta existente.
   *
   * Não muda resultado nenhum — a linha mantém o id, e as mesas continuam
   * apontando para ela. O que muda é que a participação passa a somar entre
   * eventos: a liga só agrega quem tem conta, e é só assim que ela aparece num
   * perfil.
   */
  vincularConvidado(playerId: string, userId: string) {
    this.eventSvc.linkGuest(this.id(), playerId, { user_id: userId }).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  /**
   * Pedir o nome de um deck é pedir um texto — não precisa de modal próprio.
   * Virou um prompt do sistema quando os diálogos passaram a existir, e a tela
   * perdeu um bloco que só tinha um campo dentro.
   */
  async openDeckEdit(player: Player) {
    const nome = await this.dialog.prompt({
      titulo: this.i18n.t('event.setDeckName'),
      mensagem: this.i18n.t('event.deckHelp'),
      valor: player.deck_name ?? '',
      placeholder: this.i18n.t('event.deckPlaceholder'),
      confirmar: this.i18n.t('common.save'),
    });
    if (nome === null) return;
    this.eventSvc.updatePlayer(this.id(), player.id, { deck_name: nome }).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  async finishEvent() {
    const ok = await this.dialog.confirm({
      titulo: this.i18n.t('dialog.finishEvent'),
      mensagem: this.i18n.t('dialog.finishEventBody'),
      confirmar: this.i18n.t('dialog.finish'),
    });
    if (!ok) return;
    this.eventSvc.finishEvent(this.id()).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  /**
   * Reabre o torneio encerrado.
   *
   * Reabrir já existia no servidor, e era a única forma de desfazer um
   * encerramento — mas não tinha botão: o caminho era uma chamada de API na mão.
   * Faltou justamente no dia em que foi preciso devolver à classificação alguém
   * que havia sido dropado por engano, com o torneio já fechado.
   *
   * O diálogo avisa do efeito que surpreende: encerrar de novo dispara outra vez
   * o aviso de "evento finalizado" para todos os jogadores ativos.
   */
  async reopenEvent() {
    const ok = await this.dialog.confirm({
      titulo: this.i18n.t('dialog.reopenEvent'),
      mensagem: this.i18n.t('dialog.reopenEventBody'),
      confirmar: this.i18n.t('dialog.reopen'),
    });
    if (!ok) return;

    this.actionLoading.set(true);
    this.eventSvc.reopenEvent(this.id()).subscribe({
      next: () => {
        this.load();
        this.actionLoading.set(false);
      },
      error: (err) => {
        this.error.set(mensagemDeErro(this.i18n, err));
        this.actionLoading.set(false);
      },
    });
  }

  async deleteEvent() {
    const ok = await this.dialog.confirm({
      titulo: this.i18n.t('dialog.deleteEvent'),
      mensagem: this.i18n.t('dialog.deleteEventBody'),
      confirmar: this.i18n.t('dialog.delete'),
      perigo: true,
    });
    if (!ok) return;
    this.eventSvc.deleteEvent(this.id()).subscribe({
      next: () => this.router.navigate(['/events']),
      error: (err) => this.error.set(mensagemDeErro(this.i18n, err)),
    });
  }

  openAddPlayer() {
    this.addPlayerError.set('');
    this.addPlayerModal.set(true);
  }

  /**
   * Inscreve quem o modal preencheu. A validação de "e-mail ou nome" mora lá,
   * onde os campos estão; aqui fica só a conversa com o servidor.
   */
  submitAddPlayer(dados: NovoJogador) {
    this.addPlayerLoading.set(true);
    this.addPlayerError.set('');
    this.eventSvc.addPlayer(this.id(), dados).subscribe({
      next: () => {
        this.load();
        this.addPlayerModal.set(false);
        this.addPlayerLoading.set(false);
      },
      error: (err) => {
        this.addPlayerError.set(mensagemDeErro(this.i18n, err));
        this.addPlayerLoading.set(false);
      },
    });
  }

  thumbnailUrl(): string {
    const t = this.event()?.thumbnail;
    return t ? `${this.apiUrl}${t}` : '';
  }
}
