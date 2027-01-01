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

/** Um dia na grade do mês. */
interface DiaDaGrade {
  dia: number;
  /** `YYYY-MM-DD`, que é o que entra e sai deste componente. */
  valor: string;
  doMes: boolean;
  hoje: boolean;
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-DD` a partir das partes, sem passar por `Date` — que carrega fuso. */
const comoTexto = (ano: number, mes: number, dia: number) =>
  `${ano}-${doisDigitos(mes + 1)}-${doisDigitos(dia)}`;

/** O dia de hoje no relógio de quem está olhando. */
function hojeTexto(): string {
  const agora = new Date();
  return comoTexto(agora.getFullYear(), agora.getMonth(), agora.getDate());
}

/**
 * O campo de data do ManaSync.
 *
 * Existe porque o calendário do navegador não se deixa estilizar: ele abre com
 * os nomes dos meses no idioma do sistema operacional, os botões dele e as
 * cores dele. Num formulário em português, dentro de um tema escuro, aparecia
 * "January 2027" com "Clear" e "Today" em azul de sistema.
 *
 * O contrato é o mesmo do `<input type="date">` que ele substitui: recebe e
 * devolve `YYYY-MM-DD`, e nada aqui sabe de fuso — quem converte para instante
 * é o `paraInstante`, no formulário.
 */
@Component({
  selector: 'app-date-field',
  templateUrl: './date-field.html',
  styleUrl: './date-field.scss',
  host: {
    '(document:click)': 'cliqueDeFora($event)',
    '(keydown.escape)': 'fechar()',
  },
})
export class DateFieldComponent {
  i18n = inject(I18nService);
  private host = inject(ElementRef<HTMLElement>);

  /** A data escolhida, em `YYYY-MM-DD`. Vazio = nenhuma. */
  valor = input('');
  placeholder = input('');

  escolhido = output<string>();

  aberto = signal(false);

  /** O mês que a grade está mostrando: muda com as setas, não com a escolha. */
  private mesNaTela = signal(new Date());

  private idioma = computed(() => this.i18n.lang());

  /** "janeiro de 2027", no idioma do app — não no do sistema operacional. */
  tituloDoMes = computed(() =>
    new Intl.DateTimeFormat(this.idioma(), { month: 'long', year: 'numeric' }).format(
      this.mesNaTela(),
    ),
  );

  /** As iniciais dos dias da semana, começando no domingo. */
  diasDaSemana = computed(() => {
    const fmt = new Intl.DateTimeFormat(this.idioma(), { weekday: 'short' });
    // 2024-09-01 é um domingo; os sete seguintes dão a semana inteira.
    return Array.from({ length: 7 }, (_, i) =>
      fmt
        .format(new Date(2024, 8, 1 + i))
        .replace('.', '')
        .slice(0, 3),
    );
  });

  /** A data escolhida escrita como a pessoa lê, ou vazio. */
  rotulo = computed(() => {
    const v = this.valor();
    if (!v) return '';
    const [ano, mes, dia] = v.split('-').map(Number);
    return new Intl.DateTimeFormat(this.idioma(), {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(new Date(ano, mes - 1, dia));
  });

  /** Seis semanas fixas: a grade não muda de altura ao trocar de mês. */
  grade = computed<DiaDaGrade[]>(() => {
    const base = this.mesNaTela();
    const ano = base.getFullYear();
    const mes = base.getMonth();
    const primeiro = new Date(ano, mes, 1);
    const comeco = new Date(ano, mes, 1 - primeiro.getDay());
    const hoje = hojeTexto();

    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(comeco.getFullYear(), comeco.getMonth(), comeco.getDate() + i);
      const valor = comoTexto(d.getFullYear(), d.getMonth(), d.getDate());
      return { dia: d.getDate(), valor, doMes: d.getMonth() === mes, hoje: valor === hoje };
    });
  });

  constructor() {
    // Abrir o calendário já no mês da data escolhida; sem isso, editar um evento
    // de março abria em janeiro e a pessoa navegava até lá de novo.
    effect(() => {
      const v = this.valor();
      if (!v) return;
      const [ano, mes] = v.split('-').map(Number);
      this.mesNaTela.set(new Date(ano, mes - 1, 1));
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

  mudarMes(passo: number) {
    const base = this.mesNaTela();
    this.mesNaTela.set(new Date(base.getFullYear(), base.getMonth() + passo, 1));
  }

  escolher(dia: DiaDaGrade) {
    this.escolhido.emit(dia.valor);
    this.fechar();
  }

  irParaHoje() {
    const hoje = hojeTexto();
    const [ano, mes] = hoje.split('-').map(Number);
    this.mesNaTela.set(new Date(ano, mes - 1, 1));
    this.escolhido.emit(hoje);
    this.fechar();
  }

  limpar() {
    this.escolhido.emit('');
    this.fechar();
  }
}
