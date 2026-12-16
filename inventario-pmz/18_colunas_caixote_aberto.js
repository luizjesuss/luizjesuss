/*
 * 18_colunas_caixote_aberto.js
 * Cole este script no Console (F12) do navegador estando logado em
 * https://pmz365.sharepoint.com/sites/inventario
 *
 * O que faz: adiciona na lista InvPaletes as colunas ConferenteAtual (texto),
 * ConferenteDispositivo (texto) e ConferenteAtualEm (data e hora), usadas pelo
 * fluxo de caixote de sobra aberto. Tambem tenta indexar StatusPalete.
 * E idempotente: se a coluna ja existe, ela e ignorada.
 * NAO apaga nem altera dados, colunas ou itens existentes.
 */
(async () => {
  const site = location.origin + (location.pathname.match(/^\/(sites|teams)\/[^\/]+/i) || [''])[0];
  const lista = "_api/web/lists/getbytitle('InvPaletes')";
  const H = { 'Accept': 'application/json;odata=verbose', 'Content-Type': 'application/json;odata=verbose' };
  const f = (url, opt = {}) => fetch(url, { credentials: 'same-origin', ...opt, headers: { ...H, ...(opt.headers || {}) } });

  console.log('Site: ' + site);
  const ci = await f(site + '/_api/contextinfo', { method: 'POST' });
  if (!ci.ok) { console.error('Falha ao obter o digest. Voce esta logado no site do inventario?'); return; }
  const digest = (await ci.json()).d.GetContextWebInformation.FormDigestValue;

  const colunas = [
    { nome: 'ConferenteAtual', xml: '<Field Type="Text" Name="ConferenteAtual" DisplayName="ConferenteAtual" StaticName="ConferenteAtual" MaxLength="255" />' },
    { nome: 'ConferenteDispositivo', xml: '<Field Type="Text" Name="ConferenteDispositivo" DisplayName="ConferenteDispositivo" StaticName="ConferenteDispositivo" MaxLength="255" />' },
    { nome: 'ConferenteAtualEm', xml: '<Field Type="DateTime" Name="ConferenteAtualEm" DisplayName="ConferenteAtualEm" StaticName="ConferenteAtualEm" Format="DateTime" />' }
  ];

  for (const c of colunas) {
    try {
      const r = await f(`${site}/${lista}/fields?$filter=InternalName eq '${c.nome}'`);
      const j = await r.json();
      if (j.d.results.length) { console.log(`- ${c.nome}: ja existe, pulando.`); continue; }
      console.log(`- ${c.nome}: criando...`);
      const cr = await f(`${site}/${lista}/fields/CreateFieldAsXml`, {
        method: 'POST',
        headers: { 'X-RequestDigest': digest },
        body: JSON.stringify({ parameters: { __metadata: { type: 'SP.XmlSchemaFieldCreationInformation' }, SchemaXml: c.xml, Options: 8 } })
      });
      if (cr.ok) console.log(`  ${c.nome}: criada e adicionada a visao padrao.`);
      else console.error(`  ${c.nome}: erro ${cr.status} - ${await cr.text()}`);
    } catch (e) { console.error(`  ${c.nome}: erro`, e); }
  }

  try {
    console.log('- Indexando StatusPalete (se possivel)...');
    const ir = await f(`${site}/${lista}/fields/getbyinternalnameortitle('StatusPalete')`, {
      method: 'POST',
      headers: { 'X-RequestDigest': digest, 'X-HTTP-Method': 'MERGE', 'IF-MATCH': '*' },
      body: JSON.stringify({ __metadata: { type: 'SP.Field' }, Indexed: true })
    });
    console.log(ir.ok ? '  StatusPalete indexada.' : `  Indice ignorado (status ${ir.status}).`);
  } catch (e) { console.log('  Indice ignorado.', e); }

  console.log('%cPronto', 'color:green;font-size:16px');
})();
