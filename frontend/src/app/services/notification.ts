import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { tap } from 'rxjs/operators';

export interface Notification {
  id: string;
  user_id: string;
  /**
   * A frase pronta, como o servidor a escrevia antes. Só as linhas antigas a
   * têm; as novas trazem `code` e quem traduz é a tela.
   */
  message: string | null;
  code: string | null;
  params: Record<string, string | number> | null;
  read: number;
  created_at: string;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly API = `${environment.apiUrl}/notifications`;
  notifications = signal<Notification[]>([]);
  unreadCount = signal(0);

  constructor(private http: HttpClient) {}

  load() {
    return this.http.get<Notification[]>(this.API).pipe(
      tap((notes) => {
        this.notifications.set(notes);
        this.unreadCount.set(notes.filter((n) => !n.read).length);
      }),
    );
  }

  markRead(id: string) {
    return this.http.put(`${this.API}/${id}/read`, {}).pipe(
      tap(() => {
        this.notifications.update((ns) => ns.map((n) => (n.id === id ? { ...n, read: 1 } : n)));
        this.unreadCount.update((c) => Math.max(0, c - 1));
      }),
    );
  }

  // Logout: a caixa do próximo usuário não pode herdar a contagem do anterior.
  reset() {
    this.notifications.set([]);
    this.unreadCount.set(0);
  }

  markAllRead() {
    return this.http.put(`${this.API}/read-all`, {}).pipe(
      tap(() => {
        this.notifications.update((ns) => ns.map((n) => ({ ...n, read: 1 })));
        this.unreadCount.set(0);
      }),
    );
  }
}
