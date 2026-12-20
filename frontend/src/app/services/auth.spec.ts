import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth';

/**
 * O que esta spec guarda: abrir o site nunca pode dar tela branca.
 *
 * `loadUser` roda na criação do serviço, antes de a tela desenhar qualquer coisa.
 * Um valor inválido no armazenamento — `setItem` interrompido, formato de versão
 * antiga, extensão do navegador — lançava ali e deixava a pessoa sem nada em
 * TODAS as páginas, inclusive a de login: nem deslogar para se livrar.
 */
function montar() {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  return TestBed.inject(AuthService);
}

describe('AuthService · o que está guardado no navegador', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('usuário corrompido não derruba a aplicação', () => {
    localStorage.setItem('user', '{isto não é json');
    const auth = montar();
    expect(auth.currentUser()).toBeNull();
  });

  it('e a chave quebrada é apagada, para não repetir no próximo carregamento', () => {
    localStorage.setItem('user', 'lixo');
    montar();
    expect(localStorage.getItem('user')).toBeNull();
  });

  it('usuário válido continua sendo lido', () => {
    const eu = { id: 'u1', display_name: 'Linton', email: 'a@b.c', role: 'admin' };
    localStorage.setItem('user', JSON.stringify(eu));
    expect(montar().currentUser()?.id).toBe('u1');
  });

  it('sem nada guardado, visitante', () => {
    expect(montar().currentUser()).toBeNull();
  });
});
