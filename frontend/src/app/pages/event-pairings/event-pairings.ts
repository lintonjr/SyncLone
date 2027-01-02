import { Component, computed, input, output, inject, signal } from '@angular/core';
import { I18nService } from '../../i18n/i18n';
import { CommonModule } from '@angular/common';
import { TournamentEvent, Pairing, Round } from '../../services/event';
import {
  podPlayers,
  podPlayerResult,
  gameScoreLabel,
  roundLabel,
  resultLabel,
  cartelAntesDaRodada,
  cartelLabel,
  badgesDasMesas,
} from '../event-detail/pod-view';
import { RoundTimer } from '../event-my-round/event-my-round';
import { BadgeStripComponent } from '../../components/badge-strip/badge-strip';
import { JudgePanelComponent, PedidoDePenalidade } from '../../components/judge-panel/judge-panel';
import { RegistroDeArbitragem } from '../../services/arbitragem';
import { classeDoNome } from '../../lib/estilo-de-nome';

/** O recorte das mesas por resultado. */
export type FiltroDeMesa = 'todas' | 'sem' | 'com';

const CHAVE_FILTRO = 'manasync.pairings.filtro';

/** O filtro escolhido da última vez neste navegador, ou "todas". */
function filtroSalvo(): FiltroDeMesa {
  try {
    const salvo = localStorage.getItem(CHAVE_FILTRO);
    if (salvo === 'todas' || salvo === 'sem' || salvo === 'com') return salvo;
  } catch {
    // segue para o padrão
  }
  return 'todas';
}

/** A rodada corrente e as suas mesas. */
export interface CurrentRound {
  round: Round;
  pairings: Pairing[];
}

/**
 * A aba de pareamentos: a rodada que está em jogo agora, com o cronômetro, a
 * troca de assentos e o botão de desfazer.
 *
 * Diferente da aba de resultados, que olha o histórico inteiro, esta mostra só
 * a rodada corrente — é a tela que fica projetada no salão enquanto se joga.
 */
@Component({
  selector: 'app-event-pairings',
  imports: [CommonModule, BadgeStripComponent, JudgePanelComponent],
  templateUrl: './event-pairings.html',
  styleUrl: './event-pairings.scss',
})
export class EventPairingsComponent {
  i18n = inject(I18nService);

  /** A cor do nome de quem recebeu um estilo do administrador. */
  classeDoNome = classeDoNome;
  ev = input.required<TournamentEvent>();
  isOwner = input(false);
  actionLoading = input(false);
  current = input<CurrentRound | null>(null);
  timer = input<RoundTimer | null>(null);
  swapMode = input(false);
  swapSelected = input<string | null>(null);
  /**
   * A arbitragem. `souJuiz` decide se a barra do juiz aparece — conveniência,
   * não segurança: o servidor é que barra, e o registro nem trafega na rota
   * pública do evento. `registro` é nulo para quem não pode vê-lo.
   */
  souJuiz = input(false);
  registro = input<RegistroDeArbitragem | null>(null);
  meuId = input<string | null>(null);

  startTimer = output<void>();
  toggleSwap = output<void>();
  selectSwap = output<string>();
  undo = output<void>();
  openResult = output<Pairing>();
  approve = output<string>();
  assumirMesa = output<string>();
  soltarMesa = output<string>();
  tempoExtra = output<{ pairingId: string; minutos: number }>();
  penalizar = output<PedidoDePenalidade>();

  isPodMode = computed(() => (this.ev()?.pod_size ?? 2) >= 3 || this.isTeamFormat());
  isClanFormat = computed(() => this.ev()?.tournament_format === 'clafronto');
  isPartnerFormat = computed(() => this.ev()?.tournament_format === 'partner');
  /** Clã Fronto e partner: inscrição por time, mesa de quatro, tabela por time. */
  isTeamFormat = computed(() => this.isClanFormat() || this.isPartnerFormat());

  private clanNameByPlayer = computed(() => {
    const nomes = new Map((this.ev()?.clans ?? []).map((c) => [c.id, c.name]));
    const porJogador = new Map<string, string>();
    for (const p of this.ev()?.players ?? []) {
      if (p.clan_id) porJogador.set(p.id, nomes.get(p.clan_id) ?? '');
    }
    return porJogador;
  });

  clanOf(playerId: string | undefined | null): string {
    return playerId ? (this.clanNameByPlayer().get(playerId) ?? '') : '';
  }

  /** As badges de cada jogador, pelo id da inscrição que a mesa carrega. */
  private badgesDoElenco = computed(() => badgesDasMesas(this.ev()?.players));
  badgesOf = (playerId?: string | null) => this.badgesDoElenco()(playerId);

  /** O estilo do nome de cada inscrição, pelo id que a mesa carrega. */
  private estiloDoElenco = computed(
    () => new Map((this.ev()?.players ?? []).map((p) => [p.id, p.nome_estilo ?? null])),
  );
  estiloDe = (playerId?: string | null) =>
    (playerId && this.estiloDoElenco().get(playerId)) || null;

  clanIndex(playerId: string | undefined | null): number {
    const clans = this.ev()?.clans ?? [];
    const player = (this.ev()?.players ?? []).find((p) => p.id === playerId);
    const i = clans.findIndex((c) => c.id === player?.clan_id);
    return i < 0 ? 0 : i % 8;
  }

