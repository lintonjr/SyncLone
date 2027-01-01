import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime, distinctUntilChanged, switchMap, of, catchError } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { I18nService } from '../../i18n/i18n';
import { ArbitragemService, JuizCandidato } from '../../services/arbitragem';

/**
 * A busca de quem escalar: digita o nome ou o e-mail, a lista vai filtrando.
 *
 * Só acha quem tem credencial de juiz — a cerca é do servidor, não daqui. O
 * atraso de 250 ms existe para o campo não disparar uma requisição por tecla: a
 * rota tem teto por IP, e um organizador digitando "Fernando" gastaria oito.
 *
 * Não guarda o escolhido: quem sabe se a escalação deu certo é a tela que
 * chamou, porque é ela que fala com o servidor.
 */
@Component({
  selector: 'app-judge-search',
  imports: [FormsModule],
  templateUrl: './judge-search.html',
  styleUrl: './judge-search.scss',
})
export class JudgeSearchComponent {
  i18n = inject(I18nService);
  private svc = inject(ArbitragemService);

  /** O que foi digitado, e o que voltou. */
  termo = signal('');
  resultados = signal<JuizCandidato[]>([]);
  buscando = signal(false);

  /** Ids que já estão na escala: continuam aparecendo, marcados, sem botão. */
  jaEscalados = input<string[]>([]);

  /** Clicar na pessoa escala: um passo, não dois. Quem escala é o pai. */
  escolhido = output<JuizCandidato>();

  private digitou = new Subject<string>();

  constructor() {
    this.digitou
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((q) => {
          if (q.trim().length < 2) {
            this.buscando.set(false);
            return of([] as JuizCandidato[]);
          }
          this.buscando.set(true);
          return this.svc.buscar(q.trim()).pipe(catchError(() => of([] as JuizCandidato[])));
        }),
        takeUntilDestroyed(),
      )
      .subscribe((lista) => {
        this.buscando.set(false);
        this.resultados.set(lista);
      });
  }

  aoDigitar(valor: string) {
    this.termo.set(valor);
    this.digitou.next(valor);
  }

  escolher(c: JuizCandidato) {
    this.escolhido.emit(c);
    this.limpar();
  }

  limpar() {
    this.termo.set('');
    this.resultados.set([]);
  }

  /** Mostrar a lista só faz sentido depois do mínimo que o servidor exige. */
  mostrarLista(): boolean {
    return this.termo().trim().length >= 2;
  }
}
