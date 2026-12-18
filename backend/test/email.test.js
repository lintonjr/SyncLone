const test = require('node:test');
const assert = require('node:assert');
const { emailSes, emailLog, emailDoAmbiente } = require('../src/lib/email');

test('email: sem remetente configurado, o envio vai para o log', async () => {
  // É o que faz o fluxo inteiro ser exercitável na máquina de quem desenvolve,
  // sem AWS e sem sandbox — o link aparece no log e a pessoa clica.
  const linhas = [];
  const alvo = emailLog({ log: { log: (m) => linhas.push(m) } });
  await alvo.enviar({ para: 'a@b.c', assunto: 'Oi', texto: 'o link' });
  assert.equal(alvo.destino, 'log');
  assert.match(linhas[0], /a@b\.c/);
  assert.match(linhas[0], /o link/);
});

test('email: o ambiente decide a implementacao', () => {
  assert.equal(emailDoAmbiente({}).destino, 'log');
  assert.equal(emailDoAmbiente({ EMAIL_REMETENTE: '  ' }).destino, 'log');
  assert.equal(emailDoAmbiente({ EMAIL_REMETENTE: 'x@y.z', AWS_REGION: 'us-east-2' }).destino, 'ses');
});

test('email: o comando do SES leva remetente, destino, resposta e UTF-8', async () => {
  const enviados = [];
  const alvo = emailSes({
    remetente: 'nao-responda@mercadiastore.online',
    resposta: 'loja@exemplo.com',
    cliente: { send: async (cmd) => enviados.push(cmd.input) },
  });
  await alvo.enviar({ para: 'jogador@exemplo.com', assunto: 'Redefinir', texto: 'Acentuação' });

  const [i] = enviados;
  assert.equal(i.FromEmailAddress, 'nao-responda@mercadiastore.online');
  assert.deepEqual(i.Destination.ToAddresses, ['jogador@exemplo.com']);
  // Sem Reply-To a resposta do cliente se perderia: o domínio não recebe e-mail.
  assert.deepEqual(i.ReplyToAddresses, ['loja@exemplo.com']);
  // Sem charset, acento vira caractere trocado na caixa de quem recebe.
  assert.equal(i.Content.Simple.Subject.Charset, 'UTF-8');
  assert.equal(i.Content.Simple.Body.Text.Charset, 'UTF-8');
  assert.equal(i.Content.Simple.Body.Text.Data, 'Acentuação');
});

test('email: sem endereco de resposta, o campo nem vai', async () => {
  const enviados = [];
  const alvo = emailSes({ remetente: 'x@y.z', resposta: null, cliente: { send: async (c) => enviados.push(c.input) } });
  await alvo.enviar({ para: 'a@b.c', assunto: 'x', texto: 'y' });
  // Campo vazio no comando seria recusado pelo SES; ausente é o certo.
  assert.equal('ReplyToAddresses' in enviados[0], false);
});
