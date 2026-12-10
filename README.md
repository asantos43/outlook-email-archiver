# Outlook Email Archiver

*English version: [README.en.md](README.en.md)*

Extensão do Chrome/Edge que roda dentro do **Outlook Web** para **arquivar e restaurar e-mails** do Microsoft 365.

* **Arquivar:** baixa os e-mails de um **grupo do M365** ou da **sua própria caixa** (pastas e subpastas), por período,
  como arquivos `.eml`. Os arquivos têm o MIME original completo: cabeçalhos, anexos e Message-ID.
* **Conferir:** cada arquivo é relido do disco e conferido por SHA-256 antes de entrar no `manifest.jsonl`.
* **Remover (opcional):** só remove da caixa o que foi gravado e conferido, e pede confirmação antes.
* **Importar de volta:** os `.eml` voltam como **e-mails recebidos** (não como rascunho), com a data original, o estado
  de lido, as categorias e o sinalizador. Na sua caixa, podem voltar para a pasta original. O que já existe no destino é
  pulado pelo Message-ID.
* **Zip (opcional):** gera um `.zip` do período arquivado. A importação lê o `.zip` direto.

> **Como usar:** veja o guia completo em **[docs/AJUDA.md](docs/AJUDA.md)** (em inglês: [docs/HELP.md](docs/HELP.md)).
>
> **Idiomas:** o painel e o log estão em **português e inglês**. O idioma segue o do navegador e pode ser trocado no seletor PT/EN do painel.

---

## Instalação

### Pelo script (recomendado)

