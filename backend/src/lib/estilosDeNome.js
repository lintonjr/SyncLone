/**
 * Os estilos de nome que o administrador pode conceder.
 *
 * Lista fechada, e não cor livre, por dois motivos que já custaram caro neste
 * projeto: cor escolhida à mão some num dos dois temas (aconteceu com o ícone do
 * calendário e com a sombra das abas), e cada pessoa com um tom próprio
 * transforma "acertar o contraste" numa caçada a valores soltos.
 *
 * A receita de cada estilo (gradiente, sombra, cor de reserva) vive no CSS da
 * tela. Aqui fica só o contrato: quais chaves existem. Quem valida é o servidor;
 * a mesma lista alimenta o seletor do admin, e se as duas divergirem o pior caso
 * é a tela oferecer algo que o servidor recusa — nunca o contrário.
 */

const ESTILOS = [
  'dourado',
  'prata',
  'bronze',
  'esmeralda',
  'safira',
  'rubi',
  'ametista',
  'arco-iris',
];

/** O estilo existe? Nulo e vazio valem: são "sem estilo", o normal. */
const estiloValido = (chave) =>
  chave === null || chave === undefined || chave === '' || ESTILOS.includes(chave);

/** A chave como ela vai para o banco: vazio vira nulo. */
const normalizarEstilo = (chave) => (chave === '' || chave === undefined ? null : chave);

module.exports = { ESTILOS, estiloValido, normalizarEstilo };