  /**
   * O cartel que cada jogador levou PARA esta rodada.
   *
   * Sai das mesas que o evento já carrega, não de uma consulta nova, e não do
   * total corrente do jogador: o total mudaria debaixo do organizador enquanto
   * ele lança os resultados desta mesma rodada. Ver `cartelAntesDaRodada`.
   */
  private cartelDaRodada = computed(() => {
    const atual = this.current();
    const ev = this.ev();
    if (!atual || !ev?.pairings || !ev?.rounds) return new Map<string, string>();
    const bruto = cartelAntesDaRodada(ev.pairings, ev.rounds, atual.round.round_number);
    return new Map([...bruto].map(([id, c]) => [id, cartelLabel(c)]));
  });

  /**
   * Procurar jogador e filtrar as mesas.
   *
   * Com 50 mesas na tela, achar "a mesa do Fábio" rolando a página é o que o
   * organizador faz dez vezes por rodada. O filtro de resultado responde a outra
   * pergunta da mesma noite: quais mesas ainda faltam fechar.
   *
   * Só aparece para quem conduz o torneio — juiz e organizador.
   */
  busca = signal('');
  /**
   * O filtro sobrevive ao recarregamento; a busca não.
   *
   * São coisas diferentes: "mostrar só o que falta fechar" é como a pessoa
   * trabalha a noite toda, e ter que reescolher a cada F5 cansa. Já um nome
   * digitado é uma pergunta de dez segundos — voltar com ele na tela depois de
   * recarregar seria a tela mentindo sobre o que está mostrando.
   */
  filtro = signal<FiltroDeMesa>(filtroSalvo());

  /** Sem acento e em minúsculas: ninguém digita "Fábio" com acento às pressas. */
  private simplificar = (texto: string) =>
    texto
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase();

  /** As mesas da rodada corrente depois da busca e do filtro. */
  mesasVisiveis = computed<Pairing[]>(() => {
    const atual = this.current();
    if (!atual) return [];
    const alvo = this.simplificar(this.busca().trim());
    const filtro = this.filtro();

    return atual.pairings.filter((p) => {
      if (filtro === 'sem' && p.result) return false;
      if (filtro === 'com' && !p.result) return false;
      if (!alvo) return true;
      return [p.p1_name, p.p2_name, p.p3_name, p.p4_name].some(
        (nome) => nome && this.simplificar(nome).includes(alvo),
      );
    });
  });

  /** Quantas mesas a rodada tem no total, para a tela dizer "3 de 50". */
  totalDeMesas = computed(() => this.current()?.pairings.length ?? 0);

  /** O recorte está escondendo mesa? É o que justifica mostrar a contagem. */
  filtrando = computed(() => this.mesasVisiveis().length !== this.totalDeMesas());

  /** Troca o filtro e lembra a escolha neste navegador. */
  escolherFiltro(f: FiltroDeMesa) {
    this.filtro.set(f);
    try {
      localStorage.setItem(CHAVE_FILTRO, f);
    } catch {
      // Armazenamento bloqueado (aba anônima, por exemplo): vale só nesta sessão.
    }
  }

  limparBusca() {
    this.busca.set('');
    this.escolherFiltro('todas');
  }

  /** "2-0-0" do jogador, ou "0-0-0" para quem ainda não jogou. */
  cartel(playerId: string | null | undefined): string {
    if (!playerId) return '';
    return this.cartelDaRodada().get(playerId) ?? '0-0-0';
  }

  podPlayers = podPlayers;
  podPlayerResult = podPlayerResult;
  gameScoreLabel = gameScoreLabel;
  /** Ponte para as funções puras de pod-view, que não injetam serviços. */
  private traduz = (chave: string, params?: Record<string, unknown>): string =>
    this.i18n.t(chave, params as never);

  roundLabel = (r: Round): string => roundLabel(r, this.traduz);
  resultLabel = (p: Pairing): string => resultLabel(p, this.isOwner(), this.traduz);

  currentRoundPairings = () => this.current();
  roundTimer = () => this.timer();

  /**
   * Quem lança resultado nesta tela: organizador e juiz escalado.
   *
   * É o mesmo recorte do servidor (`autoridadeDoLancamento`), e de propósito não
   * cobre trocar assentos nem desfazer rodada — aquilo é condução do torneio, e
   * continua só de quem organiza.
   */
  podeLancar = computed(() => this.isOwner() || this.souJuiz());

  /** Quem lança também corrige, e nunca durante uma troca de assentos ou com o evento fechado. */
  canEditResult(pairing: Pairing, round: Round): boolean {
    if (!pairing.result || pairing.result === 'bye') return false;
    if (!this.podeLancar() || this.swapMode()) return false;
    const ev = this.ev();
    if (!ev || ev.status === 'completed') return false;
    return round.round_number === ev.current_round;
  }

  startRoundTimer() {
    this.startTimer.emit();
  }
  toggleSwapMode() {
    this.toggleSwap.emit();
  }
  selectForSwap(playerId: string) {
    this.selectSwap.emit(playerId);
  }
  undoRound() {
    this.undo.emit();
  }
  openResultModal(p: Pairing) {
    this.openResult.emit(p);
  }
  approveResult(pairingId: string) {
    this.approve.emit(pairingId);
  }
}
