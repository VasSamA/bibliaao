#!/usr/bin/env node
/**
 * Biblia.ao - dados de DEMONSTRAÇÃO da Biblioteca de Estudos.
 *
 * Cria, pela API (como faria a administração), três colecções de exemplo com
 * conteúdo original e claramente identificado como demonstração. Todos os
 * endereços começam por "demo-" e todos os títulos por "[Demonstração]", para
 * nunca se confundirem com conteúdo real. Não usar em produção.
 *
 * Uso (Node >= 20):
 *   API_URL=http://localhost:4000/api/v1 ADMIN_EMAIL=... ADMIN_PASSWORD=... node infra/demo/biblioteca-demo.mjs
 *   ... node infra/demo/biblioteca-demo.mjs --apagar     (remove só o que começa por "demo-")
 *
 * Datas: a "Lição 9" da Escola Sabatina de exemplo cobre a semana actual, para
 * se poder ver o acesso "Ler a lição de hoje". A "Lição 10" fica em rascunho
 * (testa o caso "não há lição seguinte publicada").
 */
const API = process.env.API_URL ?? 'http://localhost:4000/api/v1';
const EMAIL = process.env.ADMIN_EMAIL;
const SENHA = process.env.ADMIN_PASSWORD;
if (!EMAIL || !SENHA) {
  console.error('Defina ADMIN_EMAIL e ADMIN_PASSWORD (conta ADMINISTRADOR).');
  process.exit(1);
}

