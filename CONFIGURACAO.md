# Acli Fit — operação da loja

## Como funciona o pedido

1. A cliente escolhe as peças, tamanhos, cores e quantidades na loja.
2. No checkout, informa nome, telefone e endereço de entrega em Manaus. O e-mail é opcional. A entrega custa R$ 10,00 e aceita CEPs de Manaus na faixa 69000-001 a 69099-999.
3. O site registra o pedido e mostra o resumo para a cliente conferir.
4. No último passo, a cliente abre o WhatsApp com uma mensagem pronta para a vendedora e toca em **Enviar**. O pedido aparece no painel mesmo se ela não concluir esse envio.
5. A vendedora confirma disponibilidade, pagamento e entrega com a cliente. A loja aceita dinheiro; Pix e cartão dentro do site estão em espera.

O site não envia mensagens automaticamente pelo WhatsApp. Isso exigiria uma integração oficial da conta da loja com a API do WhatsApp Business.

## Conta da cliente

Em `/conta` a cliente cria uma conta com celular e senha e vê todos os pedidos dela, com a etapa atual, sem precisar perguntar pelo WhatsApp.

- Pedidos feitos com a conta aberta entram nela automaticamente, e o checkout já vem com o endereço do último pedido.
- Ao final de um pedido sem conta, a cliente pode criar a senha ali mesmo e o pedido entra na conta.
- Pedidos antigos são adicionados com o código do pedido (as 8 primeiras letras e números, como `7F3A9C21`), desde que tenham sido feitos com o mesmo celular.
- Em “Esqueci a senha”, a cliente cria uma nova senha informando o celular e o código de um pedido dela. Não é preciso a loja intervir.
- As senhas ficam guardadas de forma cifrada (PBKDF2). Tentativas erradas em excesso bloqueiam o acesso por 15 minutos.

## Painel da loja

Abra `/admin` no endereço do site e informe o código de acesso configurado como segredo `STORE_ADMIN_KEY` na hospedagem. O código não deve ficar no código-fonte nem ser divulgado a clientes.

O painel permite acompanhar pedidos e seus endereços, alterar a etapa de atendimento, consultar e editar cadastros de clientes, cadastrar e editar produtos, enviar imagens e controlar o estoque por peça, tamanho e cor. Um pedido cancelado ou expirado devolve ao estoque somente as unidades que tinham sido reservadas. Pedidos aguardando contato há 24 horas expiram para evitar bloqueio permanente do estoque.

Cadastre uma quantidade real para cada variação antes de prometer disponibilidade. Peças sem quantidade cadastrada podem receber pedido, mas aparecem como quantidade a confirmar com a vendedora. A vitrine mantém as 30 peças originais até que sejam editadas ou desativadas no painel.

Para manter a apresentação visual da coleção, envie uma foto composta da peça em **frente, lado e costas**. As imagens enviadas pelo painel ficam armazenadas no R2 da loja. Confira tecido, recortes, cores, marcas e logos antes de publicar a imagem.

## Pagamento futuro

O checkout atual não cobra a cliente. As rotas do Mercado Pago permanecem no projeto, mas estão bloqueadas enquanto `ONLINE_PAYMENTS_ENABLED` não for ativado. Para reativar pagamento no site em outra etapa, serão necessárias as credenciais de produção da conta Mercado Pago da loja, testes de Pix/cartão e uma revisão do fluxo antes de liberar a cobrança. Nunca coloque o access token no navegador, código-fonte ou conversa.

## Origem dos dados

Os produtos e preços iniciais foram montados a partir do catálogo e das mensagens da loja. A legging canelada premium (#29) tinha quantidades informadas por grupos P/M e G/GG; verifique o estoque atual antes de cadastrá-las. As fotos em três ângulos são apresentações ilustrativas, então a vendedora deve confirmar os detalhes das peças e atualizar o cadastro quando necessário.

## Publicação na Cloudflare

A loja está publicada na conta Cloudflare da Acli Fit como o Worker `acli-fit`, em https://acli-fit.acli-fit-loja.workers.dev, com o banco D1 `acli-fit-loja-db` e o bucket R2 `acli-fit-fotos` (os identificadores ficam em `deploy/cloudflare.json`).

Para publicar uma nova versão:

```sh
npm run build
CLOUDFLARE_API_TOKEN=<token da Cloudflare> npm run deploy:cloudflare
```

Use `npm run deploy:cloudflare -- --migrate` quando houver um arquivo novo em `drizzle/`. O código do painel fica no segredo `STORE_ADMIN_KEY` do Worker; para trocar, rode `npx wrangler secret put STORE_ADMIN_KEY --config dist/server/wrangler.json` depois do build. Nunca coloque o token da Cloudflare no código.
