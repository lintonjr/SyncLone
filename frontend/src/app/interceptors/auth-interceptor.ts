import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../environments/environment';

/**
 * Anexa o crachá da sessão, quando há um.
 *
 * Antes isto era feito à mão em 37 chamadas, com cinco cópias do mesmo
 * `authHeaders()` espalhadas pelos serviços. Nada estava quebrado — o problema
 * era a classe de erro que isso deixa aberta: quem escrevesse uma chamada nova e
 * esquecesse o cabeçalho descobriria por um 401 sem explicação, em produção.
 *
 * Lê o token do armazenamento a cada chamada, e não de um valor guardado na
 * memória: ele muda em pontos que nenhum serviço observa — a troca de senha
 * devolve um token novo, e o interceptor de erro apaga a sessão num 401.
 *
 * Só nas chamadas da nossa API. Um `Authorization` vazando para qualquer outro
 * endereço seria entregar o crachá a quem não é dono dele; hoje não há chamada
 * externa, e esta guarda é o que mantém isso verdade quando houver.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) return next(req);

  let token: string | null = null;
  try {
    token = localStorage.getItem('token');
  } catch {
    // armazenamento bloqueado: segue como visitante
  }
  if (!token) return next(req);

  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
};
