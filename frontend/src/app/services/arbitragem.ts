import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

/** Alguém que pode ser escalado: só volta da busca quem tem credencial de juiz. */
export interface JuizCandidato {
  id: string;
  display_name: string;
  email: string;
}

/** Um juiz escalado neste torneio, como o evento o devolve (sem e-mail). */
export interface JuizDoEvento {
  user_id: string;
  display_name: string;
}

/** Uma penalidade do registro de arbitragem. */
export interface Penalidade {
  id: string;
  event_player_id: string;
  pairing_id: string | null;
  round_id: string | null;
  round_number: number | null;
  tipo: string;
  descricao: string;
  player_name: string;
  judge_name: string;
  created_at: string;
  revoked_at: string | null;
  revoked_by_name: string | null;
}

/** O que a arbitragem anotou numa mesa: extensão e assinatura do resultado. */
export interface MesaArbitrada {
  pairing_id: string;
  extra_minutes: number;
  extra_at: string | null;
  extra_by_name: string | null;
  result_by_name: string | null;
  result_by_role: 'organizador' | 'juiz' | 'jogador' | null;
}

export interface RegistroDeArbitragem {
  penalties: Penalidade[];
  tables: MesaArbitrada[];
}

/**
 * A arbitragem do torneio: escalar juiz e o que o juiz faz na mesa.
 *
 * O registro (penalidades, relatos, extensões) vem de uma rota à parte e
 * fechada, e não do `GET /events/:id`, que é público. Quem não pode ver recebe
 * 403 — a tela não esconde nada que o servidor tenha mandado.
 */
@Injectable({ providedIn: 'root' })
export class ArbitragemService {
  private http = inject(HttpClient);
  private API = environment.apiUrl;

  /** Procura juiz por nome ou e-mail. O servidor exige 2 letras e devolve no máximo 8. */
  buscar(q: string) {
    return this.http.get<JuizCandidato[]>(`${this.API}/users/juizes`, { params: { q } });
  }

  /**
   * Procura qualquer conta ativa — é a busca de quem vincula um convidado.
   *
   * Mora aqui, ao lado da busca de juiz, porque é a mesma rota com outro
   * recorte; separar em outro serviço duplicaria o tipo e o caminho.
   */
  buscarContas(q: string) {
    return this.http.get<JuizCandidato[]>(`${this.API}/users/busca`, { params: { q } });
  }

  escalar(eventId: string, userId: string) {
    return this.http.post<JuizDoEvento[]>(`${this.API}/events/${eventId}/judges`, {
      user_id: userId,
    });
  }

  tirarDaEscala(eventId: string, userId: string) {
    return this.http.delete<JuizDoEvento[]>(`${this.API}/events/${eventId}/judges/${userId}`);
  }

  registro(eventId: string) {
    return this.http.get<RegistroDeArbitragem>(`${this.API}/events/${eventId}/judging`);
  }

  assumirMesa(eventId: string, pairingId: string) {
    return this.http.post<{ id: string; judge_id: string }>(
      `${this.API}/events/${eventId}/pairings/${pairingId}/judge`,
      {},
    );
  }

  soltarMesa(eventId: string, pairingId: string) {
    return this.http.delete<{ id: string; judge_id: null }>(
      `${this.API}/events/${eventId}/pairings/${pairingId}/judge`,
    );
  }

  /** Anotação de extensão: acumula na mesa e não mexe no cronômetro da rodada. */
  tempoExtra(eventId: string, pairingId: string, minutes: number) {
    return this.http.post<{ id: string; extra_minutes: number }>(
      `${this.API}/events/${eventId}/pairings/${pairingId}/extra-time`,
      { minutes },
    );
  }

  penalizar(
    eventId: string,
    dados: { event_player_id: string; tipo: string; descricao: string; pairing_id?: string },
  ) {
    return this.http.post<Penalidade>(`${this.API}/events/${eventId}/penalties`, dados);
  }

  revogar(eventId: string, penaltyId: string) {
    return this.http.post<Penalidade>(
      `${this.API}/events/${eventId}/penalties/${penaltyId}/revoke`,
      {},
    );
  }
}

/**
 * As penalidades que existem em cada jogo.
 *
 * Espelha `backend/src/lib/penalidades.js` de propósito: quem valida é o
 * servidor, e esta cópia só decide o que o `<select>` oferece. Se as duas
 * divergirem, o pior caso é a tela oferecer algo que o servidor recusa com
 * `api.invalidPenalty` — nunca o contrário.
 */
const COMUNS = ['Warning', 'Game Loss', 'Match Loss', 'Disqualification'];
const POKEMON = [
  'Warning',
  'Double Prize',
  'Quad Prize',
  'Game Loss',
  'Match Loss',
  'Disqualification',
];

export const penalidadesDe = (jogo: string | undefined | null): string[] =>
  jogo === 'Pokémon' ? [...POKEMON] : [...COMUNS];