let token = '';
async function api(metodo, caminho, corpo) {
  const res = await fetch(`${API}${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await res.text();
  const dados = texto ? JSON.parse(texto) : null;
  if (!res.ok) throw new Error(`${metodo} ${caminho} -> ${res.status}: ${JSON.stringify(dados?.message ?? dados)}`);
  return dados;
}

// ---------- Datas ----------
const DIA = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);
/** Sábado (início da semana da Escola Sabatina) da semana que contém `d`. */
function sabadoDaSemana(d) {
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const recuar = (utc.getUTCDay() + 1) % 7; // sábado=6 -> 0, domingo=0 -> 1, ...
  return new Date(utc.getTime() - recuar * DIA);
}
const DIAS = ['Sábado à tarde', 'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira'];
const SLUGS_DIAS = ['sabado', 'domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta'];

// ---------- Texto de demonstração (original) ----------
const AVISO = 'Conteúdo de demonstração, criado apenas para testar a biblioteca. Não é material oficial de nenhuma publicação.';

function blocosDia(tema, dia, n) {
  const blocos = [
    { tipo: 'destaque', texto: AVISO },
    {
      tipo: 'paragrafo',
      texto: `Nesta leitura (${dia.toLowerCase()}) reflectimos sobre ${tema}. A proposta é ler devagar, com a Bíblia aberta, e deixar que o texto fale antes de tirarmos conclusões.`,
    },
    {
      tipo: 'biblico',
      referencia: 'Salmos 119:105',
      texto: 'Lâmpada para os meus pés é a tua palavra, e luz para o meu caminho.',
    },
    {
      tipo: 'paragrafo',
      texto:
        'A imagem da lâmpada lembra que a Palavra não ilumina a estrada inteira de uma só vez. Ilumina o passo seguinte. Muitas vezes é isso que precisamos: **confiança para o próximo passo**, e não todas as respostas.',
    },
    { tipo: 'titulo', texto: 'Para pensar' },
    {
      tipo: 'paragrafo',
      texto:
        'Quando a vida parece confusa, é natural querer ver o fim do caminho. A Escritura convida-nos a uma atitude diferente: caminhar com Deus um dia de cada vez, com *atenção* e com humildade.',
    },
    {
      tipo: 'pergunta',
      texto: `Que passo concreto, relacionado com ${tema}, pode dar hoje? O que o impede de o dar?`,
    },
    {
      tipo: 'lista',
      itens: ['Leia o texto bíblico do dia em voz alta.', 'Sublinhe uma palavra que lhe chame a atenção.', 'Escreva uma frase de oração.'],
    },
    {
      tipo: 'citacao',
      texto: 'Ler pouco e com atenção vale mais do que ler muito sem parar para pensar.',
      fonte: 'Nota da equipa (demonstração)',
    },
  ];
  // Mais parágrafos em alguns dias, para testar textos longos no telemóvel.
  for (let i = 0; i < (n % 3) + 2; i++) {
    blocos.push({
      tipo: 'paragrafo',
      texto: `Parágrafo de demonstração ${i + 1}. Este texto existe só para dar volume à leitura e verificar o conforto do leitor em ecrãs pequenos: tamanho de letra, espaço entre linhas, margens e navegação no fim do dia.`,
    });
  }
  blocos.push({ tipo: 'pergunta', texto: 'Com quem pode partilhar, esta semana, o que aprendeu hoje?' });
  return blocos;
}

async function apagar() {
  const { colecoes } = await api('GET', '/biblioteca/admin/colecoes');
  for (const c of colecoes.filter((x) => x.slug.startsWith('demo-'))) {
    for (const s of c.studies) {
      const estudo = await api('GET', `/biblioteca/admin/estudos/${s.id}`);
      for (const u of estudo.units) {
        for (const r of u.readings) await api('DELETE', `/biblioteca/admin/leituras/${r.id}`);
        await api('DELETE', `/biblioteca/admin/unidades/${u.id}`);
      }
      await api('DELETE', `/biblioteca/admin/estudos/${s.id}`);
    }
    await api('DELETE', `/biblioteca/admin/colecoes/${c.id}`);
    console.log(`Apagada a colecção ${c.slug}`);
  }
}

async function criar() {
  const hoje = new Date();
  const sab9 = sabadoDaSemana(hoje); // Lição 9 = semana actual
  const sab8 = new Date(sab9.getTime() - 7 * DIA);
  const sab10 = new Date(sab9.getTime() + 7 * DIA);

  // 1) Escola Sabatina (com trimestre, semanas e dias)
  const es = await api('POST', '/biblioteca/admin/colecoes', {
    slug: 'demo-escola-sabatina',
    title: '[Demonstração] Escola Sabatina',
    description: 'Lições organizadas por trimestre, semana e dia. Colecção de exemplo.',
  });
  const trimestre = await api('POST', '/biblioteca/admin/estudos', {
    collectionId: es.id,
    slug: 'demo-es-2026-t4',
    title: '[Demonstração] 4.º trimestre de 2026',
    subtitle: 'Caminhar com Deus, um dia de cada vez',
    description: 'Edição trimestral de exemplo, com uma lição por semana e uma leitura por dia, de sábado a sexta-feira.',
    unitLabel: 'Lição',
    readingLabel: 'Dia',
    year: 2026,
    quarter: 4,
    startsOn: '2026-10-03',
    endsOn: '2026-12-25',
    credits: AVISO,
  });
  const licoes = [
    { n: 8, sab: sab8, titulo: 'A Palavra que ilumina', tema: 'a Palavra de Deus como guia' },
    { n: 9, sab: sab9, titulo: 'A compaixão de Cristo', tema: 'a compaixão de Jesus pelas pessoas' },
    { n: 10, sab: sab10, titulo: 'Esperança que permanece', tema: 'a esperança cristã', rascunho: true },
  ];
  for (const l of licoes) {
    const unidade = await api('POST', '/biblioteca/admin/unidades', {
      studyId: trimestre.id,
      slug: `licao-${l.n}`,
      number: l.n,
      title: `[Demonstração] ${l.titulo}`,
      summary: `Lição de exemplo sobre ${l.tema}. A introdução é lida no sábado à tarde e cada dia tem a sua leitura.`,
      memoryVerseText: 'Lâmpada para os meus pés é a tua palavra, e luz para o meu caminho.',
      memoryVerseReference: 'Salmos 119:105',
      startsOn: iso(l.sab),
      endsOn: iso(new Date(l.sab.getTime() + 6 * DIA)),
    });
    for (let d = 0; d < 7; d++) {
      await api('POST', '/biblioteca/admin/leituras', {
        unitId: unidade.id,
        slug: SLUGS_DIAS[d],
        label: DIAS[d],
        title: d === 0 ? `Introdução: ${l.titulo}` : `${l.titulo} (${DIAS[d].toLowerCase()})`,
        date: iso(new Date(l.sab.getTime() + d * DIA)),
        references: ['Salmos 119:105', 'Lucas 19:41-44'],
        ...(d === 0
          ? { memoryVerseText: 'Lâmpada para os meus pés é a tua palavra, e luz para o meu caminho.', memoryVerseReference: 'Salmos 119:105' }
          : {}),
        content: blocosDia(l.tema, DIAS[d], d),
      });
    }
    if (!l.rascunho) await api('PATCH', `/biblioteca/admin/unidades/${unidade.id}/publicar`, { emCascata: true });
  }
  await api('PATCH', `/biblioteca/admin/estudos/${trimestre.id}/publicar`, {});
  await api('PATCH', `/biblioteca/admin/colecoes/${es.id}/publicar`, {});

  // 2) Estudos Bíblicos (sem datas)
  const eb = await api('POST', '/biblioteca/admin/colecoes', {
    slug: 'demo-estudos-biblicos',
    title: '[Demonstração] Estudos Bíblicos',
    description: 'Séries temáticas sem calendário. Colecção de exemplo.',
  });
  const apoc = await api('POST', '/biblioteca/admin/estudos', {
    collectionId: eb.id,
    slug: 'demo-apocalipse',
    title: '[Demonstração] Apocalipse: esperança revelada',
    description: 'Série de exemplo, sem datas, para ler ao seu ritmo.',
    unitLabel: 'Lição',
    readingLabel: 'Leitura',
    credits: AVISO,
  });
  for (const [n, titulo] of [
    [1, 'Uma revelação de Jesus Cristo'],
    [2, 'Cartas às igrejas'],
  ]) {
    const u = await api('POST', '/biblioteca/admin/unidades', {
      studyId: apoc.id,
      slug: `licao-${n}`,
      number: n,
      title: `[Demonstração] ${titulo}`,
      summary: 'Lição de exemplo, sem datas.',
    });
    for (let r = 1; r <= 3; r++) {
      await api('POST', '/biblioteca/admin/leituras', {
        unitId: u.id,
        slug: `leitura-${r}`,
        label: `Leitura ${r}`,
        title: `${titulo}: parte ${r}`,
        references: ['Apocalipse 1:1-3'],
        content: blocosDia('o livro do Apocalipse', `Leitura ${r}`, r),
      });
    }
  }
  await api('PATCH', `/biblioteca/admin/estudos/${apoc.id}/publicar`, { emCascata: true });
  await api('PATCH', `/biblioteca/admin/colecoes/${eb.id}/publicar`, {});

  // 3) Leitura em Grupo (capítulos ou temas)
  const lg = await api('POST', '/biblioteca/admin/colecoes', {
    slug: 'demo-leitura-em-grupo',
    title: '[Demonstração] Leitura em Grupo',
    description: 'Leituras de livros, por capítulos ou temas. Colecção de exemplo.',
  });
  const jer = await api('POST', '/biblioteca/admin/estudos', {
    collectionId: lg.id,
    slug: 'demo-destruicao-de-jerusalem',
    title: '[Demonstração] A Destruição de Jerusalém',
    description: 'Tema de exemplo, organizado por leituras.',
    unitLabel: 'Tema',
    readingLabel: 'Leitura',
    credits: AVISO,
  });
  const tema = await api('POST', '/biblioteca/admin/unidades', {
    studyId: jer.id,
    slug: 'jesus-chorou-por-jerusalem',
    title: '[Demonstração] Jesus chorou por Jerusalém',
    summary: 'Tema de exemplo, com duas leituras.',
  });
  for (let r = 1; r <= 2; r++) {
    await api('POST', '/biblioteca/admin/leituras', {
      unitId: tema.id,
      slug: `leitura-${r}`,
      label: `Leitura ${r}`,
      title: r === 1 ? 'O choro de Jesus' : 'O apelo que continua',
      references: ['Lucas 19:41-44', 'Mateus 23:37-38'],
      content: blocosDia('a compaixão de Cristo por Jerusalém', `Leitura ${r}`, r),
    });
  }
  await api('PATCH', `/biblioteca/admin/estudos/${jer.id}/publicar`, { emCascata: true });
  await api('PATCH', `/biblioteca/admin/colecoes/${lg.id}/publicar`, {});

  console.log('Demonstração criada. Ver /estudos/biblioteca');
}

const login = await api('POST', '/auth/login', { email: EMAIL, password: SENHA });
token = login.accessToken;
if (process.argv.includes('--apagar')) await apagar();
else await criar();
