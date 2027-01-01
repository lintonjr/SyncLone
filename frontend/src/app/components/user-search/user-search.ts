import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime, distinctUntilChanged, switchMap, of, catchError } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { I18nService } from '../../i18n/i18n';
import { ArbitragemService, JuizCandidato } from '../../services/arbitragem';

/**
 * Procurar uma pessoa: digita o nome ou o e-mail, a lista vai filtrando.
 *
 * Serve a dois lugares com regras diferentes — escalar juiz (só quem tem
 * credencial) e vincular convidado a uma conta (qualquer conta) —, e por isso
 * recebe a busca de fora em vez de conhecer o serviço. Quem decide o que pode
 * ser encontrado é o servidor; aqui é só o campo.
 *
 * O atraso de 250 ms existe para não disparar uma requisição por tecla: a rota
 * tem teto por IP, e alguém digitando "Fernando" gastaria oito.
 *
 * Não guarda o escolhido: quem sabe se deu certo é a tela que chamou, porque é
 * ela que fala com o servidor.
 */
/** Um id por instância: a tela do torneio tem duas buscas ao mesmo tempo. */
let proximoId = 0;

@Component({
  selector: 'app-user-search',
  imports: [FormsModule],
  templateUrl: './user-search.html',
  styleUrl: './user-search.scss',
})
export class UserSearchComponent {
  i18n = inject(I18nService);

  /**
   * O id do campo é próprio de cada instância.
   *
   * Era fixo, e isso basta enquanto existe uma busca por tela — mas a tela do
   * torneio tem a de juiz e a de vincular convidado abertas juntas, e dois
   * elementos com o mesmo id quebram a associação com o rótulo para quem usa
   * leitor de tela.
   */
  readonly campoId = `user-search-${++proximoId}`;
  private arb = inject(ArbitragemService);

  /**
   * Onde procurar. O padrão é a busca de juízes, que foi o primeiro uso; quem
   * vincula convidado passa a busca de contas.
   */
  fonte = input<(q: string) => Observable<JuizCandidato[]>>((q) => this.arb.buscar(q));

  /** O texto do campo, para cada tela dizer o que está procurando. */
  rotulo = input('');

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
          return this.fonte()(q.trim()).pipe(catchError(() => of([] as JuizCandidato[])));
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
