-- ==========================================================
-- Biblia.ao - Verificação da integridade de uma versão bíblica
-- Uso (PowerShell):
--   psql -d $neonDirect -v versao=JFA -f infra/verificacao/verificar-biblia.sql
-- Só lê dados; não altera nada.
-- ==========================================================
\pset footer off
\echo
\echo '=== 1. Resumo da versão' :'versao'
SELECT v.code AS versao,
       count(DISTINCT b.id)  AS livros,
       count(DISTINCT c.id)  AS capitulos,
       count(vs.id)          AS versiculos
FROM bible_versions v
LEFT JOIN bible_books b    ON b."versionId" = v.id
LEFT JOIN bible_chapters c ON c."bookId" = b.id
LEFT JOIN bible_verses vs  ON vs."chapterId" = c.id
WHERE v.code = :'versao'
GROUP BY v.code;
\echo 'Esperado para a Bíblia protestante completa: 66 livros, 1189 capítulos, cerca de 31100 versículos.'

\echo
\echo '=== 2. Livros sem código canónico (externalId) - sem ele as referências cruzadas falham'
SELECT b."order", b.slug, b.name
FROM bible_books b JOIN bible_versions v ON v.id = b."versionId"
WHERE v.code = :'versao' AND (b."externalId" IS NULL OR b."externalId" = '')
ORDER BY b."order";

\echo
\echo '=== 3. Livros cujo número de capítulos declarado não bate com os capítulos existentes'
SELECT b."order", b.slug, b."chaptersCount" AS declarado, count(c.id) AS existentes
FROM bible_books b JOIN bible_versions v ON v.id = b."versionId"
LEFT JOIN bible_chapters c ON c."bookId" = b.id
WHERE v.code = :'versao'
GROUP BY b.id
HAVING b."chaptersCount" <> count(c.id) OR count(c.id) = 0
ORDER BY b."order";

\echo
\echo '=== 4. Capítulos em falta na sequência (ex.: existe o 1 e o 3, mas não o 2)'
SELECT b.slug, gs AS capitulo_em_falta
FROM bible_books b JOIN bible_versions v ON v.id = b."versionId"
CROSS JOIN LATERAL generate_series(1, (SELECT coalesce(max(number), 0) FROM bible_chapters WHERE "bookId" = b.id)) gs
WHERE v.code = :'versao'
  AND NOT EXISTS (SELECT 1 FROM bible_chapters c WHERE c."bookId" = b.id AND c.number = gs)
ORDER BY b."order", gs;

\echo
\echo '=== 5. Capítulos com versículos em falta na sequência ou contagem declarada errada'
SELECT b.slug, c.number AS capitulo, c."versesCount" AS declarado,
       count(vs.id) AS existentes, max(vs.number) AS ultimo
FROM bible_chapters c
JOIN bible_books b ON b.id = c."bookId"
JOIN bible_versions v ON v.id = b."versionId"
LEFT JOIN bible_verses vs ON vs."chapterId" = c.id
WHERE v.code = :'versao'
GROUP BY b."order", b.slug, c.id
HAVING count(vs.id) = 0 OR count(vs.id) <> max(vs.number) OR c."versesCount" <> count(vs.id)
ORDER BY b."order", c.number;

\echo
\echo '=== 6. Versículos com texto vazio'
SELECT vs.reference
FROM bible_verses vs
JOIN bible_chapters c ON c.id = vs."chapterId"
JOIN bible_books b ON b.id = c."bookId"
JOIN bible_versions v ON v.id = b."versionId"
WHERE v.code = :'versao' AND btrim(coalesce(vs.text, '')) = ''
ORDER BY b."order", c.number, vs.number
LIMIT 50;

\echo
\echo '=== 7. Referências cruzadas: códigos de livro sem correspondência nesta versão'
WITH codigos AS (
  SELECT b."externalId" AS cod FROM bible_books b JOIN bible_versions v ON v.id = b."versionId"
  WHERE v.code = :'versao'
)
SELECT 'origem' AS lado, r."fromBook" AS codigo, count(*) AS referencias
FROM bible_cross_references r WHERE r."fromBook" NOT IN (SELECT cod FROM codigos WHERE cod IS NOT NULL)
GROUP BY r."fromBook"
UNION ALL
SELECT 'destino', r."toBook", count(*)
FROM bible_cross_references r WHERE r."toBook" NOT IN (SELECT cod FROM codigos WHERE cod IS NOT NULL)
GROUP BY r."toBook"
ORDER BY 1, 2;

\echo
\echo '=== 8. Referências cujo versículo de DESTINO não existe nesta versão (a janela abriria vazia)'
WITH alvo AS (
  SELECT b."externalId" AS livro, c.number AS cap, vs.number AS vers
  FROM bible_verses vs
  JOIN bible_chapters c ON c.id = vs."chapterId"
  JOIN bible_books b ON b.id = c."bookId"
  JOIN bible_versions v ON v.id = b."versionId"
  WHERE v.code = :'versao'
)
SELECT count(*) AS total_referencias_partidas FROM bible_cross_references r
WHERE NOT EXISTS (SELECT 1 FROM alvo a WHERE a.livro = r."toBook" AND a.cap = r."toChapter" AND a.vers = r."toVerse");

WITH alvo AS (
  SELECT b."externalId" AS livro, c.number AS cap, vs.number AS vers
  FROM bible_verses vs
  JOIN bible_chapters c ON c.id = vs."chapterId"
  JOIN bible_books b ON b.id = c."bookId"
  JOIN bible_versions v ON v.id = b."versionId"
  WHERE v.code = :'versao'
)
SELECT r."toBook" AS livro, r."toChapter" AS cap, r."toVerse" AS vers, count(*) AS referencias
FROM bible_cross_references r
WHERE NOT EXISTS (SELECT 1 FROM alvo a WHERE a.livro = r."toBook" AND a.cap = r."toChapter" AND a.vers = r."toVerse")
GROUP BY 1, 2, 3 ORDER BY 4 DESC LIMIT 20;

\echo
\echo '=== 9. Referências cujo versículo de ORIGEM não existe nesta versão (nunca aparecem)'
WITH origem AS (
  SELECT b."externalId" AS livro, c.number AS cap, vs.number AS vers
  FROM bible_verses vs
  JOIN bible_chapters c ON c.id = vs."chapterId"
  JOIN bible_books b ON b.id = c."bookId"
  JOIN bible_versions v ON v.id = b."versionId"
  WHERE v.code = :'versao'
)
SELECT count(*) AS total FROM bible_cross_references r
WHERE NOT EXISTS (SELECT 1 FROM origem o WHERE o.livro = r."fromBook" AND o.cap = r."fromChapter" AND o.vers = r."fromVerse");

\echo
\echo '=== 10. Cobertura: versículos sem nenhuma referência cruzada, por livro (informativo)'
SELECT b."order", b.slug, count(*) AS versiculos_sem_referencias
FROM bible_verses vs
JOIN bible_chapters c ON c.id = vs."chapterId"
JOIN bible_books b ON b.id = c."bookId"
JOIN bible_versions v ON v.id = b."versionId"
WHERE v.code = :'versao'
  AND NOT EXISTS (SELECT 1 FROM bible_cross_references r
                  WHERE r."fromBook" = b."externalId" AND r."fromChapter" = c.number AND r."fromVerse" = vs.number)
GROUP BY b."order", b.slug
ORDER BY b."order";

\echo
\echo 'Fim. As secções 2 a 9 devem estar vazias ou a zero; a 10 é só informativa.'
