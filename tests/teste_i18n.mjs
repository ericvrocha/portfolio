// Teste anti-mistura PT/EN do portfólio.
// Regra do Eric: PT tudo em português, EN tudo em inglês.
// Falha se um texto visível em PT não tiver par EN (data-en/data-en-html/
// data-en-aria/data-en-alt ou rótulo dinâmico conhecido), se um par EN estiver
// vazio ou igual ao PT sem justificativa, ou se as páginas curriculo/resumo
// PT/EN divergirem em estrutura.
//
// Exceções justificadas:
// - nomes próprios/locais (Eric Rocha, Olímpia, São Paulo, UNESP, USP/Esalq);
// - código de exemplo DAX/M dentro de <pre>/<code> (nomes fictícios em PT,
//   como no Analisador; traduzir quebraria a consistência do exemplo);
// - KPIs dinâmicos (kReceitaD/kMargemD/kTicketD), traduzidos via {pt,en};
// - aria-labels dinâmicos themeBtn/shareBtn/fontUp/fontDown, via dicionários
//   THEME_LABELS/UI e refreshDynamicLabels();
// - título da página, via TITLES {pt,en};
// - palavras idênticas nos dois idiomas (Cases, Menu, Item, English version).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const ler = (f) => readFileSync(join(raiz, f), "utf8");
const erros = [];
const falhar = (msg) => erros.push(msg);

const PT_RE = /[ãõçáéíóúâêôà]|\b(de|da|do|para|com|que|uma|pelo|pela|meses|anos|anterior|página|seção)\b/i;
const IDENTICAS_OK = new Set(["Cases", "Menu", "Item", "English version"]);
const DINAMICOS_OK = new Set(["kReceitaD", "kMargemD", "kTicketD"]);
const ARIA_DINAMICOS_OK = new Set(["themeBtn", "shareBtn", "fontUp", "fontDown"]);
const TEXTO_OK = [
  /^Eric Rocha — Analista de Dados e BI/, // título, via TITLES
  /Olímpia/, // nome de cidade
  /linkedin\.com/, // URL
];

const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
   .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");

