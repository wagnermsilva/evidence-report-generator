#!/usr/bin/env node
// Gera um relatório HTML de execução de testes a partir de uma pasta de evidências
// organizada como  <Área>/<Cenário>/NN - passo.png  e de um JSON opcional de resultados.
// Sem dependências: só Node.js 18 ou superior.

const fs = require('fs');
const path = require('path');

const ARQUIVO_IMAGEM = /\.(png|jpe?g)$/i;
const RETENTATIVA = /\((attempt \d+|failed)\)/i;
const STATUS = { passou: 'Passou', falhou: 'Falhou', pulado: 'Pulado', 'sem-status': 'Sem status' };

function lerArgumentos(argv) {
  const a = { evidencias: 'cypress/evidencias', saida: 'relatorio', titulo: 'Relatório de execução de testes' };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--evidencias') a.evidencias = argv[++i];
    else if (k === '--resultados') a.resultados = argv[++i];
    else if (k === '--saida') a.saida = argv[++i];
    else if (k === '--titulo') a.titulo = argv[++i];
    else if (k === '--ambiente') a.ambiente = argv[++i];
    else if (k === '--ajuda' || k === '-h') a.ajuda = true;
    else throw new Error(`Argumento desconhecido: ${k}`);
  }
  return a;
}

function escapar(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function listar(dir) {
  return fs.readdirSync(dir, { withFileTypes: true });
}

// Lê <Área>/<Cenário>/NN - passo.png. Pastas "<spec>.cy.js" (prints de falha do Cypress) são ignoradas,
// assim como os prints de retentativa.
function coletarCenarios(raiz) {
  if (!fs.existsSync(raiz)) throw new Error(`Pasta de evidências não encontrada: ${raiz}`);
  const cenarios = [];
  for (const area of listar(raiz).filter((d) => d.isDirectory() && !/\.cy\.[jt]s$/i.test(d.name))) {
    for (const cen of listar(path.join(raiz, area.name)).filter((d) => d.isDirectory())) {
      const pasta = path.join(raiz, area.name, cen.name);
      const passos = listar(pasta)
        .filter((f) => f.isFile() && ARQUIVO_IMAGEM.test(f.name) && !RETENTATIVA.test(f.name))
        .map((f) => f.name)
        .sort((x, y) => x.localeCompare(y, 'pt-BR', { numeric: true }));
      if (passos.length === 0) continue;
      cenarios.push({
        area: area.name,
        nome: cen.name,
        pasta,
        passos: passos.map((arq) => ({ arquivo: arq, rotulo: arq.replace(ARQUIVO_IMAGEM, '').replace(/^\d+\s*-\s*/, '') })),
      });
    }
  }
  return cenarios.sort((x, y) => (x.area + x.nome).localeCompare(y.area + y.nome, 'pt-BR', { numeric: true }));
}

// O JSON de resultados é uma lista de { area, cenario, status, observacao }.
// "cenario" é o início do nome da pasta (por exemplo "Cenário 03").
function lerResultados(arquivo) {
  if (!arquivo) return [];
  const lista = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  if (!Array.isArray(lista)) throw new Error('O arquivo de resultados deve ser uma lista.');
  for (const r of lista) {
    if (!r.area || !r.cenario || !STATUS[r.status] || r.status === 'sem-status') {
      throw new Error(`Resultado inválido (use area, cenario e status passou|falhou|pulado): ${JSON.stringify(r)}`);
    }
  }
  return lista;
}

function aplicarResultados(cenarios, resultados) {
  const usados = new Set();
  for (const c of cenarios) {
    const idx = resultados.findIndex((r) => r.area === c.area && c.nome.startsWith(r.cenario));
    if (idx >= 0) {
      c.status = resultados[idx].status;
      c.observacao = resultados[idx].observacao || '';
      usados.add(idx);
    } else {
      c.status = 'sem-status';
      c.observacao = '';
    }
  }
  const orfaos = resultados.filter((_, i) => !usados.has(i));
  return orfaos;
}

function copiarImagens(cenarios, saida) {
  const destino = path.join(saida, 'img');
  fs.mkdirSync(destino, { recursive: true });
  cenarios.forEach((c, ci) => {
    c.passos.forEach((p, pi) => {
      const ext = path.extname(p.arquivo).toLowerCase();
      p.destino = `img/c${String(ci + 1).padStart(2, '0')}-p${String(pi + 1).padStart(2, '0')}${ext}`;
      fs.copyFileSync(path.join(c.pasta, p.arquivo), path.join(saida, p.destino));
    });
  });
}

function contar(cenarios) {
  const t = { total: cenarios.length, passou: 0, falhou: 0, pulado: 0, 'sem-status': 0 };
  for (const c of cenarios) t[c.status]++;
  return t;
}

function html(opcoes, cenarios, totais, orfaos) {
  const data = new Date().toLocaleDateString('pt-BR');
  const porArea = {};
  for (const c of cenarios) (porArea[c.area] = porArea[c.area] || []).push(c);
  const secoes = Object.entries(porArea)
    .map(([area, lista]) => {
      const cards = lista
        .map((c) => {
          const passos = c.passos
            .map((p) => `<figure><a href="${escapar(p.destino)}" target="_blank" rel="noopener"><img loading="lazy" src="${escapar(p.destino)}" alt="${escapar(p.rotulo)}"></a><figcaption>${escapar(p.rotulo)}</figcaption></figure>`)
            .join('');
          const obs = c.observacao ? `<p class="obs">${escapar(c.observacao)}</p>` : '';
          return `<article class="cenario" data-status="${c.status}"><header><h3>${escapar(c.nome)}</h3><span class="selo ${c.status}">${STATUS[c.status]}</span></header>${obs}<div class="passos">${passos}</div></article>`;
        })
        .join('\n');
      return `<section><h2>${escapar(area)} <small>${lista.length} cenário(s)</small></h2>${cards}</section>`;
    })
    .join('\n');
  const aviso = orfaos.length
    ? `<p class="aviso">${orfaos.length} resultado(s) do JSON não correspondem a nenhuma pasta de evidência: ${orfaos.map((o) => escapar(`${o.area} / ${o.cenario}`)).join('; ')}.</p>`
    : '';
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapar(opcoes.titulo)}</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--fg:#1d2330;--mut:#5b6475;--bd:#dde1e8;--ok:#13795b;--okbg:#dff5ec;--no:#b42318;--nobg:#fde7e4;--sk:#8a5a00;--skbg:#fdf1d6;--ns:#475467;--nsbg:#eaecf0;--ac:#3b4cca}
@media (prefers-color-scheme:dark){:root:not([data-tema=claro]){--bg:#0f131b;--card:#171c27;--fg:#e8ebf2;--mut:#9aa3b5;--bd:#2a3142;--ok:#5fd3a8;--okbg:#10372c;--no:#ff9a8f;--nobg:#47201c;--sk:#f3c969;--skbg:#3d2f0e;--ns:#b4bccd;--nsbg:#262c3a;--ac:#8d9bff;color-scheme:dark}}
:root[data-tema=escuro]{--bg:#0f131b;--card:#171c27;--fg:#e8ebf2;--mut:#9aa3b5;--bd:#2a3142;--ok:#5fd3a8;--okbg:#10372c;--no:#ff9a8f;--nobg:#47201c;--sk:#f3c969;--skbg:#3d2f0e;--ns:#b4bccd;--nsbg:#262c3a;--ac:#8d9bff;color-scheme:dark}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,Segoe UI,Arial,sans-serif}
main{max-width:1100px;margin:0 auto;padding:24px 16px 48px}
h1{margin:0 0 4px;font-size:1.6rem;text-wrap:balance}.meta{color:var(--mut);margin:0 0 20px}
.resumo{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:0 0 16px}
.resumo div{background:var(--card);border:1px solid var(--bd);border-radius:10px;padding:10px 14px}
.resumo b{display:block;font-size:1.5rem;font-variant-numeric:tabular-nums}.resumo span{color:var(--mut);font-size:.85rem}
.filtros{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 20px}
.filtros button,.tema{background:var(--card);color:var(--fg);border:1px solid var(--bd);border-radius:999px;padding:6px 14px;cursor:pointer;font:inherit}
.filtros button[aria-pressed=true]{background:var(--ac);color:#fff;border-color:var(--ac)}
h2{margin:28px 0 10px;font-size:1.2rem}h2 small{color:var(--mut);font-weight:400;font-size:.85rem}
.cenario{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:14px 16px;margin:0 0 14px}
.cenario header{display:flex;gap:12px;justify-content:space-between;align-items:flex-start}
.cenario h3{margin:0;font-size:1rem;min-width:0;overflow-wrap:anywhere}
.selo{flex:none;border-radius:999px;padding:2px 12px;font-size:.8rem;font-weight:600}
.selo.passou{background:var(--okbg);color:var(--ok)}.selo.falhou{background:var(--nobg);color:var(--no)}
.selo.pulado{background:var(--skbg);color:var(--sk)}.selo.sem-status{background:var(--nsbg);color:var(--ns)}
.obs{margin:8px 0 0;color:var(--mut)}
.passos{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-top:12px}
figure{margin:0;min-width:0}figure img{width:100%;height:auto;border:1px solid var(--bd);border-radius:8px;display:block}
figcaption{color:var(--mut);font-size:.82rem;margin-top:4px;overflow-wrap:anywhere}
.aviso{background:var(--skbg);color:var(--sk);border-radius:8px;padding:10px 14px}
.vazio{color:var(--mut)}[hidden]{display:none!important}
@media (max-width:480px){.cenario header{flex-direction:column}}
</style></head><body><main>
<div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start"><div><h1>${escapar(opcoes.titulo)}</h1>
<p class="meta">${opcoes.ambiente ? escapar(opcoes.ambiente) + ' · ' : ''}Gerado em ${data}</p></div><button class="tema" id="tema" type="button">Alternar tema</button></div>
<div class="resumo"><div><b>${totais.total}</b><span>cenários</span></div><div><b>${totais.passou}</b><span>passaram</span></div><div><b>${totais.falhou}</b><span>falharam</span></div><div><b>${totais.pulado}</b><span>pulados</span></div><div><b>${totais['sem-status']}</b><span>sem status</span></div></div>
${aviso}
<div class="filtros" role="group" aria-label="Filtrar por status"><button type="button" data-f="todos" aria-pressed="true">Todos</button><button type="button" data-f="passou" aria-pressed="false">Passaram</button><button type="button" data-f="falhou" aria-pressed="false">Falharam</button><button type="button" data-f="pulado" aria-pressed="false">Pulados</button><button type="button" data-f="sem-status" aria-pressed="false">Sem status</button></div>
${secoes}
<p class="vazio" id="vazio" hidden>Nenhum cenário com esse status.</p>
</main>
<script>
const bs=document.querySelectorAll('.filtros button');
bs.forEach(b=>b.addEventListener('click',()=>{bs.forEach(x=>x.setAttribute('aria-pressed',x===b));
let n=0;document.querySelectorAll('.cenario').forEach(c=>{const ok=b.dataset.f==='todos'||c.dataset.status===b.dataset.f;c.hidden=!ok;if(ok)n++});
document.querySelectorAll('section').forEach(s=>{s.hidden=!s.querySelector('.cenario:not([hidden])')});
document.getElementById('vazio').hidden=n>0}));
document.getElementById('tema').addEventListener('click',()=>{const r=document.documentElement;const esc=r.dataset.tema==='escuro'||(!r.dataset.tema&&matchMedia('(prefers-color-scheme:dark)').matches);r.dataset.tema=esc?'claro':'escuro'});
</script></body></html>`;
}

function principal() {
  const args = lerArgumentos(process.argv);
  if (args.ajuda) {
    console.log('Uso: node src/gerar-relatorio.js --evidencias <pasta> [--resultados <json>] [--saida <pasta>] [--titulo <texto>] [--ambiente <texto>]');
    return;
  }
  const cenarios = coletarCenarios(args.evidencias);
  if (cenarios.length === 0) throw new Error('Nenhum cenário com imagens encontrado. A estrutura esperada é <Área>/<Cenário>/NN - passo.png.');
  const orfaos = aplicarResultados(cenarios, lerResultados(args.resultados));
  fs.rmSync(path.join(args.saida, 'img'), { recursive: true, force: true });
  fs.mkdirSync(args.saida, { recursive: true });
  copiarImagens(cenarios, args.saida);
  const totais = contar(cenarios);
  fs.writeFileSync(path.join(args.saida, 'relatorio.html'), html(args, cenarios, totais, orfaos));
  fs.writeFileSync(
    path.join(args.saida, 'resumo.json'),
    JSON.stringify({ titulo: args.titulo, totais, cenarios: cenarios.map((c) => ({ area: c.area, cenario: c.nome, status: c.status, passos: c.passos.length })) }, null, 2),
  );
  console.log(`Relatório gerado em ${path.join(args.saida, 'relatorio.html')}`);
  console.log(`Cenários: ${totais.total} | passaram: ${totais.passou} | falharam: ${totais.falhou} | pulados: ${totais.pulado} | sem status: ${totais['sem-status']}`);
  if (orfaos.length) console.log(`Atenção: ${orfaos.length} resultado(s) sem pasta de evidência correspondente.`);
}

try {
  principal();
} catch (e) {
  console.error(`Erro: ${e.message}`);
  process.exit(1);
}
