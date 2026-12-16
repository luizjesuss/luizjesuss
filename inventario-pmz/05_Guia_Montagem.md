# Controle de paletes: bipagem (celular) + gestão (desktop)

## A ideia

Hoje cada palete bipado vira um e-mail com planilha, e ninguém consegue somar nada.
Agora todo palete fechado no celular é **gravado em 2 listas do SharePoint** e o **app de gestão**
lê essas listas: filtra por data, processo, loja, conferente, situação, palete, produto ou EAN, mostra
a produtividade e deixa a gestão marcar o que foi **arrumado**.

```
Celular (bipagem)                    SharePoint                       Desktop (gestão)
palete 123  ─┐                 ┌─ InvPaletes (1 linha/palete) ─┐
EAN, EAN... ─┼─ Fechar palete ─┤                               ├─ painel, filtros, produtividade
             │                 └─ InvPaleteItens (1/EAN)  ─────┘   palete > itens > arrumado / não achei
             └─ e-mail (opcional, como hoje)
```

Situação do palete (`StatusPalete`): **LISTADO** (bipado, falta arrumar) → **EM_ARRUMACAO** → **ARRUMADO**.
Situação do item (`StatusItem`): **LISTADO**, **ARRUMADO**, **NAO_LOCALIZADO**.
O palete fica ARRUMADO quando todos os itens estão arrumados ou "não achei".

## Arquivos

| Arquivo | O que é |
|---|---|
| `00_criar_listas.js` | Cria `InvPaletes` e `InvPaleteItens` com todas as colunas e índices (cole no Console do navegador). |
| `01_mob_scrSeparacaoCD.yaml` | Tela **Pagina Separacao CD** refeita (app de bipagem). |
| `02_App_Formulas.txt` | Fórmulas nomeadas: 1 linha para o app de bipagem e o bloco do app de gestão (pt-BR e en-US). |
| `03_dsk_scrGPainel.yaml` | App de gestão, tela 1: filtros, indicadores, lista de paletes, produtividade por conferente e por dia. |
| `04_dsk_scrGPalete.yaml` | App de gestão, tela 2: itens do palete, marcar arrumado / não achei / desfazer, locação destino, observação. |
| `06_gerar_telas_gestao.ps1` | Gera os arquivos 03 e 04 (visual v5). Para mudar o layout, edite aqui e rode de novo. |
| `07_descobrir_listas.js` | Só leitura: lista as listas do site (itens, colunas, exemplo) para planejar a migração dos paletes antigos. |
| `08_ver_listas_antigas.js` | Só leitura: colunas e 5 últimas linhas de `TB_INVENTARIO_LOJAS` e `INVENTARIO_GERAL` (base da migração). |
| `15_colunas_apuracao.js` | Acrescenta as colunas da apuração nas 2 listas (Console do navegador). |
| `16_fluxograma_caixotes.png` / `.html` | Fluxograma do processo dos caixotes. |
| `17_etiquetas_caixote.html` | Gera e imprime as etiquetas `CX-28-0001` com código de barras. |
| `18_colunas_caixote_aberto.js` | Acrescenta `ConferenteAtual`, `ConferenteDispositivo` e `ConferenteAtualEm` em `InvPaletes` (Console do navegador). |

## Caixotes de sobra (v5, 07/12/2026; envio para loja e número automático em 15/12/2026)

Substitui a planilha CAIXOTES. Cada linha da planilha vira um item; as colunas SOLUÇÃO, STATUS, ERRO e ID ORDEM
viram campos da apuração.

**Identificação:** `CX-<CD>-<número>` AUTOMÁTICO. No celular, **Novo caixote** lê o maior `NumeroCaixote` do CD em `InvPaletes`,
grava o caixote na hora como `EM_CONFERENCIA` (número reservado) e mostra o código. `ChaveCaixote` (`SOBRA_CD|CD|número`) é única:
se 2 celulares pegarem o mesmo número, o segundo falha e tenta o seguinte (até 3 vezes). Descartar o caixote deixa `DESCARTADO` (o número não volta).
A etiqueta é impressa depois, em `17_etiquetas_caixote.html` (também em Documentos > Caixotes de sobra no site), com o número que o app deu.
Bipar uma etiqueta CX-... reabre um caixote ainda aberto (`EM_CONFERENCIA`); ver "Caixote aberto, retomar e caixote cheio" abaixo. A gestão não mostra `EM_CONFERENCIA` nem `DESCARTADO`. Os itens são gravados no SharePoint a cada bipagem, então qualquer celular da loja continua o caixote.

