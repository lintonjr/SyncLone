# Hotsite Joga Junto

Página do evento de 9 e 10 de janeiro, no Manaus Plaza Shopping (Piso L2).
HTML, CSS e JavaScript puros — sem build, sem dependência, sem servidor.
A inscrição é vendida no **Sympla**; o formulário do site é a confirmação, onde
o jogador anexa o comprovante. Os dados caem numa planilha do Google e o
comprovante numa pasta do Drive da mesma conta.

```
index.html              a página
conteudo.js             textos, torneios, lojas           ← é aqui que você edita
assets/css/style.css    estilo
assets/js/main.js       monta as listas e envia a inscrição
assets/img/             logo, favicon e imagem de compartilhamento
apps-script/Codigo.gs   o que recebe a inscrição e grava na planilha
apps-script/teste.js    testes do Codigo.gs
```

## Ver a página na sua máquina

```bash
cd jogajunto
python3 -m http.server 8777
# abra http://localhost:8777
```

## Ligar as inscrições na planilha

Enquanto este passo não for feito, o formulário valida tudo mas manda a pessoa
para o Sympla em vez de enviar. Ninguém perde dado.

1. Crie uma planilha nova no Google Sheets.
2. **Extensões → Apps Script**. Apague o que estiver lá e cole o conteúdo de
   `apps-script/Codigo.gs`.
3. **Implantar → Nova implantação → App da Web**, com:
   - *Executar como*: **Eu**
   - *Quem pode acessar*: **Qualquer pessoa**

   Precisa ser "qualquer pessoa", senão o visitante do site não consegue enviar.
   Quem grava na planilha é a sua conta, não o visitante — ninguém ganha acesso
   à planilha por causa disso.
4. Copie a URL que aparece (termina em `/exec`) e cole em `conteudo.js`:

   ```js
   const ENDPOINT_INSCRICAO = 'https://script.google.com/macros/s/AKfy.../exec';
   ```

5. A aba `Inscrições` e a pasta `Joga Junto — comprovantes` no Drive são criadas
   sozinhas na primeira inscrição. Na primeira publicação o Google vai pedir
   autorização de acesso ao Drive — é essa pasta.

> Se a aba `Inscrições` já existir de antes, acrescente a coluna **Comprovante**
> no fim do cabeçalho. O script grava o link nessa posição de qualquer jeito; o
> cabeçalho é só para quem lê a planilha.

> Toda vez que você alterar o `Codigo.gs`, publique uma **nova versão**
> (Implantar → Gerenciar implantações → editar → Versão: Nova). Sem isso o
> Google continua servindo o código antigo.

## Vagas

O limite que vale está em `apps-script/Codigo.gs`, não no site:

```js
var LIMITES = {
  'pokemon-standard': 100   // Lote 1
};
```

O site só mostra o número; quem recusa o 101º é o script. Para abrir o lote 2,
troque o 100 por 200 ali e publique uma nova versão. Torneio que não estiver
nessa lista não tem limite.

O contador na tela ("restam 37 de 100") é carregado da planilha quando a página
abre. Se o Google estiver fora do ar, o contador simplesmente não aparece e o
resto da página continua funcionando.

## Cancelar uma inscrição

Não apague a linha: escreva qualquer coisa na coluna **Cancelado** (`sim`, um
`x`, a data — vale qualquer texto). A vaga volta na conta imediatamente e o
histórico de quem desistiu fica na planilha. O site mostra o número novo no
próximo carregamento, sem republicar nada.

Quem cancelou pode se inscrever de novo no mesmo torneio: a trava de e-mail
duplicado ignora as linhas canceladas.

O comprovante continua no Drive — a coluna guarda só o link. Se o cancelamento
for por privacidade, apague o arquivo na pasta também.

## Trocar os placeholders

Tudo que falta confirmar está marcado com `PLACEHOLDER` em `conteudo.js`:

```bash
grep -n PLACEHOLDER conteudo.js
```

- **Torneios**: premiação e o formato de Yu-Gi-Oh! (o valor fica no Sympla)
- **Lojas**: troque `logo: null` pelo caminho do arquivo, ex.
  `logo: 'assets/img/loja-fulano.png'`. Enquanto for `null`, aparece
  "logo em breve" num slot tracejado

## Logo

`assets/img/logo-jogajunto.png` foi recortado de um print do Instagram, então
tem serrilhado nas bordas. Quando o arquivo original (PNG com fundo
transparente ou SVG) aparecer, é só substituir mantendo o nome —
`favicon.png` e `og-jogajunto.jpg` também vieram daí e valem ser refeitos.

## Testes

```bash
node --test apps-script/teste.js
```

Cobrem o que não dá para conferir clicando: o limite de 100 vagas, a recusa do
101º inscrito, menor de idade sem responsável, e-mail repetido no mesmo torneio,
a isca anti-robô e o comprovante — tamanho, tipo e a recusa de um arquivo que
mente sobre o que é.

## Publicar

O hotsite vai para **jogajunto.mercadiastore.online**, em S3 + CloudFront
próprios — bucket e distribuição separados dos do ManaSync, para que publicar um
nunca derrube o outro.

Na primeira vez, duas etapas que só se fazem uma vez:

```bash
. scripts/aws-env.sh                       # na raiz do repositório
scripts/certificado.sh --hotsite --gravar  # certificado em us-east-1 + CNAME de validação
scripts/deploy.sh                          # cria a stack JogaJuntoHotsite
```

O ARN do certificado é gravado em `infra/cdk.context.json`, fora do git: ele
carrega o ID da conta e este repositório é público. Enquanto esse ARN não
existir, a stack do hotsite simplesmente não é montada e o deploy do ManaSync
segue normalmente.

Depois disso, cada atualização da página é só:

```bash
scripts/publicar-hotsite.sh
```

Sem build: a pasta já é o que vai para o ar. Sobem `index.html`, `conteudo.js` e
`assets/`; ficam de fora as referências de design, o `apps-script/` (que roda na
conta Google, não na AWS) e este README. O script avisa se o
`ENDPOINT_INSCRICAO` ainda estiver vazio — a página subiria bonita e ninguém
conseguiria se inscrever.

## Privacidade

A planilha guarda nome, WhatsApp, e-mail, data de nascimento e — para menores —
o nome do responsável. A pasta do Drive guarda os comprovantes, que costumam
trazer o nome e o e-mail de novo, às vezes os quatro últimos dígitos do cartão.
Mantenha o compartilhamento dos dois restrito a quem organiza e apague tudo
quando o evento acabar.

O comprovante é aceito só como PDF, PNG, JPG ou WebP, até 5 MB, e o script
confere os primeiros bytes do arquivo: o tipo declarado pelo navegador vem de
fora e não vale como prova.
