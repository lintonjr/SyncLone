import { Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { I18nService } from '../../i18n/i18n';

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/**
 * O campo de hora do ManaSync.
 *
 * Mesma história do calendário: o seletor de hora do navegador abre com a cara
 * dele — e, em máquina com o sistema em inglês, com AM/PM no meio de um
 * formulário em português.
 *
 * Aqui a pessoa digita ou escolhe numa lista de meias horas, que é como torneio
 * de loja é marcado: 14:00, 19:30. O contrato continua sendo `HH:MM`.
 */
@Component({
  selector: 'app-time-field',
  templateUrl: './time-field.html',
  styleUrl: './time-field.scss',
  host: {
    '(document:click)': 'cliqueDeFora($event)',
    '(keydown.escape)': 'fechar()',
  },
})
export class TimeFieldComponent {
  i18n = inject(I18nService);
  private host = inject(ElementRef<HTMLElement>);

  /** A hora escolhida, em `HH:MM`. Vazio = nenhuma. */
  valor = input('');

  escolhido = output<string>();

  aberto = signal(false);

  /** Das 8h às 23h30, de meia em meia hora: a janela em que loja abre. */
  readonly horarios = Array.from({ length: 32 }, (_, i) => {
    const minutos = 8 * 60 + i * 30;
    return `${doisDigitos(Math.floor(minutos / 60))}:${doisDigitos(minutos % 60)}`;
  });

  /** O horário da lista que está escolhido, se for um deles. */
  naLista = computed(() => this.horarios.includes(this.valor()));

  abrirOuFechar() {
    this.aberto.update((a) => !a);
  }

  fechar() {
    this.aberto.set(false);
  }

  cliqueDeFora(ev: MouseEvent) {
    if (this.aberto() && !this.host.nativeElement.contains(ev.target as Node)) this.fechar();
  }

  escolher(hora: string) {
    this.escolhido.emit(hora);
    this.fechar();
  }

  /**
   * O que a pessoa digitou, aceito só quando é hora de verdade.
   *
   * Digitar é o caminho rápido de quem já sabe a hora; a lista é para quem está
   * escolhendo. Texto incompleto não vira valor: o formulário só recebe `HH:MM`.
   */
  digitou(texto: string) {
    const limpo = texto.trim();
    if (/^\d{1,2}:\d{2}$/.test(limpo)) {
      const [h, m] = limpo.split(':').map(Number);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        this.escolhido.emit(`${doisDigitos(h)}:${doisDigitos(m)}`);
        return;
      }
    }
    if (limpo === '') this.escolhido.emit('');
  }
}