| Etapa do caixote | `StatusPalete` | Quando |
|---|---|---|
| A apurar | `LISTADO` | Fechado no celular, nenhum item apurado |
| Em apuração | `EM_APURACAO` | Parte dos itens apurada |
| Fazer notas | `APURADO` | Todos apurados, falta nota/documento em algum |
| A enviar | `EM_ARRUMACAO` | Notas feitas, falta enviar para a loja |
| Enviado | `ARRUMADO` | Todos enviados, não achados ou duplicados |

**Nada fica no CD:** toda peça vai para uma loja. Na apuração a **loja de destino é obrigatória** (menos Duplicado).
Depois: **Fazer nota** (nota de saída do CD para a loja, nota da OP.40 ou documento do acerto, uma por loja) e **Enviar**
(romaneio opcional, gravado em `LocacaoDestino`; quem enviou e quando em `ArrumadoPor`/`DataArrumacao`).
O botão **Por loja** mostra cada loja de destino com itens, peças, situação e notas, e seleciona os itens dela.

**Soluções (confirmadas pelo usuário em 15/12/2026):**

| Na planilha | No app (`Solucao`) | Significado |
|---|---|---|
| EMITIR | `EMITIR` "Emitir nota" | Nota de saída do CD para a loja |
| OP.40 (ex.: 005/1620) | `OP40` "OP.40" | Entrada no CD pela operação 40 e envio para a loja; a nota vai em `Documento` |
| 28131781 38/28 | `LOJA` "Ajustar com loja" | Documento de ajuste (`Documento`) com a loja (`LojaDestino`) |
| DUPLICADO | `DUPLICADO` "Duplicado" | Item bipado 2 vezes; encerra como `CANCELADO` |

Motivos (`TipoErro`): `ERRO_CD`, `SOBRA_PROCEDENTE`, `ERRO_TERCEIRIZADA`.

A etapa do caixote é calculada pelos itens; ninguém digita. Item: `LISTADO` > `APURADO` > `LANCADO` > `ARRUMADO`
(= A apurar > Fazer nota > A enviar > Enviado; ou `NAO_LOCALIZADO` / `CANCELADO` = duplicado).

**Para montar (nesta ordem):**
1. Colunas: já criadas no site em 15/12/2026 (`15_colunas_apuracao.js`, inclusive `NumeroCaixote` e `ChaveCaixote`).
2. Na gestão: Dados > atualizar `InvPaletes` e `InvPaleteItens`.
3. Na gestão: App > Formulas, troque o bloco inteiro pelo novo de `02_App_Formulas.txt`.
4. Na gestão: apague `scrGPainel` e `scrGPalete`, cole `03` e depois `04`; `scrGPainel` é a primeira tela.
5. Na bipagem: troque `Pagina_Sobras_Palete` (14) e, se quiser o nome novo no menu, `Pagina_Home` (11).
6. Na bipagem: Dados > atualizar `InvPaletes` (colunas novas) antes de colar a 14.
7. Teste: Novo caixote em 2 celulares ao mesmo tempo (números diferentes), imprima a etiqueta de um e teste a leitura.

**Tela responsiva:** 1100 ou mais, menu completo; 700 a 1099, menu só com ícones; menos de 900, o quadro vira lista;
menos de 700, sem menu lateral. Larguras e alturas mínimas = 0.

## Caixote aberto, retomar e caixote cheio (16/12/2026)

Antes o caixote só existia no celular até fechar. Agora ele fica **aberto no SharePoint** e qualquer conferente da loja continua de onde parou.

**O que muda para o conferente:**
1. **Novo caixote** e bipa. Cada bip é salvo no SharePoint em segundo plano, a cada ~3 s. O indicador mostra "✓ salvo" ou "⟳ N pendentes". Sem internet, os bips ficam no celular e sobem sozinhos quando a conexão volta.
2. **Salvar e sair:** o caixote continua aberto (`EM_CONFERENCIA`), livre para qualquer celular.
3. **Retomar:** qualquer conferente da loja abre o caixote tocando nele em "Caixotes abertos" ou bipando a etiqueta CX.
4. **Caixote cheio:** manda o caixote para a gestão (`LISTADO` / A apurar) e oferece abrir o próximo caixote.

