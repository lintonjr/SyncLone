# Fontes mermaid dos diagramas do HLD

Os diagramas de `frontend/public/docs/index.html` são **SVG embutido**, não imagens: a
página não carrega script nenhum, e por isso o desenho precisa já vir renderizado. Estas
são as fontes de onde o SVG saiu.

| Arquivo | Onde aparece no HLD | Ids no HTML |
|---|---|---|
| [`avaliacao-estados.mmd`](avaliacao-estados.mmd) | 7.4 — a máquina de estados da OS | `svg-d7-neutral` · `svg-d7-dark` |
| [`avaliacao-er.mmd`](avaliacao-er.mmd) | 08 — o domínio de avaliação | `svg-d6-neutral` · `svg-d6-dark` |
| [`nucleo-er.mmd`](nucleo-er.mmd) | 08 — o núcleo de torneio | `svg-d4-neutral` · `svg-d4-dark` |

O `nucleo-er.mmd` foi **reescrito a partir do SVG** em 01/01/2027, quando a arbitragem
entrou no modelo: as entidades e os rótulos saíram do desenho antigo, e `event_judges` e
`penalties` entraram por cima. Ele segue a regra do desenho original — só entidades e
relações, sem atributos, porque quem detalha coluna é a tabela logo abaixo dele no HLD.
Ficaram de fora, pelo mesmo critério que já valia, as tabelas de histórico
(`user_history`, `event_player_history`), `password_resets` e o domínio de avaliação, que
tem diagrama próprio.

Os diagramas `d1`, `d2`, `d3` e `d5` (arquitetura e fluxos) foram renderizados antes deste
diretório existir e **ainda não têm fonte guardada** — para alterá-los, é preciso
reescrever o mermaid a partir do SVG, como foi feito com o `d4`.

## Como renderizar

Cada diagrama entra **duas vezes** na página, um para cada tema, e o CSS alterna entre
`.diagrama-claro` e `.diagrama-escuro`.

```bash
npm install @mermaid-js/mermaid-cli          # num diretório temporário; não é dependência do projeto
echo '{ "executablePath": "/usr/bin/google-chrome", "args": ["--no-sandbox"] }' > puppeteer.json
echo '{ "fontFamily": "IBM Plex Sans,system-ui,sans-serif" }' > config.json

for t in neutral dark; do
  mmdc -i avaliacao-estados.mmd -o estados-$t.svg -t $t -b transparent -p puppeteer.json -c config.json
done
```

Sem instalar nada: a mesma renderização sai do navegador, carregando o mermaid por
`import` de CDN e chamando `mermaid.render('svg-d4-neutral', fonte)` — o id pedido ali já
vira o id final, e não é preciso trocar nada depois. Foi assim que o `d4` foi refeito.

Pelo caminho do `mmdc`, no SVG gerado **troque `my-svg` pelo id final** (`svg-d7-neutral`, `svg-d7-dark`).
O mermaid usa esse mesmo prefixo em todos os ids internos e nos seletores do `<style>`; sem
a troca, os SVG da página colidem entre si e um herda o estilo do outro.

## Convenções que o HLD espera

- `-b transparent`: o fundo é da `.diagrama`, não do SVG
- Tema `neutral` para o claro, `dark` para o escuro
- Fonte **IBM Plex Sans**, a mesma da página
- Largura: o SVG escala com `max-width: 100%`, então um diagrama muito largo fica ilegível
  no celular. A máquina de estados foi desenhada em `direction TB` justamente por isso —
  em `LR` ela saía com 2431px de largura e o texto sumia ao escalar.
