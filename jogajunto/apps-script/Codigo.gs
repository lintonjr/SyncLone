/* ==========================================================================
   Joga Junto — recebe as inscrições do hotsite e grava na planilha.
   Cole este arquivo em Extensões > Apps Script da planilha e publique
   como app da Web (ver README.md).
   ========================================================================== */

var ABA = 'Inscrições';

/* Limite de vagas por torneio. ESTA é a lista que vale — o site só mostra,
   quem recusa é aqui. Torneio ausente desta lista = sem limite. */
var LIMITES = {
  'pokemon-standard': 100   // Lote 1
};

var CABECALHO = [
  'Data/hora', 'Nome', 'WhatsApp', 'E-mail', 'Nascimento', 'Idade no evento',
  'Responsável', 'ID de jogador', 'Torneios', 'Aceite'
];

/* -------------------------------------------------------------------------- */
function doGet(e) {
  var acao = (e && e.parameter && e.parameter.acao) || '';
  if (acao === 'vagas') return json({ ok: true, ocupadas: contar(aba()) });
  return json({ ok: true });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    // sem o lock, duas inscrições simultâneas passam do limite ou se sobrescrevem
    lock.waitLock(20000);
  } catch (err) {
    return json({ ok: false, erro: 'Muita gente se inscrevendo agora. Tente de novo em instantes.' });
  }

  try {
    var d;
    try {
      d = JSON.parse(e.postData.contents);
    } catch (err) {
      return json({ ok: false, erro: 'Dados inválidos.' });
    }

    // isca anti-robô: humano nunca vê o campo, então nunca o preenche
    if (texto(d.sobrenome)) return json({ ok: true });

    var torneios = Array.isArray(d.torneios) ? d.torneios.map(texto).filter(String) : [];
    var nome  = texto(d.nome);
    var email = texto(d.email);
    var fone  = texto(d.whatsapp);
    var nasc  = texto(d.nascimento);
    var idade = idadeNoEvento(nasc);

    // o navegador já validou, mas este endereço é público: revalidar é obrigatório
    if (nome.length < 3)                      return erro('Nome incompleto.');
    if (!/^\S+@\S+\.\S{2,}$/.test(email))     return erro('E-mail inválido.');
    var so = fone.replace(/\D/g, '');
    if (so.length < 10 || so.length > 13)     return erro('WhatsApp inválido.');
    if (idade === null || idade < 0 || idade > 120) return erro('Data de nascimento inválida.');
    if (idade < 18 && texto(d.responsavel).length < 3) return erro('Falta o nome do responsável.');
    if (!torneios.length)                     return erro('Nenhum torneio escolhido.');
    if (d.aceite !== true)                    return erro('É preciso aceitar o regulamento.');

    var sheet = aba();
    var ocupadas = contar(sheet);

    // mesma pessoa não ocupa duas vagas do mesmo torneio
    if (jaInscrito(sheet, email, torneios)) {
      return json({ ok: false, erro: 'Este e-mail já está inscrito neste torneio.', ocupadas: ocupadas });
    }

    var lotados = torneios.filter(function (t) {
      return LIMITES[t] && (ocupadas[t] || 0) >= LIMITES[t];
    });
    if (lotados.length) {
      return json({
        ok: false,
        erro: 'Lote esgotado em: ' + lotados.join(', ') + '. Desmarque e tente os outros.',
        ocupadas: ocupadas
      });
    }

    sheet.appendRow([
      new Date(), nome, fone, email, nasc, idade,
      texto(d.responsavel), texto(d.playerId), torneios.join(', '), 'Sim'
    ]);

    ocupadas = contar(sheet);
    return json({ ok: true, ocupadas: ocupadas });

  } catch (err) {
    return json({ ok: false, erro: 'Erro inesperado. Tente de novo.' });
  } finally {
    lock.releaseLock();
  }
}

/* -------------------------------------------------------------------------- */
function aba() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s = ss.getSheetByName(ABA);
  if (!s) {
    s = ss.insertSheet(ABA);
    s.appendRow(CABECALHO);
    s.getRange(1, 1, 1, CABECALHO.length).setFontWeight('bold');
    s.setFrozenRows(1);
  }
  return s;
}

/* Quantas inscrições cada torneio já tem. */
function contar(sheet) {
  var n = sheet.getLastRow();
  var out = {};
  if (n < 2) return out;
  var col = CABECALHO.indexOf('Torneios') + 1;
  var vals = sheet.getRange(2, col, n - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) {
    var ts = String(vals[i][0]).split(',');
    for (var j = 0; j < ts.length; j++) {
      var t = ts[j].trim();
      if (t) out[t] = (out[t] || 0) + 1;
    }
  }
  return out;
}

function jaInscrito(sheet, email, torneios) {
  var n = sheet.getLastRow();
  if (n < 2) return false;
  var cE = CABECALHO.indexOf('E-mail') + 1;
  var cT = CABECALHO.indexOf('Torneios') + 1;
  var vals = sheet.getRange(2, 1, n - 1, CABECALHO.length).getValues();
  var alvo = email.toLowerCase();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][cE - 1]).trim().toLowerCase() !== alvo) continue;
    var ts = String(vals[i][cT - 1]).split(',').map(function (s) { return s.trim(); });
    for (var j = 0; j < torneios.length; j++) {
      if (ts.indexOf(torneios[j]) !== -1) return true;
    }
  }
  return false;
}

/* Idade no primeiro dia do evento, não na data da inscrição. */
function idadeNoEvento(nascimento) {
  var n = new Date(nascimento + 'T00:00:00');
  if (isNaN(n.getTime())) return null;
  var ref = new Date('2026-12-18T00:00:00');
  var i = ref.getFullYear() - n.getFullYear();
  var m = ref.getMonth() - n.getMonth();
  if (m < 0 || (m === 0 && ref.getDate() < n.getDate())) i--;
  return i;
}

function texto(v) { return v == null ? '' : String(v).trim().slice(0, 200); }
function erro(msg) { return json({ ok: false, erro: msg }); }
function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