**Dois celulares:** se outra pessoa está com o caixote aberto (bip nos últimos 10 min), o app pergunta "Assumir?". O celular que perdeu o caixote mostra uma faixa vermelha e para de gravar.

**Por que sem Power Automate:** gravar direto na lista (Patch) leva 1 a 5 s e é mais rápido que chamar um fluxo. Só a consulta de produto continua no fluxo `ConsultaFORN_PROD`.

**Situação dos itens:** enquanto o caixote está aberto, os itens ficam com `StatusItem` = `EM_CONFERENCIA`. No "Caixote cheio" viram `LISTADO`. **Descartar** agora também apaga os itens já gravados.

**Colunas novas em `InvPaletes`** (script `18_colunas_caixote_aberto.js`): `ConferenteAtual`, `ConferenteDispositivo`, `ConferenteAtualEm`.

**Home:** o cartão "Caixotes de sobra" mostra "N abertos".

**Para montar (nesta ordem):**
1. Faça uma cópia do app de bipagem.
2. Rode `18_colunas_caixote_aberto.js` no Console do site (igual ao Passo 1).
3. Bipagem: Dados > atualizar `InvPaletes` e `InvPaleteItens`.
4. Apague e cole `Pagina_Sobras_Palete` (14) e `Pagina_Home` (11).
5. Gestão: Dados > atualizar `InvPaletes` (nada mais muda). Verificar: as telas e filtros da gestão (por produto/EAN e produtividade) devem ignorar itens cujo caixote está `EM_CONFERENCIA`.
6. Testes: dois celulares no mesmo caixote; modo avião enquanto bipa; Salvar e sair e reabrir em outro celular; Caixote cheio e depois próximo caixote.

**Pontos para conferir no Studio:**
- Versão do controle Timer (`Timer@2.1.0`). Se o Studio recusar, insira um Timer, copie e veja a versão.
- O YAML das telas 11 e 14 foi editado direto. Se rodar `09_gerar_telas_celular.ps1` de novo, ele sobrescreve essas mudanças (o ps1 também precisa ser atualizado).

## Passo 1: criar as listas (5 min)

1. Abra https://pmz365.sharepoint.com/sites/inventario logado.
2. F12 > aba **Console** > cole o conteúdo de `00_criar_listas.js` > Enter.
3. Espere aparecer "Pronto" em verde. Pode rodar de novo sem problema (só cria o que falta, não apaga nada).

Colunas principais (nome interno = nome exibido; Title fica opcional e fora da visualização):

**InvPaletes**: `CodigoSessao` (único) · `Processo` · `TipoPalete` · `Palete` · `Loja` · `UF` · `Usuario` ·
`UsuarioEmail` · `DataHoraInicio` · `DataHoraFim` · `DuracaoMin` · `QtdSKUs` · `QtdPecas` · `StatusPalete` ·
`QtdArrumados` · `QtdNaoLocalizados` · `ResponsavelArrumacao` · `DataArrumacao` · `ObservacaoGestao`

**InvPaleteItens**: `CodigoItem` (único, `CodigoSessao|EAN`) · `PaleteID` (inteiro = ID do palete) · `CodigoSessao` ·
`Processo` · `Palete` · `Loja` · `Usuario` · `Fornecedor` · `Produto` · `Descricao` · `CodigoBarras` · `Quantidade` ·
`PrimeiraBipagem` · `UltimaBipagem` · `StatusItem` · `LocacaoDestino` · `ArrumadoPor` · `DataArrumacao`

## Passo 2: app de bipagem (celular)

1. **Dados** > adicionar SharePoint > site inventario > `InvPaletes` e `InvPaleteItens`.
2. **App > Formulas**: acrescente `sepEnviarEmail = true;;` (pt-BR). Com `true` o e-mail continua indo
   como hoje; quando todos estiverem usando a gestão, troque para `false`.