1. Baixe o `.zip` da versão em [Releases](https://github.com/asantos43/outlook-email-archiver/releases) e extraia,
   ou use o repositório. Dê dois cliques em **`instalar.cmd`**, na raiz da pasta. Se preferir o PowerShell:
   `powershell -NoProfile -ExecutionPolicy Bypass -File tools\instalar.ps1`
2. O script copia a extensão para **`%LOCALAPPDATA%\OutlookEmailArchiver`**, confere cada arquivo por SHA-256, copia o
   caminho da pasta para a área de transferência e abre o **`INSTALAR.txt`**, com o passo a passo para o Chrome e o Edge.
3. Siga o `INSTALAR.txt`: em `chrome://extensions` (no Edge: `edge://extensions`), ligue o **Modo do desenvolvedor**,
   clique em **Carregar sem compactação** e escolha essa pasta.

Opções do script: `-Destination <pasta>` (outra pasta de destino), `-Language pt|en` (idioma das instruções; o padrão é
o do Windows), `-NoOpen` (não abre as instruções) e `-Force` (aceita uma pasta que já tem outros arquivos). Ele só copia
o que a extensão precisa (`manifest.json`, `src`, `icons`, `_locales` e `docs`) e funciona no Windows PowerShell 5.1 e
no PowerShell 7.

**Atualizar:** rode o script de novo (ele substitui os arquivos na mesma pasta) e, no navegador, clique com o botão
direito no ícone e escolha **"Recarregar extensão e Outlook"**. Não mova nem apague a pasta instalada: o navegador
carrega a extensão direto dela.

### Direto do repositório (para desenvolvimento)

1. Abra `chrome://extensions` (no Edge: `edge://extensions`) e ligue o **Modo do desenvolvedor**.
2. Clique em **Carregar sem compactação** e escolha a pasta do repositório.
3. Abra ou recarregue (F5) o Outlook Web em `https://outlook.cloud.microsoft` (também funciona em `outlook.office.com`
   e `outlook.office365.com`).
4. Clique no ícone da extensão (uma caixa de arquivo com um envelope) ou no botão **GA** no canto inferior direito.

**Atualizar depois de mudar o código:** clique com o botão direito no ícone e escolha **"Recarregar extensão e Outlook"**.
A versão carregada aparece no título do painel; ela deve ser igual a `version` no `manifest.json`.

## Requisitos

* Chrome ou Edge 111 ou mais recente (a gravação em pasta local usa a File System Access API).
* Login no Outlook Web com a conta do Microsoft 365.
* Para grupos: ser **membro** do grupo.

## Estrutura do arquivamento

```
<pasta escolhida>/
├── <grupo>/                         ex.: vendas/
│   ├── 2026-11/2026-11-27_142233_<assunto>_<hash>.eml
│   └── manifest.jsonl
├── <você>/                          ex.: fulano.silva/
│   ├── Inbox/2026-11/…eml
│   ├── Inbox/Phishing/2026-11/…eml
│   └── manifest.jsonl
├── <caixa>_<AAAAMMDD>-<AAAAMMDD>.zip  ("Gerar .zip do período")
└── logs/gga_log_<data_hora>.txt     (botão "Salvar log")
```

Com **"Gerar .zip do período"**, a pasta escolhida recebe também `<caixa>_<AAAAMMDD>-<AAAAMMDD>.zip`. Dentro dele, os
`.eml` ficam nos mesmos caminhos, junto com um `manifest.jsonl` só daquele período. O zip usa deflate e passa para ZIP64
quando necessário.

`manifest.jsonl` tem uma linha por evento:
* `{"type":"archived", key, mailbox, folder, message_id, received, sent, subject, from, has_attachments, file, bytes, sha256, archived_at, is_read, categories, flag, importance}`
  * `flag` = `null` ou `{status: "Flagged"|"Complete", start, due, completed}`
* `{"type":"meta", key, categories, flag, importance, is_read, at}`: atualização de metadados de um e-mail já arquivado (a última vence)
* `{"type":"removed", key, mailbox, delete_type, at}`

## Como funciona

| Arquivo | Papel |
|---|---|
| `src/auth-hook.js` | Roda antes do Outlook Web carregar (mundo MAIN). Guarda o cabeçalho `Authorization` das chamadas do próprio OWA, separado por conta (`upn` do token). **Nada sai do navegador.** |
| `src/i18n.js` | Textos do painel e do log em português e inglês (`G.t(chave, variáveis)`). Os erros têm código (`CANCELLED`, `NOACCESS`, `RETRIES`, `SESSION`), para a lógica não depender do idioma. |
| `_locales/` | Nome, descrição e menu da extensão no Chrome (`en` e `pt_BR`). |
| `src/version.js` | Mundo isolado: publica a versão da extensão para o painel. |
| `src/owa-api.js` | Chamadas a `/owa/service.svc`: FindItem (filtro de data no servidor), GetItem com MimeContent, CreateItem com MimeContent e `PR_MESSAGE_FLAGS`, DeleteItem, FindFolder/CreateFolder, lista de grupos. |
| `src/mime.js` | Utilitários de MIME: cabeçalhos do `.eml` (Message-ID, datas, assunto), base64, SHA-256 e nomes de arquivo seguros. |
| `src/fs.js` | Gravação com conferência, leitura do manifesto e a pasta lembrada (handle no IndexedDB). |
| `src/archiver.js` | Lista por período → lotes de 5 com N em paralelo → grava, confere e registra (com categorias, sinalizador, importância e lido) → atualiza os metadados dos já arquivados (opcional) → zip (opcional) → remoção (opcional). |
| `src/importer.js` | Lê os cabeçalhos e o manifesto (também de dentro de `.zip`) → deduplica por pasta de destino → cria em paralelo, com categorias e sinalizador. |
| `src/zip.js` | Grava o ZIP em fluxo (deflate via `CompressionStream`, CRC-32, ZIP64) e lê ZIP (`DecompressionStream`), sem dependências. |
| `src/ui.js` | Painel em Shadow DOM, montado sem innerHTML (Trusted Types do OWA). |
| `src/background.js` | Clique no ícone (abre/fecha o painel) e o menu "Recarregar extensão e Outlook". |
| `instalar.cmd`, `tools/instalar.ps1` | Distribuição: copiam a extensão para uma pasta do usuário, conferem por SHA-256 e geram as instruções de instalação (`INSTALAR.txt` / `INSTALL.txt`). |
| `tools/make_icons.py` | Gera os ícones PNG sem dependências: `python tools/make_icons.py`. |
| `poc/teste_eml.js` | Snippet de Console usado para validar a abordagem antes da extensão. |

**Pontos de atenção da API do OWA (não documentada):**
* Grupos: cabeçalhos `x-owa-explicitlogonuser` e `x-anchormailbox` com o endereço do grupo.
* Use sempre `prefer: IdType="EntryId"`. Sem ele vêm IDs imutáveis (`AAkA…`), e Move/Delete falham com `ErrorItemNotFound`.
* No FindFolder, use `BaseShape: 'Default'`; com `IdOnly`, o `DisplayName` não vem.
* Para criar como recebido, e não como rascunho, use `PR_MESSAGE_FLAGS` (0x0E07) sem o bit 8 (unsent). As datas vão em 0x0E06 e 0x0039.
* Sinalizador: tenta primeiro o campo nativo `Flag`, depois `PR_FLAG_STATUS` (0x1090) e, por último, sem sinalizador (com aviso no log).
* Se a Microsoft mudar o Outlook Web, capture um HAR (F12 → Network) de uma ação equivalente e compare.

**Por que não um add-in oficial:**
* o Office.js só exporta o item aberto;
* o Graph não expõe o MIME dos grupos nem importa EML como e-mail recebido;
* o EWS e a REST v2 foram desativados no Exchange Online.

## Desempenho medido

| Teste | Resultado |
|---|---|
| Listar um período num grupo com 112 mil itens | menos de 1 s (filtro de data no servidor) |
| Arquivar, 1 por vez (v0.1) | ~1,4 e-mail/s |
| Arquivar, 4 em paralelo | 736 e-mails / 369 MB em 184 s (~4/s) |
| Arquivar, 8 em paralelo | 854 e-mails em 119 s (~7/s), 0 falhas |
| Retomar um período já arquivado | menos de 1 s (nada é baixado de novo) |
| Zip (36 e-mails reais) | 4,7 MB → 2,85 MB; CRCs confirmados pelo `zipfile` do Python |

## Status

- [x] Arquivar grupo e própria caixa, com conferência por SHA-256, manifesto e retomada
- [x] Remoção com SoftDelete; importação de volta com deduplicação e pasta original
- [x] Meus grupos, lista de pastas com as de sistema identificadas, paralelismo, log recolhível
- [x] ZIP: gravação e leitura testadas fora do navegador. Com 36 e-mails reais, o arquivo foi de 4,7 MB para 2,85 MB, e o Python
      confirmou os CRCs. O ZIP64 foi testado com 70.000 itens.
- [x] v0.4: painel e log bilíngues (PT/EN) e documentação em inglês (`README.en.md`, `docs/HELP.md`). Todas as 158 chaves de texto existem nos dois idiomas
- [ ] **v0.3/v0.4, a testar no Outlook:** categorias, sinalizador e importância no manifesto; "Atualizar metadados";
      restauração de categorias e sinalizador; zip do período; importar de `.zip`; troca de idioma
- [ ] Conferir a remoção com MoveToDeletedItems, na pasta Itens Excluídos

## Segurança

* O token do Outlook só é usado dentro da própria aba e nunca é gravado nem enviado.
* Nunca compartilhe os valores de `Authorization`, `Cookie` e `x-owa-canary`, nem arquivos `.har`.
* Os `.eml` arquivados contêm os e-mails completos. Guarde a pasta de arquivamento com o mesmo cuidado da caixa postal.

## Licença

[Mozilla Public License 2.0](LICENSE).
