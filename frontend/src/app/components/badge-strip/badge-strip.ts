import { Component, computed, input } from '@angular/core';
import { environment } from '../../../environments/environment';

/** O que a tira precisa saber de uma badge: a figura e o nome que ela mostra. */
export interface BadgeNaLinha {
  name: string;
  image: string;
}

/**
 * As badges de um jogador em miniatura, para ir ao lado do nome numa tabela.
 *
 * A vitrine do perfil é outra coisa: lá a conquista tem tamanho, legenda e quem
 * entregou. Aqui ela só identifica de relance quem é quem na classificação e nas
 * mesas — por isso 16px, por isso no máximo três, e por isso o nome vive no
 * `title` em vez de ocupar coluna.
 */
@Component({
  selector: 'app-badge-strip',
  templateUrl: './badge-strip.html',
  styleUrl: './badge-strip.scss',
})
export class BadgeStripComponent {
  badges = input<BadgeNaLinha[]>([]);

  /**
   * Quantas cabem ao lado de um nome. Três: a tabela vai projetada no telão do
   * salão, e cinco ícones em vinte linhas viram parede.
   */
  private readonly TETO = 3;

  /** As três mais recentes — o servidor já manda da mais nova para a mais antiga. */
  mostradas = computed(() => this.badges().slice(0, this.TETO));

  /** A imagem é servida pela mesma origem, fora do prefixo da API — ver environment.ts. */
  private readonly base = environment.apiUrl.replace('/api', '');

  url(caminho: string): string {
    return `${this.base}${caminho}`;
  }
}