3. Apague a tela antiga **Pagina Separacao CD** (faça uma cópia do app antes).
4. Na árvore, clique com o direito em **Telas** > **Colar** com o conteúdo de `01_mob_scrSeparacaoCD.yaml`.
   O nome da tela é o mesmo, então o botão da Home continua funcionando.
5. Configurações > Recursos futuros: deixe ligado **SaveData/LoadData no navegador**, se aparecer (é o que
   guarda o palete aberto se o app fechar).

### O que mudou na separação

| Antes | Agora |
|---|---|
| Dava para bipar produto sem palete (item ficava sem palete). | Primeiro bipa o palete; o campo fica laranja até isso. |
| Lixeira do item limpava o palete, não o item. | Lixeira apaga só aquele item. |
| "−" no último item apagava o código em todos os paletes. | Apaga só o item deste palete. |
| Fechar mandava só o último palete no e-mail. | Um palete por vez, com confirmação (SKUs, peças e tempo). |
| Fechou o app = perdeu tudo. Voltar limpava a lista. | Fica salvo no celular; voltar não apaga nada. |
| Descrição com vírgula quebrava a leitura do produto. | Leitura do retorno do fluxo corrigida; código não encontrado avisa. |
| Mesmo EAN consultava o fluxo toda vez. | Cache na sessão: o 2º palete com o mesmo produto não chama o fluxo. |
| Lista em ordem de produto. | Último bipado no topo, destacado em azul; toque na quantidade para digitar. |
| Nada gravado, só e-mail. | Grava palete + itens com início, fim, duração, conferente e loja. |
| — | Cabeçalho mostra quantos paletes o conferente fechou hoje. |

Se algum item falhar, o palete fica na lista, os itens continuam no celular e tocar em Fechar de novo completa
o que faltou, sem duplicar. A mensagem mostra o erro real do SharePoint. **Conecte `InvPaleteItens` antes de colar as telas.**

## Passo 3: app de gestão (desktop)

1. Criar app em branco, formato **Tablet**. Configurações > Exibição: **desligar "Dimensionar para ajustar"**
   (as telas usam contêineres que se ajustam à largura).
2. Dados: `InvPaletes` e `InvPaleteItens`.
3. Configurações > Geral: limite de linhas de dados = **2000**.
4. **App > Formulas**: cole o bloco "APP DE GESTÃO" de `02_App_Formulas.txt` no idioma do Studio.
5. Cole `03_dsk_scrGPainel.yaml` e depois `04_dsk_scrGPalete.yaml`. Apague a Screen1 vazia e deixe
   `scrGPainel` como primeira tela.
6. Compartilhe com a gestão (precisa de permissão de edição nas 2 listas).

### O que a gestão tem

- **Quadro de etapas:** uma coluna por etapa, do mais antigo para o mais novo, com os dias parados em vermelho a partir de 3.
- **Lista:** filtro por etapa e "Copiar para Excel". Caixote aberto aparece sempre; o período vale para concluídos e resultados.
- **Resultados:** de onde vem a sobra (Erro CD, Sobra procedente, Erro terceirizada) e produtividade por conferente.
- **Tela do caixote:** selecionar vários itens e Apurar, Dar entrada, Guardar, Não achado ou Voltar etapa de uma vez;
  dividir a quantidade de um item; observação por item e do caixote; histórico de quem fez o quê.
## App de bipagem v2 (todas as telas novas, 04/12/2026)

Gerado por `09_gerar_telas_celular.ps1` (edite o script e rode de novo; não edite o YAML).
Visual escuro "tinta-azul" com cabeçalho em degradê na cor de cada modo, leitor grande, passos em pílula,
contador − / + em cápsula e pop-ups centrais. Ícones são SVG embutidos (não precisam de mídia nova; só o
`'Logo OPERACOES - BRANCO'` que já existe no app). Nenhuma fórmula nova em App > Formulas.

