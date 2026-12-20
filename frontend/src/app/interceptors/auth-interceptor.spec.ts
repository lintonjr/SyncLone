import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { authInterceptor } from './auth-interceptor';
import { environment } from '../../environments/environment';

/**
 * O que esta spec guarda: que o crachá continua sendo anexado.
 *
 * Ele saiu de 37 chamadas à mão e passou a sair daqui. Nenhuma das outras specs
 * olha cabeçalho, e a suíte de regressão fala com a API direto, sem passar pelo
 * navegador — sem estas três afirmações, apagar o interceptor por engano
 * deslogaria o site inteiro e todo o resto continuaria verde.
 */
function montar() {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
  });
  return {
    http: TestBed.inject(HttpClient),
    espiao: TestBed.inject(HttpTestingController),
  };
}

describe('authInterceptor · o crachá da sessão', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('com sessão, a chamada da API sai autenticada', () => {
    localStorage.setItem('token', 'abc.123');
    const { http, espiao } = montar();

    http.get(`${environment.apiUrl}/users/me`).subscribe();

    const req = espiao.expectOne(`${environment.apiUrl}/users/me`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer abc.123');
    espiao.verify();
  });

  it('sem sessão, sai sem cabeçalho — e não "Bearer null"', () => {
    const { http, espiao } = montar();

    http.get(`${environment.apiUrl}/events`).subscribe();

    const req = espiao.expectOne(`${environment.apiUrl}/events`);
    expect(req.request.headers.has('Authorization')).toBe(false);
    espiao.verify();
  });

  it('endereço de fora não leva o crachá, mesmo com sessão aberta', () => {
    // A guarda que mantém isto verdade quando houver a primeira chamada externa.
    localStorage.setItem('token', 'abc.123');
    const { http, espiao } = montar();

    http.get('https://exemplo.invalido/api/qualquer').subscribe();

    const req = espiao.expectOne('https://exemplo.invalido/api/qualquer');
    expect(req.request.headers.has('Authorization')).toBe(false);
    espiao.verify();
  });
});
