# Outlook Email Archiver: guia de uso

*English version: [HELP.md](HELP.md)*

Este guia mostra como **arquivar** e-mails (salvar em arquivos `.eml` no seu computador ou na rede, e, se quiser, tirar da
caixa) e como **restaurar** e-mails arquivados.

---

## 1. Antes de começar

* Use o **Chrome** ou o **Edge**, com a extensão instalada. O jeito mais fácil é dar dois cliques em `instalar.cmd`
  e seguir o `INSTALAR.txt` que ele abre (detalhes no [README](../README.md#instalação)).
* Abra o **Outlook Web**: <https://outlook.cloud.microsoft> (também funciona em `outlook.office.com` e `outlook.office365.com`).
* Para arquivar um **grupo**, você precisa ser **membro** dele. Se acabou de ser adicionado, espere uns 15 minutos.
* Tenha uma **pasta de destino** com espaço suficiente. Como referência, 736 e-mails de um grupo ocuparam 369 MB.

## 2. Abrindo o painel

Clique no ícone da extensão, na barra do navegador, ou no botão redondo **GA**, no canto inferior direito do Outlook.

No topo do painel:
* **PT | EN:** o idioma do painel e do log. Na primeira vez, ele segue o idioma do navegador. Ao trocar, o Outlook
  recarrega com o painel no idioma novo. Não dá para trocar durante um arquivamento.
* **Sessão do Outlook:** mostra a sua conta com uma bolinha verde. Se aparecer "aguardando", **clique em qualquer
  pasta do Outlook** (por exemplo, a Caixa de Entrada), e a sessão é capturada na hora.
* **Grupo | Minha caixa:** escolhe de onde arquivar ou para onde importar.
* **Velocidade:** quantos lotes rodam ao mesmo tempo. Use **4** no dia a dia ou **8** para volumes grandes.
  Se aparecerem erros com "429" no log, diminua.

## 3. Escolhendo a origem

### Grupo
* Escolha o grupo na lista. Na primeira vez que o painel abre, ele busca sozinho os grupos dos quais você participa.
  Enquanto essa busca não funcionar, a lista mostra os grupos usados recentemente.
  Cada conta do Microsoft 365 tem a sua lista: ao entrar com outra conta, o painel mostra os grupos dela.
* **Meus grupos** atualiza a lista, por exemplo depois de você entrar num grupo novo.
* De um grupo, é arquivada a **Caixa de Entrada**, que é onde ficam as conversas do grupo.
* Para um grupo que não aparece na lista, escolha **"Outro endereço…"** e digite o endereço completo.

### Minha caixa
* Escolha uma **pasta** (o número entre parênteses é a quantidade de itens) ou **"Todas as pastas de e-mail"**.
* **"Todas as pastas"** ignora as pastas de sistema: Itens Excluídos, Lixo Eletrônico, Rascunhos, Caixa de Saída e
  Histórico de Conversas. Na lista, elas aparecem marcadas com **"· sistema"**, e dá para escolher uma delas sozinha.
* **↻** recarrega a lista de pastas, por exemplo depois de você criar uma pasta nova.

## 4. Arquivar

1. Aba **Arquivar**.
2. Preencha **De** e **Até**. O "Até" é inclusive: 23/11 a 27/11 pega os cinco dias inteiros.
3. Clique em **Simular**. Ele mostra quantos e-mails há em cada mês e quantos já estão arquivados na pasta escolhida.
   **Não grava nem remove nada.**
4. **Escolher pasta…:** selecione a pasta de destino (ex.: `D:\Arquivo-Email`).
   * O painel lembra a última pasta usada.
   * O navegador pode pedir para **permitir a edição** da pasta. Clique em **Permitir**.
5. Clique em **Arquivar**.
   * A barra e o texto abaixo mostram o andamento, por exemplo "Arquivando vendas: 340/736 … · 4,0/s".
   * No final, o log mostra **"N gravados e conferidos, M já estavam na pasta, 0 falhas"**.

### Opções do arquivamento
* **Atualizar categorias/sinalizador dos já arquivados:** para e-mails que já estão na pasta, lê de novo, sem baixar o
  `.eml`, as **categorias**, o **sinalizador** (com as datas), a **importância** e o **lido/não lido**, e registra no
  manifesto. Use para completar arquivamentos feitos antes da v0.3, ou quando alguém mudou categorias e sinalizadores
  depois do arquivamento. Só funciona enquanto o e-mail ainda está na caixa, ou seja, **antes** de remover.
* **Gerar .zip do período:** ao final, cria `<caixa>_<de>-<até>.zip` (ex.: `vendas_20261123-20261127.zip`) na
  pasta de destino, com os `.eml` do período e um manifesto só deles.
  * Cada arquivo é conferido (SHA-256) antes de entrar no zip, e o zip é relido no final.
  * Os arquivos soltos continuam na pasta. O zip é uma cópia prática para guardar ou enviar.
  * Arquivos acima de 4 GB ou com mais de 65.535 e-mails usam ZIP64, e o Windows 10/11 abre normalmente.
  * O zip é gerado **antes** da remoção. Rodando de novo o mesmo período, ele é substituído pela versão atualizada.

**Pode interromper?** Pode. Clique em **Parar**, ou feche a aba se precisar. O que já foi gravado fica registrado.
Rodando de novo **com a mesma pasta e o mesmo período**, ele continua de onde parou e pula o que já foi arquivado.

### Arquivar e remover da caixa
1. Marque **"Remover da caixa depois de gravar e conferir"**.
2. Escolha para onde vão os e-mails removidos (a lista só fica ativa com a opção marcada):
   * **para Itens Excluídos (recuperável):** recomendado. Você ainda consegue recuperar pelo próprio Outlook.
   * **para Itens Recuperáveis:** saem dos Itens Excluídos também. Só um administrador recupera, por tempo limitado
     (normalmente 14 dias).
3. Clique em **Arquivar**. Ao terminar a gravação, aparece um quadro vermelho pedindo confirmação:
   **"Remover N e-mails de …?"**. Clique em **Confirmar remoção** ou em **Cancelar**.

Só são removidos os e-mails que **foram gravados e conferidos** nesta execução ou que já estavam arquivados na pasta.
Se algo falhar ao gravar, aquele e-mail **não** é removido.

> **Dica:** faça primeiro **sem** remover, confira os arquivos e depois rode de novo **com** remover. Ele não baixa
> nada de novo, só remove.

## 5. Importar (restaurar)

1. No topo, escolha **Grupo** (e qual grupo) ou **Minha caixa**.
2. Aba **Importar**.
3. Escolha o que importar:
   * **Escolher pasta…:** uma pasta de arquivamento, por exemplo `D:\Arquivo-Email\vendas`. Ele lê todos os
     `.eml` das subpastas e também o `manifest.jsonl`.
   * **Arquivos .eml/.zip…:** alguns `.eml` avulsos, ou um ou mais **`.zip` gerados pela extensão**. O zip é lido
     direto, sem precisar descompactar, com o manifesto que está dentro dele.
4. **Minha caixa:** escolha a **pasta de destino**.
   * **"Pasta original (do manifest.jsonl)":** cada e-mail volta para a pasta de onde saiu, que é criada se não existir mais.
     Um `.eml` que não está em nenhum manifesto vai para a pasta **"Importados"**, criada se for preciso.
   * Ou escolha uma pasta específica.
   * Em **grupos**, os e-mails sempre vão para a Caixa de Entrada do grupo.
5. **Marcar como lido** só vale para arquivos sem manifesto. Com manifesto, cada e-mail volta como estava: lido ou não lido,
   com as **categorias** e o **sinalizador** (sinalizado ou concluído, com as datas).
6. Clique em **Importar**.

Os e-mails voltam **como recebidos**, com remetente, data e hora originais e anexos. Se um e-mail **já existe** no
destino (mesmo Message-ID), ele é **pulado**. Por isso, pode rodar a importação de novo sem medo de duplicar.

## 6. O log

* Fica na seção **"▸ Log (N linhas)"**, no rodapé do painel. Clique para abrir ou fechar.
* Ele **abre sozinho** quando aparece um **ERRO**, uma **FALHA** ou um **Aviso**.
* **Copiar log** copia tudo para a área de transferência.
* **Salvar log** grava em `<pasta de destino>/logs/gga_log_<data_hora>.txt`, ou baixa o arquivo se nenhuma pasta foi escolhida.
* **Limpar log** apaga o log da tela. Salve antes, se quiser guardar.
* Dá para selecionar o texto com o mouse, ou clicar no log e usar **Ctrl+A** e **Ctrl+C**.
* Dá para mudar a altura da área arrastando o canto inferior direito.

## 7. Boas práticas

* **Organize por período**, por exemplo um mês por vez em grupos grandes. Fica mais fácil conferir e retomar.
* **Use sempre a mesma pasta de destino** para a mesma caixa, porque é ela que guarda o que já foi feito (`manifest.jsonl`).
* **Não renomeie nem mova** os `.eml` dentro da pasta de arquivamento. O manifesto aponta para eles.
* **Guarde o arquivamento num lugar com backup**, como um servidor de arquivos ou o OneDrive/SharePoint da empresa,
  antes de remover da caixa.
* **Salve o log** de cada arquivamento com remoção. Ele serve como registro do que foi feito.

## 8. Problemas comuns

| Mensagem ou sintoma | O que fazer |
|---|---|
| "Sessão do Outlook: aguardando" | Clique em qualquer pasta do Outlook. |
| "sem acesso à caixa …: você precisa ser MEMBRO do grupo" | Peça para ser adicionado ao grupo e espere uns 15 min. |
| "Escolha a pasta de destino" | Clique em **Escolher pasta…** antes de Arquivar. |
| "Sem permissão de escrita na pasta" | Clique em Arquivar de novo e, no aviso do navegador, escolha **Permitir**. |
| Erros com **429** no log | A Microsoft está limitando a velocidade: diminua a **Velocidade** e rode de novo (continua de onde parou). |
| "muitas tentativas sem sucesso" | Instabilidade temporária. Rode de novo. Se persistir, salve o log e envie para o suporte. |
| O painel não aparece ou está desatualizado | Botão direito no ícone → **Recarregar extensão e Outlook**. |
| A lista de grupos não carrega | Use "Outro endereço…" e digite o endereço do grupo. |
| O e-mail importado não aparece | Confira se o log diz "já existiam (pulados)": nesse caso, ele já estava no destino. |

## 9. Perguntas frequentes

**Os arquivos `.eml` abrem em quê?**
No Outlook clássico, que abre com duplo clique, no Thunderbird ou em qualquer leitor de e-mail. São o e-mail original e completo.

**O que acontece com conversas, categorias e sinalizadores?**
* **Conversas:** o Outlook agrupa as conversas pelos cabeçalhos do e-mail (`In-Reply-To`, `References`, `Thread-Index`),
  que vão completos no `.eml`. Ao importar de volta, as conversas devem se reagrupar sozinhas.
* **Categorias, sinalizador, importância e lido:** ficam no Exchange, não no `.eml`. Por isso a extensão guarda tudo no
  `manifest.jsonl` e restaura na importação.
* **Cor das categorias:** fica na lista de categorias de cada caixa. Se a caixa de destino não tiver uma categoria com
  aquele nome, o e-mail volta com a categoria, mas sem cor, até alguém criá-la com o mesmo nome.
* **Abrindo o `.eml` direto** (Outlook clássico, Thunderbird), categorias e sinalizador não aparecem. Eles só voltam pela
  importação da extensão.

**Arquivei antes da v0.3. Consigo ter as categorias desses e-mails?**
Sim, enquanto eles ainda estiverem na caixa. Rode o arquivamento do mesmo período, na mesma pasta, com
**"Atualizar categorias/sinalizador dos já arquivados"** marcado. Ele não baixa nada de novo, só completa o manifesto.
A **Simulação** avisa quantos e-mails já arquivados estão sem esses dados.

**Calendário, contatos e tarefas são arquivados?**
Não. Só pastas de e-mail.

**Alguém mais vê os meus arquivos?**
Não. Tudo acontece no seu navegador: o token do Outlook não é gravado nem enviado, e os arquivos vão direto para a pasta
que você escolheu.
