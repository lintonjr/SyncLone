import { Injectable, signal } from '@angular/core';

/** Pôster (a vitrine 2:3) ou linha (a lista compacta). */
export type LayoutEventos = 'poster' | 'lista';

const CHAVE = 'eventos_layout';

/**
 * Como a pessoa prefere ver torneios: em pôster ou em lista.
 *
 * Mora num serviço, e não dentro de cada tela, por dois motivos. A escolha vale
 * para a home e para "Meus eventos" ao mesmo tempo — alternar numa e a outra
 * voltar ao pôster seria a mesma inconsistência que o filtro acabou de resolver.
 * E ela sobrevive ao recarregar, como o tema: quem prefere lista prefere lista
 * sempre, e reescolher a cada visita é cobrar duas vezes pela mesma decisão.
 *
 * Sem escolha salva, quem decide é a largura da tela: lista no celular, pôster
 * no desktop. A escolha de quem já escolheu continua valendo em qualquer
 * largura — isto é só o ponto de partida.
 */
@Injectable({ providedIn: 'root' })
export class LayoutEventosService {
  readonly layout = signal<LayoutEventos>(inicial());

  usar(l: LayoutEventos) {
    this.layout.set(l);
    try {
      localStorage.setItem(CHAVE, l);
    } catch {
      // Navegador com armazenamento bloqueado: a escolha vale só nesta sessão.
    }
  }
}

function inicial(): LayoutEventos {
  try {
    const salvo = localStorage.getItem(CHAVE);
    if (salvo === 'lista' || salvo === 'poster') return salvo;
  } catch {
    // Armazenamento bloqueado: cai no padrão da tela, abaixo.
  }
  return padraoDaTela();
}

/**
 * O pôster é uma vitrine, e numa tela estreita ela cobra caro: cada card ocupa
 * dois terços da altura, e a home passa de catorze telas de rolagem para
 * dezenove eventos — contra três e meia em lista. No desktop, onde cabem três
 * por fileira, a vitrine continua valendo a pena.
 */
function padraoDaTela(): LayoutEventos {
  try {
    return window.matchMedia('(max-width: 640px)').matches ? 'lista' : 'poster';
  } catch {
    return 'poster';
  }
}
