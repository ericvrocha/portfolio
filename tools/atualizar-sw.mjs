// Deriva a versão do cache do service worker do conteúdo dos arquivos
// precacheados (CORE do sw.js) + páginas principais. Sem bump manual:
// o workflow .github/workflows/sw.yml roda isto a cada push e commita
// o sw.js se a versão mudar. Idempotente: sem mudança de conteúdo,
// não altera nada.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const caminhoSw = join(raiz, "sw.js");
const sw = readFileSync(caminhoSw, "utf8");

const core = [...sw.matchAll(/"\.\/([^"?]+)(?:\?[^"]*)?"/g)].map((m) => m[1]);
const extras = ["acabamento.css", "acabamento.js", "curriculo.html", "curriculo-en.html", "resumo.html", "resumo-en.html"];
const arquivos = [...new Set([...core, ...extras])].filter((f) => f && existsSync(join(raiz, f)));

const hash = createHash("sha256");
// O próprio sw.js (sem a linha CACHE) entra no hash: mudar a lista CORE
// também troca a versão e limpa o cache antigo na ativação.
hash.update(sw.replace(/const CACHE = "[^"]*";/, ""));
for (const f of arquivos.sort()) {
  hash.update(f);
  hash.update(readFileSync(join(raiz, f)));
}
const versao = `portfolio-${hash.digest("hex").slice(0, 12)}`;

const novo = sw.replace(/const CACHE = "[^"]*";/, `const CACHE = "${versao}";`);
if (novo === sw) {
  console.log(`sw.js já está na versão ${versao} (sem mudança)`);
} else {
  writeFileSync(caminhoSw, novo);
  console.log(`sw.js atualizado para ${versao} (${arquivos.length} arquivos no hash)`);
}
