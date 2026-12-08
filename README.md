<p align="center">
  <img src="build/brand/avivo-mark.svg" width="88" alt="Logo do Avivo">
</p>

<h1 align="center">Avivo</h1>

<p align="center">
  Programa de projeção grátis para igrejas: letras, Bíblia, vídeos e fundos animados no telão, no palco e na transmissão.<br>
  Feito pela <a href="https://igrejadonomedejesus.com">Igreja do Nome de Jesus</a>, em São Paulo.
</p>

<p align="center">
  <a href="https://avivo.igrejadonomedejesus.com"><b>Baixar</b></a> ·
  <a href="https://avivo.igrejadonomedejesus.com/#tutorial">Tutorial em vídeo</a> ·
  <a href="docs/INSTALADORES.md">Montar os instaladores</a> ·
  <a href="#español">Español</a>
</p>

<p align="center">
  <img src="docs/img/avivo-web.jpg" alt="Site do Avivo: digite jo 3 16 e o versículo aparece no telão">
</p>

## Digite `jo 3 16` e o versículo já está no telão

O operador escreve a referência e aperta Enter. Sem procurar livro, capítulo e versículo com o mouse. As setas passam
para o próximo versículo, e duas versões podem aparecer juntas.

<p align="center">
  <img src="docs/img/operador-biblia.jpg" width="49%" alt="Tela do operador com os livros da Bíblia">
  <img src="docs/img/telao.jpg" width="49%" alt="João 3:16 no telão">
</p>

## O que tem

| | |
|---|---|
| **Bíblia** | 14 versões livres incluídas (Bíblia Livre, Bíblia Portuguesa Mundial, Reina-Valera 1909, KJV e outras), duas ao mesmo tempo, histórico, favoritos e busca por palavra. |
| **Letras** | Editor com estrofe, coro, ponte e acordes. Importa de Holyrics (TXT/JSON), OpenLP, ProPresenter 6 e texto. Banco de letras da igreja que se atualiza sozinho. |
| **Voz** | Segue a leitura e passa sozinho para o próximo versículo. Ouve as citações do pregador e projeta. Funciona sem internet (Vosk). |
| **Fundos** | Estúdio com 95 visuais animados, 48 acabamentos e 15 paletas, que seguem a música. Vídeos e imagens também. |
| **Saídas** | Telão, palco (com acordes, próxima estrofe e relógio), OBS com fundo transparente e NDI no app de computador. |
| **Celular** | Controle pela rede ou pela internet: ao vivo, músicas, Bíblia, mídias, temas e avisos. |
| **Leve** | Escala sozinho em telas pequenas e tem modo leve para computadores fracos. Também roda no navegador. |
| **Idiomas** | Português e espanhol. |

<p align="center">
  <img src="docs/img/celular.jpg" width="260" alt="Controle pelo celular">
  &nbsp;&nbsp;
  <img src="docs/img/connect-obs.jpg" width="520" alt="Avivo Connect dentro do OBS">
</p>

**Avivo Connect** é o plugin para o OBS: liga o OBS ao Avivo, controla câmeras PTZ e troca de cena sozinho.

## Instalar

Baixe em **[avivo.igrejadonomedejesus.com](https://avivo.igrejadonomedejesus.com)**: Windows 10 e 11 (64 bits) e Mac
(Apple Silicon e Intel). Depois de instalado, o Avivo se atualiza sozinho pela internet.

Os instaladores ainda não têm assinatura digital. Na primeira vez:

- **Windows:** *Mais informações* → *Executar assim mesmo*.
- **Mac:** clique com o botão direito no app → *Abrir*.

## Para programar

Precisa de **Node 22**. No Windows, também do Visual Studio Build Tools com *Desktop development with C++*
(para o módulo do NDI).

```bash
git clone https://github.com/Pits-xd/avivo.git
cd avivo
npm ci
npm test               # testes (Vitest)
npm run dev            # interface em http://localhost:5173 (servidor na porta 3000)
npm run electron:dev   # app de computador
npm run build && npm start   # no navegador: http://localhost:3000/operador
npm run web            # versão web sem servidor, em dist/web
```

| Pasta | O que tem |
|---|---|
| `src/client/` | A interface em React: operador, saídas (telão, palco, OBS), celular, voz, fundos, idiomas |
| `src/shared/` | Lógica comum: Bíblia, temas, letras, protocolo do controle remoto |
| `src/server/` | Servidor Node/Express + WebSocket |
| `electron/` | App de computador, saídas NDI e atualização automática |
| `resources/` | Bíblias livres (JSON, com a licença dentro de cada arquivo) e modelos de voz |
| `web/updates/` | Site e servidor de atualizações (Cloudflare Workers) |
| `tests/` | Testes |

TypeScript · React 19 · Vite · Node · Electron · Vitest

## Bíblias e letras

Todas as Bíblias incluídas são de domínio público ou de licença livre. A licença de cada uma está no próprio arquivo, em
`resources/bibles/`. Bíblias com direitos (NVI, NAA, ARA e outras) só entram com permissão por escrito da editora.

O banco de letras da igreja **não** está neste repositório, porque muitas letras têm direitos autorais. O Avivo baixa o
banco pela internet. Cada igreja é responsável pelas licenças das músicas que projeta.

## Licença

[GPL-3.0](LICENSE). Você pode usar, estudar, mudar e compartilhar o Avivo. Quem distribuir uma versão modificada precisa
publicar o código dela com a mesma licença.

---

## Español

**Avivo** es un programa de proyección gratis para iglesias, hecho por la Igreja do Nome de Jesus (São Paulo, Brasil).
Escribes `jo 3 16`, das Enter y el versículo ya está en el proyector. Tiene letras con acordes, 14 Biblias libres, voz
sin internet que sigue la lectura, fondos animados, salida para OBS y NDI, control desde el celular y la interfaz en
portugués y español.

Descárgalo en **[avivo.igrejadonomedejesus.com](https://avivo.igrejadonomedejesus.com)**. Licencia GPL-3.0.
