# Five Superfã · inscrição

Página de inscrição para a gravação presencial do *Sai da Média* em Orlando
(29/01/2027, das 10h às 12h). A divulgação sai nos episódios de 24/12 e 31/12;
a data de encerramento das inscrições ainda vai ser definida.

O banner (Paty à esquerda, Geronimo à direita) é o fundo do topo, e todo o
conteúdo fica centralizado no espaço escuro entre os dois. No desktop o título
é mais largo (na altura das cabeças) e o resto mais estreito (na altura dos
microfones). No tablet a mesma foto fica em cima, com o logo entre os dois, e
o texto vem centralizado embaixo. No celular entra uma foto em pé
(`banner-celular.webp`) de fundo, e o conteúdo, alinhado à esquerda, começa
abaixo das pessoas. Data e local aparecem numa tarja no
estilo dos GCs do YouTube do podcast. O formulário fica num popup (`<dialog>`),
que abre pelo botão do topo ou pelo botão fixo do celular.

```
inscricao/
├── index.html        página + popup (CSS inline, gerado do styles.css)
├── styles.css        fonte do CSS das duas páginas
├── app.js            popup, validação, envio para os webhooks e redirect
├── obrigado/         "Inscrição recebida!" (usa ../assets/)
├── assets/           Montserrat, logo, banner (960/1280/1672 + celular), favicon
└── .htaccess         compressão e cache (vale também para obrigado/)
```

**Link direto para o formulário:** `…/inscricao/#inscrever` já abre o popup
(bom para a bio e para os stories). UTMs vão antes do `#`: `…/inscricao/?utm_source=ig#inscrever`.

**Banner do celular:** `banner-celular.webp` (941x1672) é uma foto própria,
em pé. A tarja começa a 84% da largura da tela (o `padding-top` do `.fs-hero`
no bloco do celular), na frente dos pés dos microfones e abaixo das pessoas. Trocou essa foto?
Confira se as pessoas continuam acabando na mesma altura.

## Webhook

A inscrição vai para o n8n (IGT), configurado no topo do `app.js`:

`https://webhook.igtcoaching.com.br/webhook/8a98947f-a768-4ce5-ab73-3838332777ec`

O envio é "dispara e segue": se o webhook falhar, a pessoa ainda vai para o obrigado.
Mexeu no `app.js`? Incremente o `?v=` no `index.html` (`app.js?v=3` → `?v=4`).

O POST (`application/json`) leva este JSON:

```json
{
  "nome": "Maria Souza",
  "email": "maria@exemplo.com",
  "whatsapp": "+55 (11) 98765-4321",
  "telefone": "+5511987654321",
  "instagram": "@maria.souza",
  "historia": "texto livre, até 1500 caracteres",
  "confirma_superfa": "sim",
  "confirma_orlando": "sim",
  "pagina": "fives-superfa-inscricao",
  "form_name": "fives-superfa-inscricao",
  "utm_campaign": "", "utm_medium": "", "utm_source": "", "utm_content": "", "utm_term": "",
  "data": "24/12/2026"
}
```

Os parâmetros da URL (UTMs, fbclid etc.) seguem até o `obrigado/`.

## Regerar o CSS inline

Os dois `<style>` são o `styles.css` minificado. Depois de editar o `styles.css`, rode dentro desta pasta:

```python
import re, io
css = io.open('styles.css', encoding='utf-8').read()
css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
css = re.sub(r'\s+', ' ', css)
css = re.sub(r'\s*([{};,])\s*', r'\1', css)
css = re.sub(r':\s+', ':', css).replace(';}', '}')
css = re.sub(r'\s+!important', '!important', css).strip()
assert css.count('{') == css.count('}'), 'chaves desbalanceadas'
for page, prefix in (('index.html', ''), ('obrigado/index.html', '../')):
    out = css.replace("url('assets/", "url('" + prefix + "assets/")
    html = io.open(page, encoding='utf-8').read()
    html = re.sub(r'<style>.*?</style>', lambda m: '<style>' + out + '</style>', html, count=1, flags=re.S)
    io.open(page, 'w', encoding='utf-8', newline='\n').write(html)
```

## Testar localmente

`python -m http.server` dentro desta pasta e abra
`http://localhost:8000/?utm_source=teste`. Enviar o formulário leva para
`/obrigado/?utm_source=teste`.