| Arquivo | Tela | Cor | Grava em |
|---|---|---|---|
| `10_mob_Pagina_incial.yaml` | Login em 2 passos (nome, loja); lembra o último nome/loja do celular | azul | — |
| `11_mob_Pagina_Home.yaml` | "Seu dia" (paletes e peças de hoje) + 4 opções, "em andamento" se há bipagem aberta | — | — |
| `12_mob_Pagina_inventario.yaml` | Inventário Loja: locação L…, produto, estoque do sistema com barra | azul | `TB_INVENTARIO_LOJAS` + `INVENTARIO_GERAL` (igual antes) |
| `13_mob_Pagina_inventario_CD.yaml` | Inventário CD | violeta | idem |
| `01_mob_scrSeparacaoCD.yaml` | Separação CD por palete | coral | `InvPaletes` / `InvPaleteItens` (`SEPARACAO_CD`) + e-mail |
| `14_mob_Pagina_Sobras_Palete.yaml` | **Sobras por palete (nova)** | âmbar | `InvPaletes` / `InvPaleteItens` (`SOBRA_CD`, tipo `SOBRA`), sem e-mail; caixote aberto, retomável e "Caixote cheio" (16/12) |

Montagem: faça uma cópia do app; apague as 5 telas antigas; cole na ordem 10, 11, 12, 13, 01, 14
(clique direito em Telas > Colar). Os nomes de tela são os mesmos, então nada mais muda. Adicione as listas
`InvPaletes` e `InvPaleteItens` se ainda não estiverem no app. No app de gestão, cole de novo o bloco de
fórmulas (tem o processo novo "Sobras por palete") e as telas 03 e 04.

O que mudou nos inventários: os itens ficam salvos no celular até finalizar (voltar não apaga mais);
"−" no último item tira só aquela linha (antes apagava o produto em todas as locações); Finalizar pede
confirmação e grava item por item: se a internet cair, só o que não foi gravado fica na lista para reenviar;
a descrição com vírgula não quebra mais a leitura do fluxo; o mesmo EAN não consulta o fluxo duas vezes.

Sobras por palete: igual à separação (bipa o palete, depois os produtos, fecha), mas aceita também só o número
do palete (até 6 dígitos) no primeiro bip, e cai na gestão como processo "Sobras por palete", situação A ARRUMAR.

## Histórico antigo

Não é migrado. As listas antigas (`TB_INVENTARIO_LOJAS`, `INVENTARIO_GERAL`) são contagem de loja e
balanço, sem número de palete, e a separação CD antiga só mandava e-mail. O painel começa zerado e
mostra os paletes fechados a partir da tela nova.

## Passo 4 (depois): ligar as telas de inventário

As telas `Pagina_inventario_CD` e `Pagina_inventario` não vieram no código colado. Para elas caírem no mesmo
painel, o "Finalizar" delas precisa gravar nas mesmas listas, igual ao `sepPopFecharOk` da separação,
trocando só:

| Campo | Inventário CD | Inventário Loja |
|---|---|---|
| `Processo` | `"INVENTARIO_CD"` | `"INVENTARIO_LOJA"` |
| `TipoPalete` | `"SOBRA"` ou `"AVULSO"` | `"SOBRA"` ou `"AVULSO"` |

e o nome da coleção (`colSeparacao` → a coleção da tela). O painel já tem esses processos no filtro.
Mande o YAML dessas telas que eu adapto.

## Pontos para testar no Studio (não testado ainda)

- Versões dos controles: usei as mesmas do seu app (`Label@2.5.1`, `Classic/Button@2.2.0`,
  `Classic/TextInput@2.3.2`, `Classic/DropDown@2.3.1`, `Gallery@2.15.0`, `GroupContainer@1.5.0`).
  O único novo é `Classic/DatePicker@2.6.0`. Se o Studio recusar, insira um seletor de data qualquer,
  copie e veja a versão, e troque no YAML.
- `Copy()` funciona no navegador (app de gestão). No app do celular não é usado.
- O retorno do fluxo `ConsultaFORN_PROD` continua lido do campo `dados` (CSV com cabeçalho na 1ª linha:
  fornecedor, produto, descrição).
- O e-mail `EmailSeparacaoCD` recebe a mesma coleção de antes (campos FORN, PROD, DESC, QUANTIDADE, LOC,
  CODIGO_BARRAS, DATA, HORA, nome) + um campo novo `ULTIMA`. Se o "Analisar JSON" do fluxo reclamar,
  gere o esquema de novo com um exemplo.
- O nome do conferente é gravado com `Proper(Trim(...))` para "joão silva" e "João Silva" contarem juntos.
