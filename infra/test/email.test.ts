import { test } from 'node:test';
import assert from 'node:assert';
import { ambiente, json, montarTeste, unico } from './ajuda';

/**
 * E-mail transacional: a identidade do domínio, o endurecimento do envio e os
 * registros de DNS que o construct escreve sozinho.
 *
 * Cada asserção aqui guarda uma decisão que custaria caro descobrir no primeiro
 * envio real — e três delas guardam coisas que o CDK faz por baixo do pano, que
 * é justamente o tipo de comportamento que some num upgrade sem ninguém notar.
 */
const { tpl } = montarTeste();
const app = tpl.app;

const identidade = unico(app, 'AWS::SES::EmailIdentity');
const conjunto = unico(app, 'AWS::SES::ConfigurationSet');
const registros = Object.values(app.findResources('AWS::Route53::RecordSet')) as any[];
const container = unico(app, 'AWS::ECS::TaskDefinition').Properties.ContainerDefinitions[0];

test('email: a identidade é a zona do projeto, com o configuration set junto', () => {
  assert.equal(identidade.Properties.EmailIdentity, 'mercadiastore.online');
  assert.ok(identidade.Properties.ConfigurationSetAttributes.ConfigurationSetName);
});

test('email: não entrega em claro — um link de senha exige TLS', () => {
  // REQUIRE em vez do padrão: o que viaja é credencial, não propaganda.
  assert.equal(conjunto.Properties.DeliveryOptions.TlsPolicy, 'REQUIRE');
});

test('email: retorno e reclamação têm destino', () => {
  // Sem isto, bounce e complaint somem — e o pedido de saída da sandbox fica sem
  // resposta para a pergunta que a AWS mais faz.
  assert.equal(conjunto.Properties.ReputationOptions.ReputationMetricsEnabled, true);
  assert.deepEqual(conjunto.Properties.SuppressionOptions.SuppressedReasons, ['BOUNCE', 'COMPLAINT']);
});

test('email: os três CNAME do DKIM nascem na zona, sem token copiado à mão', () => {
  const dkim = registros.filter((r) => r.Properties.Type === 'CNAME'
    && json(r.Properties.Name).includes('DkimDNSTokenName'));
  assert.equal(dkim.length, 3);
  for (const r of dkim) assert.equal(r.Properties.HostedZoneId, 'Z0TESTE00000000');
});

test('email: o MAIL FROM próprio alinha o SPF à loja, não à Amazon', () => {
  const mx = registros.find((r) => r.Properties.Type === 'MX');
  assert.equal(mx.Properties.Name, 'bounce.mercadiastore.online.');
  // A região importa: endpoint de outra região seria tráfego cruzado silencioso.
  assert.deepEqual(mx.Properties.ResourceRecords, ['10 feedback-smtp.us-east-2.amazonses.com']);

  const spf = registros.find((r) => r.Properties.Type === 'TXT'
    && json(r.Properties.ResourceRecords).includes('spf1'));
  assert.equal(spf.Properties.Name, 'bounce.mercadiastore.online.');
  assert.deepEqual(spf.Properties.ResourceRecords, ['"v=spf1 include:amazonses.com ~all"']);
});

test('email: a task manda e-mail só pela identidade dela, nunca por `*`', () => {
  const politicas = Object.values(app.findResources('AWS::IAM::Policy')) as any[];
  const ses = politicas
    .flatMap((p) => p.Properties.PolicyDocument.Statement as any[])
    .filter((s) => json(s.Action).includes('ses:'));

  // Dois recursos, nao um: enviar COM configuration set e autorizado contra a
  // identidade E contra o conjunto. Faltando o segundo, o primeiro envio em
  // producao voltou AccessDenied.
  assert.equal(ses.length, 2);
  for (const s of ses) {
    assert.deepEqual(s.Action, ['ses:SendEmail', 'ses:SendRawEmail']);
    assert.notEqual(s.Resource, '*');
  }
  assert.ok(ses.some((s) => json(s.Resource).includes(':ses:us-east-2:111122223333:identity/')));
  assert.ok(ses.some((s) => json(s.Resource).includes(':ses:us-east-2:111122223333:configuration-set/')));
});

test('email: o backend recebe o remetente, derivado da zona', () => {
  assert.equal(ambiente(container).EMAIL_REMETENTE, 'nao-responda@mercadiastore.online');
});

test('email: a resposta vai para um endereco que alguem le', () => {
  // O remetente é um nao-responda@ num domínio que não recebe e-mail. Sem
  // Reply-To, a resposta do cliente se perde no vazio.
  assert.equal(ambiente(container).EMAIL_RESPOSTA, 'loja@exemplo.com');
});

test('email: o backend sabe o proprio endereco publico, para montar o link', () => {
  // Sem isto não há como escrever o link de redefinição dentro do e-mail: o
  // backend não conhecia o próprio domínio por nenhuma outra variável.
  assert.equal(ambiente(container).APP_URL, 'https://app.mercadiastore.online');
});

test('email: DMARC publicado, em modo so-observa e sem relatorio que nao chega', () => {
  const dmarc = registros.find((r) => r.Properties.Name === '_dmarc.mercadiastore.online.');
  assert.equal(dmarc.Properties.Type, 'TXT');
  // `p=none` não manda ninguém rejeitar nada: só declara a política.
  assert.deepEqual(dmarc.Properties.ResourceRecords, ['"v=DMARC1; p=none;"']);
  // Sem `rua`: relatório para fora do domínio exige autorização do destino
  // (RFC 7489 §7.1), que o gmail.com não publica — seria promessa não cumprida.
  assert.doesNotMatch(json(dmarc.Properties.ResourceRecords), /rua=/);
});

test('email: a raiz do dominio diz que nao recebe e-mail', () => {
  const raiz = registros.find((r) => r.Properties.Name === 'mercadiastore.online.' && r.Properties.Type === 'MX');
  // `0 .` (RFC 7505) encerra a tentativa na origem. Sem MX nenhum, o remetente
  // cairia no MX implícito e tentaria o A — que é o CloudFront.
  assert.deepEqual(raiz.Properties.ResourceRecords, ['0 .']);
});
