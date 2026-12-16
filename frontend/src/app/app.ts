import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet, RouterLink } from '@angular/router';
import { filter } from 'rxjs/operators';
import { NavbarComponent } from './components/navbar/navbar';
import { DialogComponent } from './components/dialog/dialog';
import { AuthService } from './services/auth';
import { I18nService } from './i18n/i18n';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, NavbarComponent, RouterLink, DialogComponent],
  template: `
    @if (!paginaDeConvidado()) {
      <app-navbar />
    }
    <main [class.sem-navbar]="paginaDeConvidado()">
      <router-outlet />
    </main>
    @if (!paginaDeConvidado()) {
      <footer class="footer">
        <div class="footer-inner">
          <span>© {{ ano }} Mercadia</span>
          <a routerLink="/terms-of-service">{{ i18n.t('common.terms') }}</a>
          <a routerLink="/privacy-policy">{{ i18n.t('common.privacy') }}</a>
        </div>
      </footer>
    }

    <!-- Montado uma vez e invisível até alguém perguntar algo. Fica por último
         para ficar por cima de tudo sem depender só do z-index. -->
    <app-dialog />
  `,
  styles: [
    `
      main {
        min-height: calc(100vh - 64px);
        padding-top: 64px;
      }
      main.sem-navbar {
        padding-top: 0;
      }
      .footer {
        border-top: 1px solid var(--border);
        padding: 20px 24px;
        margin-top: 32px;
      }
      .footer-inner {
        max-width: 1200px;
        margin: 0 auto;
        display: flex;
        align-items: center;
        gap: 20px;
        font-size: 13px;
        color: var(--text-muted);
        flex-wrap: wrap;
      }
      .footer-inner a {
        color: var(--text-muted);
      }
      .footer-inner a:hover {
        color: var(--text);
      }
    `,
  ],
})
export class App {
  private auth = inject(AuthService);
  private router = inject(Router);
  i18n = inject(I18nService);

  /** Escrito à mão, o rodapé envelhece sozinho: dizia 2025 em dezembro de 2026. */
  ano = new Date().getFullYear();

  /**
   * A proposta de avaliação é para quem não tem conta aqui.
   *
   * Mostrar a barra da loja — "Meus eventos", "Ligas", um botão de entrar —
   * para quem só quer responder sim ou não transforma uma página de uma
   * pergunta numa visita guiada que ninguém pediu.
   */
  paginaDeConvidado = signal(this.ehConvidado(location.pathname));

  private ehConvidado(url: string) {
    return url.startsWith('/avaliacao/');
  }

  constructor() {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => this.paginaDeConvidado.set(this.ehConvidado(e.urlAfterRedirects)));

    // O papel guardado no navegador foi escrito no login e hoje muda por decisão
    // de outra pessoa: uma aprovação ou uma revogação acontece com a aba aberta.
    // Uma leitura por carregamento basta para a interface não ficar oferecendo o
    // que o servidor já recusa — nem escondendo o que ele já permite.
    //
    // No construtor e não num effect de propósito: `refreshMe` escreve no mesmo
    // signal que um effect leria, e isso se realimentaria.
    if (this.auth.isLoggedIn()) this.auth.refreshMe().subscribe({ error: () => {} });
  }
}
