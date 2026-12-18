import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ResetPasswordComponent } from './reset-password';
import { environment } from '../../../environments/environment';
import { I18nService } from '../../i18n/i18n';

const TOKEN = 'z'.repeat(43);

/** Abre a página como quem clicou no link do e-mail. */
function montar(token: string | null = TOKEN) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: new Map([['token', token]]) } },
      },
    ],
  });
  TestBed.inject(I18nService).lang.set('pt-BR');
  const fixture = TestBed.createComponent(ResetPasswordComponent);
  fixture.detectChanges();
  return {
    fixture,
    comp: fixture.componentInstance,
    http: TestBed.inject(HttpTestingController),
    texto: () => (fixture.nativeElement as HTMLElement).textContent ?? '',
  };
}

describe('ResetPasswordComponent', () => {
  it('sem token na URL, nao mostra formulario nenhum', () => {
    // Abrir /reset-password na mão não pode oferecer um formulário que o servidor
    // vai recusar: a pessoa preencheria duas vezes para nada.
    const { texto, fixture } = montar(null);
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(texto()).toContain('não tem um link de redefinição válido');
  });

  it('nao chama o servidor com as duas senhas diferentes', () => {
    const { comp, http } = montar();
    comp.nova.set('Senha12345');
    comp.repetida.set('Senha54321');
    comp.salvar();
    expect(comp.erro()).toContain('não são iguais');
    http.expectNone(`${environment.apiUrl}/auth/reset-password`);
  });

  it('nao chama o servidor com senha curta', () => {
    const { comp, http } = montar();
    comp.nova.set('abc');
    comp.repetida.set('abc');
    comp.salvar();
    expect(comp.erro()).toContain('6 caracteres');
    http.expectNone(`${environment.apiUrl}/auth/reset-password`);
  });

  it('manda o token do link e a senha, sem cabecalho de autenticacao', () => {
    const { comp, http } = montar();
    comp.nova.set('Senha12345');
    comp.repetida.set('Senha12345');
    comp.salvar();

    const req = http.expectOne(`${environment.apiUrl}/auth/reset-password`);
    expect(req.request.body).toEqual({ token: TOKEN, nova_senha: 'Senha12345' });
    // É a tela de quem não consegue entrar: não há sessão para anexar.
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ ok: true });
    expect(comp.pronto()).toBe(true);
  });

  it('no sucesso, oferece o login em vez de entrar sozinho', () => {
    const { comp, http, fixture, texto } = montar();
    comp.nova.set('Senha12345');
    comp.repetida.set('Senha12345');
    comp.salvar();
    http.expectOne(`${environment.apiUrl}/auth/reset-password`).flush({ ok: true });
    fixture.detectChanges();

    // Ter acesso ao e-mail não prova ser o dono da conta, então não há sessão
    // automática — o passo seguinte é entrar com a senha recém-escolhida.
    expect(texto()).toContain('Senha alterada');
    expect(fixture.nativeElement.querySelector('a[href="/login"]')).toBeTruthy();
  });

  it('link vencido vira a mensagem traduzida do servidor', () => {
    const { comp, http, fixture, texto } = montar();
    comp.nova.set('Senha12345');
    comp.repetida.set('Senha12345');
    comp.salvar();
    http
      .expectOne(`${environment.apiUrl}/auth/reset-password`)
      .flush({ code: 'api.resetInvalido' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(comp.pronto()).toBe(false);
    expect(texto()).toContain('Este link expirou ou já foi usado');
  });
});
