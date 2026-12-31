import { Component, computed, input, output, inject } from '@angular/core';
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
  imports: [CommonModule, BadgeStripComponent],
  templateUrl: './event-pairings.html',
  styleUrl: './event-pairings.scss',
})
export class EventPairingsComponent {
  i18n = inject(I18nService);
  ev = input.required<TournamentEvent>();
  isOwner = input(false);
  actionLoading = input(false);
  current = input<CurrentRound | null>(null);
  timer = input<RoundTimer | null>(null);
  swapMode = input(false);
  swapSelected = input<string | null>(null);

  startTimer = output<void>();
  toggleSwap = output<void>();
  selectSwap = output<string>();
  undo = output<void>();
  openResult = output<Pairing>();
  approve = output<string>();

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

  /** Só o dono edita, e nunca durante uma troca de assentos ou com o evento fechado. */
  canEditResult(pairing: Pairing, round: Round): boolean {
    if (!pairing.result || pairing.result === 'bye') return false;
    if (!this.isOwner() || this.swapMode()) return false;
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
