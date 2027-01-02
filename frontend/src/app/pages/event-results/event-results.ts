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
  badgesDasMesas,
} from '../event-detail/pod-view';
import { BadgeStripComponent } from '../../components/badge-strip/badge-strip';
import { classeDoNome } from '../../lib/estilo-de-nome';

/** Uma rodada com as suas mesas, como o histórico as exibe. */
export type RoundWithPairings = Round & { pairings: Pairing[] };

/**
 * A aba de resultados: o histórico do torneio, rodada a rodada.
 *
 * Compartilha com a aba de pareamentos a forma de desenhar uma mesa — as
 * funções puras vivem em pod-view.ts — mas responde a outra pergunta: o que já
 * aconteceu, e não o que está acontecendo.
 */
@Component({
  selector: 'app-event-results',
  imports: [CommonModule, BadgeStripComponent],
  templateUrl: './event-results.html',
  styleUrl: './event-results.scss',
})
export class EventResultsComponent {
  i18n = inject(I18nService);

  /** A cor do nome de quem recebeu um estilo do administrador. */
  classeDoNome = classeDoNome;
  ev = input.required<TournamentEvent>();
  isOwner = input(false);
  actionLoading = input(false);
  rounds = input<RoundWithPairings[]>([]);
  swapMode = input(false);
  swapSelected = input<string | null>(null);

  toggleSwap = output<void>();
  selectSwap = output<string>();
  undo = output<void>();
  openResult = output<Pairing>();
  approve = output<string>();

  isPodMode = computed(
    () =>
      (this.ev()?.pod_size ?? 2) >= 3 ||
      ['clafronto', 'partner'].includes(this.ev()?.tournament_format ?? ''),
  );

  /** As badges de cada jogador, pelo id da inscrição que a mesa carrega. */
  private badgesDoElenco = computed(() => badgesDasMesas(this.ev()?.players));
  badgesOf = (playerId?: string | null) => this.badgesDoElenco()(playerId);

  /** O estilo do nome de cada inscrição, pelo id que a mesa carrega. */
  private estiloDoElenco = computed(
    () => new Map((this.ev()?.players ?? []).map((p) => [p.id, p.nome_estilo ?? null])),
  );
  estiloDe = (playerId?: string | null) =>
    (playerId && this.estiloDoElenco().get(playerId)) || null;

  /**
   * Rodadas recolhidas, por id.
   *
   * Sete rodadas de cinquenta mesas são mil linhas numa aba só; quem veio
   * conferir a rodada 2 não quer rolar por cima das outras seis. Nasce tudo
   * aberto — recolher é escolha de quem está lendo, não estado de partida.
   */
  recolhidas = signal<Set<string>>(new Set());

  estaRecolhida = (roundId: string) => this.recolhidas().has(roundId);

  alternarRodada(roundId: string) {
    this.recolhidas.update((atual) => {
      const nova = new Set(atual);
      if (!nova.delete(roundId)) nova.add(roundId);
      return nova;
    });
  }

  /** Tudo recolhido quando há rodada e nenhuma está aberta. */
  tudoRecolhido = computed(() => {
    const rodadas = this.rounds();
    return rodadas.length > 0 && rodadas.every((r) => this.recolhidas().has(r.id));
  });

  alternarTodas() {
    this.recolhidas.set(this.tudoRecolhido() ? new Set() : new Set(this.rounds().map((r) => r.id)));
  }

  podPlayers = podPlayers;
  podPlayerResult = podPlayerResult;
  gameScoreLabel = gameScoreLabel;
  /** Ponte para as funções puras de pod-view, que não injetam serviços. */
  private traduz = (chave: string, params?: Record<string, unknown>): string =>
    this.i18n.t(chave, params as never);

  roundLabel = (r: Round): string => roundLabel(r, this.traduz);
  resultLabel = (p: Pairing): string => resultLabel(p, this.isOwner(), this.traduz);

  roundsGrouped = () => this.rounds();

  canEditResult(pairing: Pairing, round: Round): boolean {
    if (!pairing.result || pairing.result === 'bye') return false;
    if (!this.isOwner() || this.swapMode()) return false;
    const ev = this.ev();
    if (!ev || ev.status === 'completed') return false;
    return round.round_number === ev.current_round;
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
