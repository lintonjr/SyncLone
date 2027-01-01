import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { I18nService } from '../../i18n/i18n';

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/**
 * O que foi digitado, já com os dois pontos no lugar.
 *
 * Trabalha sobre os dígitos, não sobre o texto: assim apagar funciona (de
 * "14:2" sobra "14", e não "14:" que não se consegue apagar) e colar "1420"
 * entra certo.
 *
 * Duas correções no caminho, que é o que separa uma máscara de um estorvo:
 *
 *  - hora impossível empurra o dígito para os minutos — quem digita 9 e 3
 *    queria 09:3x, não as 93 horas;
 *  - minuto acima de 59 não entra, em vez de virar uma hora que não existe.
 */
export function mascararHora(texto: string): string {
  let digitos = (texto.match(/\d/g) ?? []).join('').slice(0, 5);
  if (!digitos) return '';

  if (digitos.length >= 2 && Number(digitos.slice(0, 2)) > 23) {
    digitos = `0${digitos}`.slice(0, 4);
  }
  if (digitos.length <= 2) return digitos;

  const hora = digitos.slice(0, 2);
  let minutos = digitos.slice(2, 4);
  if (minutos.length === 2 && Number(minutos) > 59) minutos = minutos.slice(0, 1);
  return `${hora}:${minutos}`;
}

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

  /**
   * O que está escrito no campo enquanto se digita.
   *
   * É separado do `valor` porque "14:" é um estado legítimo de digitação e não
   * é uma hora: o formulário só recebe quando estiver completa.
   */
  texto = signal('');

  /** Das 8h às 23h30, de meia em meia hora: a janela em que loja abre. */
  readonly horarios = Array.from({ length: 32 }, (_, i) => {
    const minutos = 8 * 60 + i * 30;
    return `${doisDigitos(Math.floor(minutos / 60))}:${doisDigitos(minutos % 60)}`;
  });

  /** O horário da lista que está escolhido, se for um deles. */
  naLista = computed(() => this.horarios.includes(this.valor()));

  constructor() {
    // A escolha que vem de fora (a lista, ou o formulário carregando um evento)
    // aparece no campo; o que se digita não é sobrescrito por isso.
    effect(() => {
      const v = this.valor();
      if (v !== mascararHora(this.texto())) this.texto.set(v);
    });
  }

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
    this.texto.set(hora);
    this.escolhido.emit(hora);
    this.fechar();
  }

  /**
   * O que a pessoa digitou, com a máscara aplicada na hora.
   *
   * Digitar é o caminho rápido de quem já sabe a hora; a lista é para quem está
   * escolhendo. O formulário só recebe `HH:MM` completo — "14:" fica no campo,
   * não vira valor.
   */
  digitou(entrada: string) {
    const mascarado = mascararHora(entrada);
    this.texto.set(mascarado);

    if (/^\d{2}:\d{2}$/.test(mascarado)) {
      const [h, m] = mascarado.split(':').map(Number);
      this.escolhido.emit(`${doisDigitos(h)}:${doisDigitos(m)}`);
      return;
    }
    // Campo apagado: a hora deixa de existir, em vez de ficar a anterior.
    if (mascarado === '' && this.valor()) this.escolhido.emit('');
  }
}