// Tokenizer simples: tags, atributos e nós de texto com pilha de ancestrais.
function analisar(html) {
  const elementos = [];
  const textos = [];
  const pilha = [];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:\s+[\w-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[5] !== undefined) {
      const t = decode(m[5]).trim();
      if (t) textos.push({ texto: t, ancestrais: [...pilha] });
      continue;
    }
    const [, fecha, tagBruta, attrsBrutos, autoFecha] = m;
    const tag = tagBruta.toLowerCase();
    if (fecha) {
      for (let i = pilha.length - 1; i >= 0; i--) {
        if (pilha[i].tag === tag) { pilha.length = i; break; }
      }
      continue;
    }
    const attrs = {};
    for (const a of attrsBrutos.matchAll(/([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) {
      attrs[a[1]] = decode(a[2] ?? a[3] ?? "");
    }
    const el = { tag, attrs };
    elementos.push(el);
    const vazias = new Set(["img", "br", "hr", "meta", "link", "input", "source"]);
    if (!autoFecha && !vazias.has(tag)) pilha.push(el);
  }
  return { elementos, textos };
}

const index = ler("index.html");
const { elementos, textos } = analisar(index);

// 1. Pares data-en* não vazios; data-en diferente do texto PT.
let pares = 0;
for (const el of elementos) {
  for (const attr of ["data-en", "data-en-html", "data-en-aria", "data-en-alt"]) {
    if (attr in el.attrs) {
      pares++;
      if (!el.attrs[attr].trim()) falhar(`<${el.tag}> ${attr} vazio`);
    }
  }
  if ("data-en-alt" in el.attrs && !("alt" in el.attrs)) {
    falhar(`<${el.tag}> data-en-alt sem alt PT`);
  }
  if ("data-en-aria" in el.attrs && !("aria-label" in el.attrs)) {
    falhar(`<${el.tag}> data-en-aria sem aria-label PT`);
  }
}
// data-en igual ao PT (texto simples entre > e <)
for (const m of index.matchAll(/data-en="([^"]*)"[^>]*>([^<]*)</g)) {
  const en = decode(m[1]).trim(), pt = decode(m[2]).trim();
  if (en === pt && !IDENTICAS_OK.has(en)) falhar(`data-en igual ao PT: "${en}"`);
}
// O mecanismo precisa aplicar todos os pares (alt já escapou uma vez).
for (const attr of ["data-en", "data-en-html", "data-en-aria", "data-en-alt"]) {
  if (!index.includes(`querySelectorAll("[${attr}]")`)) {
    falhar(`JS não aplica ${attr} na troca de idioma`);
  }
}

// 2. Texto visível PT sem cobertura EN.
for (const { texto, ancestrais } of textos) {
  const tags = ancestrais.map((a) => a.tag);
  if (tags.some((t) => ["script", "style", "pre", "code"].includes(t))) continue;
  const coberto = ancestrais.some((a) => "data-en" in a.attrs || "data-en-html" in a.attrs);
  if (coberto) continue;
  if (ancestrais.some((a) => DINAMICOS_OK.has(a.attrs.id))) continue;
  if (!PT_RE.test(texto)) continue;
  if (TEXTO_OK.some((r) => r.test(texto))) continue;
  falhar(`texto PT sem par EN: "${texto.slice(0, 90)}"`);
}

// 3. aria-label/alt/title/placeholder em PT sem par.
for (const el of elementos) {
  if (ARIA_DINAMICOS_OK.has(el.attrs.id)) continue;
  if (el.attrs["aria-label"] && PT_RE.test(el.attrs["aria-label"]) && !("data-en-aria" in el.attrs)) {
    falhar(`aria-label PT sem data-en-aria: "${el.attrs["aria-label"]}"`);
  }
  if (el.attrs.alt && PT_RE.test(el.attrs.alt) && !("data-en-alt" in el.attrs)) {
    falhar(`alt PT sem data-en-alt: "${el.attrs.alt}"`);
  }
  for (const attr of ["title", "placeholder"]) {
    if (el.attrs[attr] && PT_RE.test(el.attrs[attr]) && !ARIA_DINAMICOS_OK.has(el.attrs.id)) {
      falhar(`${attr} PT sem tradução dinâmica: "${el.attrs[attr]}"`);
    }
  }
}

// 4. Páginas curriculo/resumo PT/EN: lang, estrutura e resíduo PT no EN.
const paresPaginas = [
  ["curriculo.html", "curriculo-en.html"],
  ["resumo.html", "resumo-en.html"],
];
for (const [pt, en] of paresPaginas) {
  const htmlPt = ler(pt), htmlEn = ler(en);
  if (!/<html lang="pt-BR">/.test(htmlPt)) falhar(`${pt}: lang != pt-BR`);
  if (!/<html lang="en">/.test(htmlEn)) falhar(`${en}: lang != en`);
  for (const tag of ["h1", "h2", "h3", "li"]) {
    const a = (htmlPt.match(new RegExp(`<${tag}[\\s>]`, "g")) || []).length;
    const b = (htmlEn.match(new RegExp(`<${tag}[\\s>]`, "g")) || []).length;
    if (a !== b) falhar(`${pt} x ${en}: ${tag} ${a} != ${b}`);
  }
  const { textos: textosEn } = analisar(htmlEn);
  for (const { texto, ancestrais } of textosEn) {
    const tags = ancestrais.map((a) => a.tag);
    if (tags.some((t) => ["script", "style"].includes(t))) continue;
    if (ancestrais.some((a) => (a.attrs.lang || "").startsWith("pt"))) continue; // link "Português"
    if (/linkedin\.com/.test(texto)) continue;
    if (!PT_RE.test(texto)) continue;
    if (/Olímpia|São Paulo|UNESP|Esalq|Eric/.test(texto) && !/\b(de|para|com|que|uma)\b/i.test(texto.replace(/Eric Vinicius Reginaldo Rocha|Olímpia|São Paulo/g, ""))) continue;
    falhar(`${en}: resíduo PT "${texto.slice(0, 90)}"`);
  }
}

if (erros.length) {
  console.error(`teste_i18n: ${erros.length} problema(s)`);
  for (const e of erros) console.error(" - " + e);
  process.exit(1);
}
console.log(`teste_i18n: ok (${pares} pares data-en*, ${textos.length} nós de texto, ${paresPaginas.length} pares de páginas)`);
