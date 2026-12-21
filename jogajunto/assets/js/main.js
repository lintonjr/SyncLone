/* ==========================================================================
   Joga Junto — hotsite
   Monta as listas a partir de conteudo.js e envia a inscrição para a planilha.
   ========================================================================== */
(function () {
  'use strict';

  /* --- ícones das atrações (traço grosso, no estilo das peças) ------------ */
  const T = 'fill="none" stroke="#2d0a45" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
  const ICONES = {
    dado:    `<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="4" ${T}/><circle cx="8.5" cy="8.5" r="1.5" fill="#2d0a45"/><circle cx="15.5" cy="8.5" r="1.5" fill="#2d0a45"/><circle cx="12" cy="12" r="1.5" fill="#2d0a45"/><circle cx="8.5" cy="15.5" r="1.5" fill="#2d0a45"/><circle cx="15.5" cy="15.5" r="1.5" fill="#2d0a45"/></svg>`,
    d20:     `<svg viewBox="0 0 24 24"><path d="M12 2.5 21 7.5v9L12 21.5 3 16.5v-9z" ${T}/><path d="M12 2.5 7 12l5 9.5M12 2.5l5 9.5-5 9.5M7 12h10" ${T}/></svg>`,
    xadrez:  `<svg viewBox="0 0 24 24"><circle cx="12" cy="6" r="3" ${T}/><path d="M9.2 8.6 7.5 14h9l-1.7-5.4" ${T}/><path d="M6 14h12l1 6H5z" ${T}/></svg>`,
    espadas: `<svg viewBox="0 0 24 24"><path d="M3 3.5h3.5L18 15l-2.5 2.5L4 6z" ${T}/><path d="M21 3.5h-3.5L6 15l2.5 2.5L20 6z" ${T}/><path d="M14.5 17.5 18 21M9.5 17.5 6 21" ${T}/></svg>`,
    alvo:    `<svg viewBox="0 0 24 24"><circle cx="11" cy="13" r="8.5" ${T}/><circle cx="11" cy="13" r="4.5" ${T}/><circle cx="11" cy="13" r="1.2" fill="#2d0a45"/><path d="M11 13 21 3M17.5 3H21v3.5" ${T}/></svg>`,
    cartas:  `<svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="11" height="15" rx="2" ${T} transform="rotate(-12 8 13.5)"/><rect x="10.5" y="4" width="11" height="15" rx="2" ${T} transform="rotate(10 16 11.5)"/></svg>`,
    trofeu:  `<svg viewBox="0 0 24 24"><path d="M7 3.5h10v6a5 5 0 0 1-10 0z" ${T}/><path d="M7 5H4.5v2A3.5 3.5 0 0 0 8 10.5M17 5h2.5v2a3.5 3.5 0 0 1-3.5 3.5" ${T}/><path d="M12 14.5v3M8.5 20.5h7" ${T}/></svg>`,
    bingo:   `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" ${T}/><circle cx="12" cy="12" r="5.2" ${T}/><path d="M10.4 10.3h1.6a1.1 1.1 0 0 1 0 2.2h-1.6zm0 2.2h1.8a1.1 1.1 0 0 1 0 2.2h-1.8z" ${T} stroke-width="1.5"/></svg>`,
  };

  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  /* Vagas já ocupadas, vindas da planilha. Fica vazio se o endpoint não responder. */
  let ocupadas = {};

  /* ---------------------------------------------------------------------- */
  /*  Textos fixos vindos do conteudo.js                                     */
  /* ---------------------------------------------------------------------- */
  function textos() {
    const quando = `${EVENTO.datas} · ${EVENTO.horario}`;
    $('#hero-quando').textContent = quando;
    $('#hero-onde').textContent = EVENTO.local;
    $('#hero-slogan').textContent = EVENTO.slogan;
    $('#local-endereco').textContent = EVENTO.endereco;
    $('#local-quando').textContent = `${quando} · ${EVENTO.local}`;
    $('#local-mapa').href = EVENTO.mapa;
    $('#link-sympla').href = EVENTO.sympla;
    $('#rodape-insta').href = EVENTO.instagram;
    $('#rodape-insta').textContent = EVENTO.arroba;
    document.title = `${EVENTO.nome} — ${EVENTO.chamada}`;
  }

  /* ---------------------------------------------------------------------- */
  /*  Vagas                                                                  */
  /* ---------------------------------------------------------------------- */
  function restantes(t) {
    if (!t.vagas) return null;                 // sem limite publicado
    return Math.max(0, t.vagas - (ocupadas[t.id] || 0));
  }

  function selo(t) {
    const r = restantes(t);
    if (r === null) return t.destaque ? '<span class="selo">Torneio principal</span>' : '';
    if (r === 0) return '<span class="selo selo--esgotado">Lote esgotado</span>';
    const lote = t.lote ? `${esc(t.lote)} · ` : '';
    const texto = r === t.vagas ? `${t.vagas} vagas` : `restam ${r} de ${t.vagas}`;
    return `<span class="selo selo--vagas">${lote}${texto}</span>`;
  }

  /* ---------------------------------------------------------------------- */
  /*  Listas                                                                 */
  /* ---------------------------------------------------------------------- */
  function linha(rot, val) {
    return val ? `<li><span>${esc(rot)}</span><b>${esc(val)}</b></li>` : '';
  }

  function torneios() {
    $('#lista-torneios').innerHTML = TORNEIOS.map((t) => `
      <article class="card ${t.destaque ? 'card-roxo' : ''} torneio">
        ${selo(t)}
        <span class="torneio__jogo">${esc(t.jogo)}</span>
        <h3>${esc(t.nome)}</h3>
        <ul class="torneio__dados">
          ${linha('Formato', t.formato)}
          ${linha('Dia', t.dia)}
          ${linha('Horário', t.hora)}
          <li><span>Inscrição</span><b><a href="${esc(EVENTO.sympla)}"
              target="_blank" rel="noopener">Sympla</a></b></li>
          ${linha('Premiação', t.premiacao)}
        </ul>
        ${t.obs ? `<p class="dica">${esc(t.obs)}</p>` : ''}
        <p class="torneio__acao">
          <a class="btn btn-sm ${t.destaque ? 'btn-branco' : ''}" href="#inscricao"
             data-torneio="${esc(t.id)}">Quero disputar</a>
        </p>
      </article>`).join('');
  }

  function atracoes() {
    $('#lista-atracoes').innerHTML = ATRACOES.map((a) => `
      <article class="card ${a.escuro ? 'card-roxo' : ''} atracao">
        <span class="atracao__icone" aria-hidden="true">${ICONES[a.icone] || ICONES.dado}</span>
        <span><h3>${esc(a.titulo)}</h3><p>${esc(a.texto)}</p></span>
      </article>`).join('');
  }

  function lojas() {
    $('#lista-lojas').innerHTML = LOJAS.map((l) => {
      const dentro = l.logo
        ? `<img src="${esc(l.logo)}" alt="${esc(l.nome)}">`
        : `<span>${esc(l.nome)}<br>logo em breve</span>`;
      const slot = `<div class="logo-slot">${dentro}</div>`;
      return l.site
        ? `<a href="${esc(l.site)}" target="_blank" rel="noopener">${slot}</a>`
        : slot;
    }).join('');
  }

  function comidas() {
    $('#lista-comidas').innerHTML = COMIDAS.map((c) => `
      <article class="card">
        <h3>${esc(c.nome)}</h3>
        <p>${esc(c.detalhe)}</p>
      </article>`).join('');
  }

  /* ---------------------------------------------------------------------- */
  /*  Opções do formulário                                                   */
  /* ---------------------------------------------------------------------- */
  function opcoes() {
    const itens = TORNEIOS.map((t) => {
      const r = restantes(t);
      const cheio = r === 0;
      const detalhe = [t.dia, t.hora, t.formato].filter((v) => v && v !== 'a confirmar').join(' · ');
      return `
        <label class="opcao" ${cheio ? 'data-esgotado' : ''}>
          <input type="checkbox" name="torneios" value="${esc(t.id)}" ${cheio ? 'disabled' : ''}>
          <span><b>${esc(t.nome)}</b>${esc(detalhe || 'Detalhes a confirmar')}${
            cheio ? ' — <strong>lote esgotado</strong>' : ''}</span>
        </label>`;
    });
    $('#opcoes-torneios').innerHTML = itens.join('');
  }

  /* Clique em "Quero disputar" já marca o torneio lá embaixo. */
  function atalhos() {
    document.addEventListener('click', (ev) => {
      const a = ev.target.closest('a[data-torneio]');
      if (!a) return;
      const cx = document.querySelector(`#opcoes-torneios input[value="${CSS.escape(a.dataset.torneio)}"]`);
      if (cx && !cx.disabled) cx.checked = true;
    });
  }

  /* ---------------------------------------------------------------------- */
  /*  Validação                                                              */
  /* ---------------------------------------------------------------------- */
  function idadeEm(nascimento, ref) {
    const n = new Date(nascimento + 'T00:00:00');
    if (isNaN(n)) return null;
    let i = ref.getFullYear() - n.getFullYear();
    const m = ref.getMonth() - n.getMonth();
    if (m < 0 || (m === 0 && ref.getDate() < n.getDate())) i--;
    return i;
  }

  /* O comprovante do Sympla. As mesmas regras valem de novo no Apps Script:
     este arquivo roda no navegador de quem envia, então aqui não protege nada. */
  const TIPOS_COMPROVANTE = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
  const MAX_COMPROVANTE = 5 * 1024 * 1024;

  /* O Apps Script não recebe multipart, então o arquivo viaja em base64 no JSON. */
  function leBase64(file) {
    return new Promise((ok, falha) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(',')[1]);
      r.onerror = () => falha(new Error('não deu para ler o arquivo'));
      r.readAsDataURL(file);
    });
  }

  /* Menoridade vale no dia do evento, não no dia da inscrição. */
  const DIA_DO_EVENTO = new Date('2027-01-09T00:00:00');

  function valida(d) {
    const e = [];
    if (d.nome.trim().length < 3) e.push('Escreva seu nome completo.');
    if (!/^\S+@\S+\.\S{2,}$/.test(d.email.trim())) e.push('Confira o e-mail.');
    const fone = d.whatsapp.replace(/\D/g, '');
    if (fone.length < 10 || fone.length > 13) e.push('Confira o WhatsApp, com DDD.');

    const idade = idadeEm(d.nascimento, DIA_DO_EVENTO);
    if (idade === null || idade < 0 || idade > 120) e.push('Confira a data de nascimento.');
    else if (idade < 18 && d.responsavel.trim().length < 3) {
      e.push('Menores de 18 anos precisam do nome do responsável.');
    }

    if (!d.torneios.length) e.push('Escolha pelo menos um torneio.');
    if (!d.comprovante) e.push('Anexe o comprovante da inscrição no Sympla.');
    else if (TIPOS_COMPROVANTE.indexOf(d.comprovante.type) === -1) {
      e.push('O comprovante precisa ser PDF, PNG, JPG ou WebP.');
    } else if (d.comprovante.size > MAX_COMPROVANTE) {
      e.push('O comprovante passa de 5 MB. Mande o PDF do Sympla ou uma foto menor.');
    }
    if (!d.aceite) e.push('É preciso aceitar o regulamento para se inscrever.');
    return e;
  }

  function mostraErro(msg) {
    const el = $('#aviso-erro');
    el.innerHTML = msg;
    el.hidden = false;
    $('#aviso-ok').hidden = true;
    el.scrollIntoView({ block: 'center' });
  }

  /* ---------------------------------------------------------------------- */
  /*  Envio                                                                  */
  /* ---------------------------------------------------------------------- */
  function formulario() {
    const form = $('#form-inscricao');
    const btn = $('#btn-enviar');
    const nasc = $('#nascimento');
    const campoResp = $('#campo-responsavel');

    // responsável só aparece (e só é exigido) para menor de 18 no dia do evento
    nasc.addEventListener('change', () => {
      const i = idadeEm(nasc.value, DIA_DO_EVENTO);
      campoResp.hidden = !(i !== null && i >= 0 && i < 18);
    });

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();

      const d = {
        nome: $('#nome').value,
        whatsapp: $('#whatsapp').value,
        email: $('#email').value,
        nascimento: $('#nascimento').value,
        responsavel: $('#responsavel').value,
        playerId: $('#playerId').value,
        aceite: $('#aceite').checked,
        comprovante: $('#comprovante').files[0] || null,
        sobrenome: $('#sobrenome').value, // honeypot
        torneios: Array.from(form.querySelectorAll('input[name=torneios]:checked')).map((c) => c.value),
      };

      const erros = valida(d);
      if (erros.length) {
        mostraErro('<strong>Falta ajustar:</strong><br>• ' + erros.map(esc).join('<br>• '));
        return;
      }

      if (!ENDPOINT_INSCRICAO) {
        mostraErro('A confirmação pelo site ainda não está no ar. Garanta sua inscrição no ' +
          '<a href="' + esc(EVENTO.sympla) + '" target="_blank" rel="noopener">Sympla</a> e fale com a ' +
          'gente no <a href="' + esc(EVENTO.instagram) + '" target="_blank" rel="noopener">Instagram</a>.');
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Enviando…';
      $('#aviso-erro').hidden = true;

      try {
        const corpo = Object.assign({}, d, {
          comprovante: {
            nome: d.comprovante.name,
            tipo: d.comprovante.type,
            dados: await leBase64(d.comprovante),
          },
        });

        // text/plain evita o preflight CORS, que o Apps Script não responde
        const r = await fetch(ENDPOINT_INSCRICAO, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(corpo),
        });
        const res = await r.json();

        if (!res.ok) {
          mostraErro(esc(res.erro || 'Não foi possível concluir. Tente de novo em instantes.'));
          if (res.ocupadas) { ocupadas = res.ocupadas; torneios(); opcoes(); }
          return;
        }

        form.innerHTML = `
          <div class="aviso aviso--ok" role="status">
            <strong>Confirmação recebida!</strong><br>
            Conferimos seu comprovante e mandamos os detalhes para <b>${esc(d.email)}</b>.
            No dia, procure o credenciamento no Piso L2 com um documento com foto.
          </div>`;
        form.scrollIntoView({ block: 'center' });
      } catch (err) {
        mostraErro('Não conseguimos falar com o servidor. Confira sua conexão e tente de novo — ' +
          'ou chame a gente no <a href="' + esc(EVENTO.instagram) + '" target="_blank" rel="noopener">Instagram</a>.');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Confirmar inscrição';
      }
    });
  }

  /* Busca quantas vagas já foram tomadas. Se falhar, a página segue sem contador. */
  async function vagas() {
    if (!ENDPOINT_INSCRICAO) return;
    try {
      const r = await fetch(ENDPOINT_INSCRICAO + '?acao=vagas');
      const res = await r.json();
      if (res && res.ocupadas) { ocupadas = res.ocupadas; torneios(); opcoes(); }
    } catch (_) { /* contador é opcional; o limite real é aplicado no servidor */ }
  }

  /* ---------------------------------------------------------------------- */
  textos();
  torneios();
  atracoes();
  lojas();
  comidas();
  opcoes();
  atalhos();
  formulario();
  vagas();
})();
