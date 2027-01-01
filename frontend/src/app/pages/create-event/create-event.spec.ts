import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { CreateEventComponent } from './create-event';
import { I18nService } from '../../i18n/i18n';

/**
 * A data por extenso abaixo do campo.
 *
 * Ela existe porque o campo nativo segue o idioma do navegador: num PC com
 * Windows em inglês ele mostra mm/dd, e o organizador agenda o torneio para o
 * dia errado sem perceber. Estes testes são sobre essa confusão, não sobre
 * formatação bonita.
 */
function montar(lang: 'pt-BR' | 'en' = 'pt-BR') {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(CreateEventComponent);
  TestBed.inject(I18nService).lang.set(lang);
  fixture.detectChanges();
  return fixture;
}

describe('CreateEventComponent — data por extenso', () => {
  it('escreve o dia da semana e o mês por nome', async () => {
    const fixture = montar();
    const c = fixture.componentInstance;
    c.fuso.set('America/Manaus');
    c.date.set('2027-01-15');
    c.time.set('19:00');

    const texto = c.dataPorExtenso().toLowerCase();
    expect(texto).toContain('sexta');
    expect(texto).toContain('janeiro');
    expect(texto).toContain('15');
    expect(texto).toContain('2027');
  });

  it('não volta um dia a oeste de Greenwich', async () => {
    // `new Date('2027-01-15')` é meia-noite em UTC e, em Manaus (GMT-4),
    // cairia no dia 14. Este é o erro que a linha existe para não cometer.
    const fixture = montar();
    const c = fixture.componentInstance;
    c.fuso.set('America/Manaus');
    c.date.set('2027-01-15');
    c.time.set('00:30');

    expect(c.dataPorExtenso()).toContain('15');
    expect(c.dataPorExtenso()).not.toContain('14');
  });

  it('sem data escolhida, não inventa nada', async () => {
    const fixture = montar();
    fixture.componentInstance.date.set('');
    expect(fixture.componentInstance.dataPorExtenso()).toBe('');
  });

  it('segue o idioma do app, não o do navegador', async () => {
    const fixture = montar('en');
    const c = fixture.componentInstance;
    c.fuso.set('America/Manaus');
    c.date.set('2027-01-15');

    expect(c.dataPorExtenso().toLowerCase()).toContain('january');
  });
});
