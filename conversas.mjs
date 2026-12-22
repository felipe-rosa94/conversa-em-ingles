// Conversas salvas em TXT, rascunho e palavras guardadas. Tudo dentro da pasta conversas/.
import {mkdir, readFile, writeFile, readdir, rename, unlink, access} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

export const PASTA = process.env.PASTA_CONVERSAS || join(dirname(fileURLToPath(import.meta.url)), 'conversas');
const RASCUNHO = '.rascunho.json', PALAVRAS = '.palavras.json';
const MODOS = {aula: 'Aula', amigos: 'Amigos'};

// só nomes simples de .txt, para ninguém ler ou gravar fora da pasta
export const nomeValido = n => typeof n === 'string' && /^[^.\\/:*?"<>|\x00-\x1f][^\\/:*?"<>|\x00-\x1f]{0,120}\.txt$/i.test(n);
function caminho(nome) {
  if (!nomeValido(nome)) throw Object.assign(new Error('Nome de arquivo inválido.'), {status: 400});
  return join(PASTA, nome);
}
const existe = p => access(p).then(() => true, () => false);

// uma gravação por vez, para duas não se atropelarem
let fila = Promise.resolve();
const emOrdem = f => { const r = fila.then(f); fila = r.catch(() => {}); return r };
async function grava(arquivo, texto) {
  await mkdir(PASTA, {recursive: true});
  await writeFile(arquivo + '.tmp', texto, 'utf8');
  await rename(arquivo + '.tmp', arquivo);
}
const leJson = async (nome, padrao) => { try { return JSON.parse(await readFile(join(PASTA, nome), 'utf8')) } catch { return padrao } };

const linha = v => String(v ?? '').replace(/\s*[\r\n]+\s*/g, ' ').trim();
const bloco = (titulo, t) => t?.trim() ? `\n${titulo}:\n${t.trim().split(/\r?\n/).map(l => '  ' + l).join('\n')}\n` : '';
const dois = n => String(n).padStart(2, '0');

export function formata(c) {
  const d = new Date(c.inicio || Date.now());
  let t = `Conversa em Inglês\nData: ${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} ${dois(d.getHours())}:${dois(d.getMinutes())}\nModo: ${MODOS[c.modo] || 'Aula'}\n`;
  if (linha(c.perfil)) t += `Perfil: ${linha(c.perfil)}\n`;
  t += bloco('Contexto', c.contexto) + bloco('Resumo', c.resumo);
  for (const f of c.falas || []) t += `\n[${linha(f.hora)}] ${f.quem === 'resposta' ? 'Resposta escolhida' : 'Outra pessoa'}\nEN: ${linha(f.en)}\nPT: ${linha(f.pt)}\n`;
  return t;
}

export function interpreta(texto) {
  const c = {inicio: null, modo: 'aula', perfil: '', contexto: '', resumo: '', falas: []};
  let secao = null, fala = null, m;
  for (const l of texto.split(/\r?\n/)) {
    if ((m = /^\[(\d\d:\d\d)\] (.*)$/.exec(l))) { c.falas.push(fala = {hora: m[1], quem: m[2] === 'Resposta escolhida' ? 'resposta' : 'outra', en: '', pt: ''}); secao = null }
    else if (fala) { if ((m = /^(EN|PT): ?(.*)$/.exec(l))) fala[m[1].toLowerCase()] = m[2] }
    else if ((m = /^Data: (\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)/.exec(l))) c.inicio = new Date(+m[3], m[2] - 1, +m[1], +m[4], +m[5]).toISOString();
    else if ((m = /^Modo: (.*)$/.exec(l))) c.modo = m[1] === 'Amigos' ? 'amigos' : 'aula';
    else if ((m = /^Perfil: (.*)$/.exec(l))) c.perfil = m[1];
    else if (l === 'Contexto:') secao = 'contexto';
    else if (l === 'Resumo:') secao = 'resumo';
    else if (secao && l.startsWith('  ')) c[secao] += (c[secao] ? '\n' : '') + l.slice(2);
  }
  return c;
}

export const salvar = c => emOrdem(async () => {
  let nome = c.nome;
  if (!nome || !nomeValido(nome) || !await existe(join(PASTA, nome))) {
    const d = new Date(c.inicio || Date.now());
    const base = `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())} ${dois(d.getHours())}h${dois(d.getMinutes())} - ${MODOS[c.modo] || 'Aula'}`;
    nome = base + '.txt';
    for (let i = 2; await existe(join(PASTA, nome)); i++) nome = `${base} (${i}).txt`;
  }
  await grava(caminho(nome), formata(c));
  await unlink(join(PASTA, RASCUNHO)).catch(() => {});
  return nome;
});

export async function ler(nome) {
  const texto = await readFile(caminho(nome), 'utf8');
  return {nome, texto, conversa: {...interpreta(texto), nome}};
}
async function todas() {
  const nomes = (await readdir(PASTA).catch(() => [])).filter(nomeValido).sort().reverse();
  return Promise.all(nomes.map(n => ler(n)));
}
export async function listar(busca = '') {
  const q = busca.toLocaleLowerCase('pt-BR');
  return (await todas()).filter(x => !q || (x.nome + '\n' + x.texto).toLocaleLowerCase('pt-BR').includes(q))
    .map(({nome, conversa: c}) => ({nome, perfil: c.perfil, falas: c.falas.length}));
}
export const perfis = async () => [...new Set((await todas()).map(x => x.conversa.perfil).filter(Boolean))].sort();
export async function resumosDoPerfil(perfil, menos) {
  if (!perfil) return '';
  return (await todas()).filter(x => x.nome !== menos && x.conversa.perfil === perfil && x.conversa.resumo)
    .slice(0, 4).reverse().map(x => x.conversa.resumo).join('\n\n').slice(-3000);
}

export const renomear = (nome, novo) => emOrdem(async () => {
  novo = String(novo || '').trim();
  if (!/\.txt$/i.test(novo)) novo += '.txt';
  const de = caminho(nome), para = caminho(novo);
  if (nome.toLowerCase() !== novo.toLowerCase() && await existe(para)) throw Object.assign(new Error('Já existe uma conversa com esse nome.'), {status: 409});
  await rename(de, para);
  return novo;
});
export const apagar = nome => emOrdem(() => unlink(caminho(nome)));
export const guardaResumo = (nome, resumo) => emOrdem(async () => {
  const arquivo = caminho(nome), c = interpreta(await readFile(arquivo, 'utf8'));
  await grava(arquivo, formata({...c, resumo}));
});

export const lerRascunho = () => leJson(RASCUNHO, null);
export const guardaRascunho = c => emOrdem(() => grava(join(PASTA, RASCUNHO), JSON.stringify(c)));
export const apagaRascunho = () => emOrdem(() => unlink(join(PASTA, RASCUNHO)).catch(() => {}));

export const palavras = () => leJson(PALAVRAS, []);
const mesma = (a, b) => a.palavra.toLowerCase() === b.palavra.toLowerCase() && a.frase === b.frase;
export const guardaPalavra = p => emOrdem(async () => {
  const L = (await palavras()).filter(x => !mesma(x, p));
  await grava(join(PASTA, PALAVRAS), JSON.stringify([...L, p], null, 1));
});
export const apagaPalavra = p => emOrdem(async () => {
  await grava(join(PASTA, PALAVRAS), JSON.stringify((await palavras()).filter(x => !mesma(x, p)), null, 1));
});
