// 번역 사전 관리
//   node tools/i18n-extract.mjs          → 코드에 있는 모든 한국어 문장을 src/i18n/en.json 에 (원래 순서대로) 정리. 새 문장은 "" 로 추가
//   node tools/i18n-extract.mjs --check  → 번역 빠진 문장이 있으면 목록을 보여 주고 실패(1)
//   node tools/i18n-extract.mjs --todo F → 빠진 문장만 파일 F 에 JSON 으로 저장 (번역 작업용)
//   node tools/i18n-extract.mjs --merge F → 파일 F 의 번역을 사전에 합친다
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform, loadDict } from './i18n.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dictPath = path.join(root, 'src/i18n/en.json');
const args = process.argv.slice(2);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : p.endsWith('.ts') ? [p] : [];
  });
}

const dict = loadDict(dictPath);
if (args[0] === '--merge') {
  const add = JSON.parse(fs.readFileSync(args[1], 'utf8'));
  let n = 0;
  for (const [k, v] of Object.entries(add)) if (v) { dict[k] = v; n++; }
  fs.writeFileSync(dictPath, JSON.stringify(dict, null, 1) + '\n');
  console.log(`merged ${n}`);
  process.exit(0);
}

const files = walk(path.join(root, 'src')).sort();
const ordered = {};
const where = {};
for (const f of files) {
  const rel = path.relative(root, f);
  const { keys } = transform(fs.readFileSync(f, 'utf8'), rel, {});
  for (const { key } of keys) {
    if (!(key in ordered)) { ordered[key] = dict[key] ?? ''; where[key] = rel; }
  }
}
const missing = Object.keys(ordered).filter((k) => !ordered[k]);
const unused = Object.keys(dict).filter((k) => !(k in ordered));

if (args[0] === '--check') {
  if (missing.length) {
    console.log(`번역 없는 문장 ${missing.length}개:`);
    for (const k of missing.slice(0, 50)) console.log(`  [${where[k]}] ${k}`);
    process.exit(1);
  }
  console.log(`OK: ${Object.keys(ordered).length}개 문장 모두 번역됨`);
  process.exit(0);
}
if (args[0] === '--todo') {
  const todo = {};
  for (const k of missing) todo[k] = '';
  fs.writeFileSync(args[1], JSON.stringify(todo, null, 1) + '\n');
  console.log(`${missing.length} missing → ${args[1]}`);
  process.exit(0);
}
fs.mkdirSync(path.dirname(dictPath), { recursive: true });
fs.writeFileSync(dictPath, JSON.stringify(ordered, null, 1) + '\n');
console.log(`${Object.keys(ordered).length} keys, ${missing.length} missing, ${unused.length} unused removed`);
