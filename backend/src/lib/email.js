const { SESv2Client, SendEmailCommand } = require('@aws-sdk/client-sesv2');

/**
 * Envio de e-mail transacional.
 *
 * Mesma forma de `lib/armazenamento.js`: duas implementações com a mesma
 * interface — `enviar({ para, assunto, texto })` — escolhidas pelo ambiente, e
 * injetáveis no teste. Sem remetente configurado (Docker e `npm run dev`), o
 * "envio" é uma linha no log com o conteúdo, o que faz o fluxo inteiro ser
 * exercitável na máquina de quem desenvolve, sem AWS e sem sandbox.
 *
 * Só texto, sem HTML. Um link de redefinição não ganha nada com marcação, e um
 * corpo em duas versões é duas vezes o que pode divergir.
 */

/**
 * SES de verdade.
 *
 * `ReplyToAddresses` existe porque o domínio não recebe e-mail: o remetente é um
 * `nao-responda@`, e cliente de loja pequena responde ao e-mail. Sem um endereço
 * de resposta que alguém lê, "não consegui, e agora?" vira silêncio.
 */
function emailSes({ remetente, resposta, regiao, cliente } = {}) {
  const ses = cliente ?? new SESv2Client({ region: regiao });
  return {
    destino: 'ses',
    async enviar({ para, assunto, texto }) {
      await ses.send(
        new SendEmailCommand({
          FromEmailAddress: remetente,
          Destination: { ToAddresses: [para] },
          ...(resposta && { ReplyToAddresses: [resposta] }),
          Content: {
            Simple: {
              Subject: { Data: assunto, Charset: 'UTF-8' },
              Body: { Text: { Data: texto, Charset: 'UTF-8' } },
            },
          },
        })
      );
    },
  };
}

/**
 * Desenvolvimento: o e-mail vai para o log, inteiro.
 *
 * De propósito com o corpo junto — é o link de redefinição que quem desenvolve
 * precisa clicar, e mandá-lo para lugar nenhum tornaria o fluxo intestável fora
 * da AWS. Em produção esta implementação não é escolhida (ver `emailDoAmbiente`).
 */
function emailLog({ log = console } = {}) {
  return {
    destino: 'log',
    async enviar({ para, assunto, texto }) {
      log.log(`[email] para=${para} assunto=${JSON.stringify(assunto)}\n${texto}`);
    },
  };
}

/** A implementação deste processo, decidida uma vez a partir do ambiente. */
function emailDoAmbiente(env = process.env) {
  const remetente = env.EMAIL_REMETENTE?.trim();
  if (!remetente) return emailLog();
  return emailSes({
    remetente,
    resposta: env.EMAIL_RESPOSTA?.trim() || null,
    regiao: env.AWS_REGION?.trim() || 'us-east-2',
  });
}

let padrao;
const obterEmail = () => (padrao ??= emailDoAmbiente());

module.exports = { emailSes, emailLog, emailDoAmbiente, obterEmail };
