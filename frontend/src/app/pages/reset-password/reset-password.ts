import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth';
import { I18nService, mensagemDeErro } from '../../i18n/i18n';

/**
 * Escolher uma senha nova, pelo link que chegou por e-mail.
 *
 * Pública de propósito, sem `authGuard`: ela existe exatamente para quem não
 * consegue entrar. Quem autoriza é o token da query string, e o servidor o
 * confere — aqui ele só é repassado.
 *
 * Não há login automático no fim. Ter acesso ao e-mail não é a mesma coisa que
 * ter provado ser o dono da conta, então o servidor não devolve sessão e a pessoa
 * segue para a tela de login com a senha que acabou de escolher.
 */
@Component({
  selector: 'app-reset-password',
  imports: [CommonModule, RouterLink],
  templateUrl: './reset-password.html',
  styleUrl: './reset-password.scss',
})
export class ResetPasswordComponent {
  i18n = inject(I18nService);
  private auth = inject(AuthService);
  private rota = inject(ActivatedRoute);

  /** Vazio quando alguém abre /reset-password na mão, sem vir do e-mail. */
  readonly token = this.rota.snapshot.queryParamMap.get('token') ?? '';

  nova = signal('');
  repetida = signal('');
  erro = signal('');
  salvando = signal(false);
  pronto = signal(false);

  salvar() {
    // As duas conferências que dá para fazer sem ir ao servidor. O mínimo de 6
    // caracteres é o mesmo do schema no backend — quem decide de verdade é ele.
    if (this.nova().length < 6) {
      this.erro.set(this.i18n.t('senha.curta'));
      return;
    }
    if (this.nova() !== this.repetida()) {
      this.erro.set(this.i18n.t('senha.naoConfere'));
      return;
    }

    this.erro.set('');
    this.salvando.set(true);
    this.auth.redefinirSenha(this.token, this.nova()).subscribe({
      next: () => {
        this.pronto.set(true);
        this.salvando.set(false);
      },
      error: (err) => {
        // Link vencido, já usado ou inexistente chegam todos como a mesma
        // mensagem, porque o servidor não distingue os três de propósito.
        this.erro.set(mensagemDeErro(this.i18n, err));
        this.salvando.set(false);
      },
    });
  }
}
