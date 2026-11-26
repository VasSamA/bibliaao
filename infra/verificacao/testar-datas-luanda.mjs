#!/usr/bin/env node
/**
 * Verifica a escolha da «leitura de hoje» no fuso de Luanda (UTC+1, sem horário
 * de Verão), independentemente do fuso do servidor.
 *
 *   node --experimental-strip-types infra/verificacao/testar-datas-luanda.mjs
 *   (Node 23.6+ e 24 não precisam da opção)
 *   Para provar a independência do servidor: TZ=America/Los_Angeles node ... ; TZ=Asia/Tokyo node ...
 */
import assert from 'node:assert/strict';
import { contemDia, dataLonga, hojeEmLuanda, intervalo, leituraDeHoje } from '../../apps/web/lib/biblioteca.ts';

let n = 0;
const t = (nome, fn) => {
  fn();
  n++;
  console.log(`  ok  ${nome}`);
};
console.log(`Fuso do processo: ${Intl.DateTimeFormat().resolvedOptions().timeZone}`);

t('23:59 em Luanda (22:59 UTC) ainda é o mesmo dia', () => {
  assert.equal(hojeEmLuanda(new Date('2026-11-24T22:59:59Z')), '2026-11-24');
});
t('00:00 em Luanda (23:00 UTC do dia anterior) já é o dia seguinte', () => {
  assert.equal(hojeEmLuanda(new Date('2026-11-24T23:00:00Z')), '2026-11-25');
});
t('mudança de mês e de ano', () => {
  assert.equal(hojeEmLuanda(new Date('2026-11-30T23:30:00Z')), '2026-12-01');
  assert.equal(hojeEmLuanda(new Date('2026-12-31T23:00:00Z')), '2027-01-01');
  assert.equal(hojeEmLuanda(new Date('2026-12-31T22:59:00Z')), '2026-12-31');
});
t('sem horário de Verão: o mesmo desvio em Março e em Outubro', () => {
  assert.equal(hojeEmLuanda(new Date('2026-03-29T23:00:00Z')), '2026-03-30');
  assert.equal(hojeEmLuanda(new Date('2026-10-25T23:00:00Z')), '2026-10-26');
});

const unidades = [
  { slug: 'licao-8', leituras: [{ slug: 'sexta', label: 'Sexta-feira', title: 'x', date: '2026-11-20T00:00:00.000Z' }] },
  {
    slug: 'licao-9',
    leituras: [
      { slug: 'sabado', label: 'Sábado', title: 'x', date: '2026-11-21T00:00:00.000Z' },
      { slug: 'terca', label: 'Terça-feira', title: 'x', date: '2026-11-24T00:00:00.000Z' },
      { slug: 'quarta', label: 'Quarta-feira', title: 'x', date: '2026-11-25T00:00:00.000Z' },
    ],
  },
  { slug: 'sem-datas', leituras: [{ slug: 'l1', label: null, title: 'x', date: null }] },
];
t('leitura de hoje antes e depois da meia-noite de Luanda', () => {
  assert.equal(leituraDeHoje(unidades, hojeEmLuanda(new Date('2026-11-24T22:30:00Z')))?.leitura.slug, 'terca');
  assert.equal(leituraDeHoje(unidades, hojeEmLuanda(new Date('2026-11-24T23:30:00Z')))?.leitura.slug, 'quarta');
});
t('sem leitura para hoje e estudos sem datas: nada é escolhido', () => {
  assert.equal(leituraDeHoje(unidades, '2026-11-26'), null);
  assert.equal(leituraDeHoje([unidades[2]], '2026-11-24'), null);
});
t('a coluna DATE (meia-noite UTC) não muda de dia por causa do fuso', () => {
  assert.equal(dataLonga('2026-11-24T00:00:00.000Z', true), 'Terça-feira, 24 de Novembro de 2026');
  assert.equal(intervalo('2026-11-28T00:00:00.000Z', '2026-12-04T00:00:00.000Z'), '28 de Novembro a 4 de Dezembro de 2026');
});
t('lição em curso inclui o primeiro e o último dia', () => {
  assert.ok(contemDia('2026-11-21T00:00:00.000Z', '2026-11-27T00:00:00.000Z', '2026-11-21'));
  assert.ok(contemDia('2026-11-21T00:00:00.000Z', '2026-11-27T00:00:00.000Z', '2026-11-27'));
  assert.ok(!contemDia('2026-11-21T00:00:00.000Z', '2026-11-27T00:00:00.000Z', '2026-11-28'));
});
console.log(`\n${n} verificações de datas passaram.`);
