import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../environments/environment';

export interface League {
  id: string;
  name: string;
  owner_id: string;
  owner_name?: string;
  playoff_counts: number;
  /** Ponto extra por torneio participado, só na pontuação da liga. Zero é desligado. */
  pontos_extra: number;
  created_at: string;
  event_count?: number;
  // Só em /leagues/mine: se a pessoa é dona ou está no time da liga.
  is_owner?: boolean;
}

export interface LeagueOrganizer {
  user_id: string;
  display_name: string;
}

export interface LeagueStanding {
  user_id: string;
  display_name: string;
  points: number;
  wins: number;
  losses: number;
  draws: number;
  /** Torneios cuja pontuação de mesa entrou na conta (só quem terminou ativo). */
  events_played: number;
  /** Torneios em que se inscreveu, drop incluído: é o que o bônus multiplica. */
  events_bonus: number;
  /** O bônus acumulado, já somado em `points`. */
  bonus: number;
}

export interface LeagueEvent {
  id: string;
  name: string;
  date: string;
  timezone?: string;
  status: string;
  thumbnail?: string;
  game: string;
  format?: string;
}

/** Uma linha do ranking de decks da liga — o metagame da loja. */
export interface LeagueDeck {
  deck: string;
  participacoes: number;
  jogadores: number;
  wins: number;
  losses: number;
  draws: number;
  matches: number;
  /** `null` quando o deck foi registrado mas não jogou partida. */
  win_rate: number | null;
  titulos: number;
}

export interface LeagueDetail extends League {
  events: LeagueEvent[];
  standings: LeagueStanding[];
  // Co-organizadores: o time que cuida da liga e de todos os eventos dela.
  organizers: LeagueOrganizer[];
  // Decks jogados na liga, do mais jogado para o menos.
  decks: LeagueDeck[];
}

@Injectable({ providedIn: 'root' })
export class LeagueService {
  private readonly API = `${environment.apiUrl}/leagues`;

  constructor(private http: HttpClient) {}

  private authHeaders(): HttpHeaders {
    const token = localStorage.getItem('token');
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  getLeagues() {
    return this.http.get<League[]>(this.API);
  }

  getMyLeagues() {
    return this.http.get<League[]>(`${this.API}/mine`, { headers: this.authHeaders() });
  }

  getLeague(id: string) {
    return this.http.get<LeagueDetail>(`${this.API}/${id}`);
  }

  createLeague(payload: { name: string; playoff_counts: boolean; pontos_extra: number }) {
    return this.http.post<League>(this.API, payload, { headers: this.authHeaders() });
  }

  updateLeague(
    id: string,
    payload: { name: string; playoff_counts: boolean; pontos_extra: number },
  ) {
    return this.http.put<League>(`${this.API}/${id}`, payload, { headers: this.authHeaders() });
  }

  deleteLeague(id: string) {
    return this.http.delete(`${this.API}/${id}`, { headers: this.authHeaders() });
  }

  addOrganizer(id: string, email: string) {
    return this.http.post<LeagueOrganizer[]>(
      `${this.API}/${id}/organizers`,
      { email },
      { headers: this.authHeaders() },
    );
  }

  removeOrganizer(id: string, userId: string) {
    return this.http.delete<LeagueOrganizer[]>(`${this.API}/${id}/organizers/${userId}`, {
      headers: this.authHeaders(),
    });
  }
}
