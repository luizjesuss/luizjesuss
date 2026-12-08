-- Aplicar uma única vez depois de confirmar que essas peças ainda estão disponíveis.
INSERT OR IGNORE INTO inventory(product_id,size,color,quantity) VALUES
  (29,'G/GG','Preto',2),(29,'G/GG','Marrom',1),(29,'G/GG','Cinza',1),
  (29,'P/M','Azul marinho',1),(29,'P/M','Azul bebê',1),(29,'P/M','Preto',3);
