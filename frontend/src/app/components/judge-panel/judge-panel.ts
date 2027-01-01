import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService } from '../../i18n/i18n';
import { TournamentEvent, Pairing } from '../../services/event';
import { RegistroDeArbitragem, penalidadesDe } from '../../services/arbitragem';
import { podPlayers } from '../../pages/event-detail/pod-view';

/** O que o juiz pede para esta mesa. Quem fala com o servidor é a página. */
export interface PedidoDePenalidade {
  event_player_id: string;
  tipo: string;
  descricao: string;
  pairing_id: string;
}

/**
 * A barra de arbitragem de uma mesa.
 *
 * Aparece só para quem arbitra — e "aparecer" aqui é conveniência, não
 * segurança: quem barra é o servidor, e o registro de penalidades nem sequer
 * trafega na rota pública do evento.
 *
 * É apresentação pura, como as abas: recebe o que mostrar e devolve a intenção
 * para o pai, que é quem chama a API. É o que permite testar o formulário de
 * penalidade sem HTTP.
 */
@Component({
  selector: 'app-judge-panel',
  imports: [FormsModule],
  templateUrl: './judge-panel.html',
  styleUrl: './judge-panel.scss',
})
export class JudgePanelComponent {
  i18n = inject(I18nService);

  ev = input.required<TournamentEvent>();
  pairing = input.required<Pairing>();
  /** O registro fechado. Nulo enquanto não carregou — a barra não espera por ele. */
  registro = input<RegistroDeArbitragem | null>(null);
  /** Quem está logado, para saber se a mesa é dele. */
  meuId = input<string | null>(null);

  assumir = output<void>();
  soltar = output<void>();
  tempoExtra = output<number>();
  penalizar = output<PedidoDePenalidade>();

  /** O formulário fica fechado: a mesa é para arbitrar, não para preencher. */
  abrindoPenalidade = signal(false);
  jogador = signal('');
  tipo = signal('');
  descricao = signal('');
  minutos = signal(5);

  /** As penalidades do jogo deste evento — a validação de verdade é do servidor. */
  tipos = computed(() => penalidadesDe(this.ev()?.game));

  /** Os sentados nesta mesa: a lista de quem pode ser penalizado aqui. */
  sentados = computed(() => podPlayers(this.pairing()));

  minhaMesa = computed(() => !!this.meuId() && this.pairing().judge_id === this.meuId());

  /** Minutos anotados nesta mesa, do registro fechado. */
  extraMinutos = computed(
    () =>
      this.registro()?.tables.find((t) => t.pairing_id === this.pairing().id)?.extra_minutes ?? 0,
  );

  /** Quem lançou o resultado desta mesa, e em que papel. */
  assinatura = computed(
    () => this.registro()?.tables.find((t) => t.pairing_id === this.pairing().id) ?? null,
  );

  penalidadesDaMesa = computed(() =>
    (this.registro()?.penalties ?? []).filter((p) => p.pairing_id === this.pairing().id),
  );

  abrirPenalidade() {
    this.jogador.set(this.sentados()[0]?.id ?? '');
    this.tipo.set(this.tipos()[0] ?? '');
    this.descricao.set('');
    this.abrindoPenalidade.set(true);
  }

  fecharPenalidade() {
    this.abrindoPenalidade.set(false);
  }

  /** Relato de verdade: o servidor exige 3 caracteres, e o botão respeita isso. */
  podeAplicar = computed(
    () => !!this.jogador() && !!this.tipo() && this.descricao().trim().length >= 3,
  );

  aplicar() {
    if (!this.podeAplicar()) return;
    this.penalizar.emit({
      event_player_id: this.jogador(),
      tipo: this.tipo(),
      descricao: this.descricao().trim(),
      pairing_id: this.pairing().id,
    });
    this.abrindoPenalidade.set(false);
  }

  /**
   * Lança a extensão da mesa. O valor substitui o anterior — zero apaga.
   *
   * Substituir e não somar é o que torna o erro barato: quem pôs 13 por engano
   * digita 5 e acabou, em vez de calcular a diferença com a mesa esperando.
   */
  lancarTempo() {
    const m = Math.trunc(this.minutos());
    if (Number.isFinite(m) && m >= 0 && m <= 30) this.tempoExtra.emit(m);
  }
}
