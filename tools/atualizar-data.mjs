// Atualiza a data de "Atualizado em / Last updated" do index.html para
// hoje em America/Sao_Paulo, nos dois lugares (hero e rodapé), PT/EN e
// atributo datetime. O workflow .github/workflows/data.yml roda isto a
// cada push na main e commita só se mudar. Idempotente: rodar de novo no
// mesmo dia não altera nada — é isso que evita loop, já que o commit da
// data dispara os workflows outra vez e a segunda execução não gera diff.
// PORTFOLIO_DATA=AAAA-MM-DD força uma data (testes/simulação).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const caminho = join(raiz, "index.html");

const mesesPt = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const mesesEn = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

let iso = process.env.PORTFOLIO_DATA;
if (!iso) {
  // en-CA formata como AAAA-MM-DD; timeZone fixa o dia em São Paulo,
  // independente do fuso do runner (UTC no GitHub Actions).
  iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}
const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
if (!m) {
  console.error(`data inválida: ${iso} (esperado AAAA-MM-DD)`);
  process.exit(1);
}
const [, ano, mes, dia] = m;
const pt = `Atualizado em ${Number(dia)} de ${mesesPt[Number(mes) - 1]} de ${ano}`;
const en = `Last updated ${mesesEn[Number(mes) - 1]} ${Number(dia)}, ${ano}`;

const original = readFileSync(caminho, "utf8");
let novo = original
  .replace(/Atualizado em \d{1,2} de [a-zç]+ de \d{4}/g, pt)
  .replace(/Last updated [A-Z][a-z]+ \d{1,2}, \d{4}/g, en)
  .replace(/(<time datetime=")\d{4}-\d{2}-\d{2}(")/g, `$1${iso}$2`);

if (!novo.includes(pt) || !novo.includes(en) || !novo.includes(`datetime="${iso}"`)) {
  console.error("padrões de data não encontrados no index.html; nada alterado");
  process.exit(1);
}
if (novo === original) {
  console.log(`index.html já está com a data ${iso} (sem mudança)`);
} else {
  writeFileSync(caminho, novo);
  console.log(`index.html atualizado para ${iso} (${pt} / ${en})`);
}
