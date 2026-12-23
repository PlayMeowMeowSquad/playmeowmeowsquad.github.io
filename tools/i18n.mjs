// 다국어: 빌드할 때 한국어 문자열을 찾아 '한국어면 원문, 아니면 번역문'으로 바꿔 끼운다.
// - 원본 코드는 그대로 한국어로 쓰고, 번역은 src/i18n/en.json 사전 하나에만 둔다.
// - 사전 키: 문자열(또는 템플릿 문자열)에서 HTML 태그 사이의 한국어 글 덩어리. ${…} 자리는 {0} {1} … 로 적는다.
// - 런타임 언어는 index.html 의 작은 스크립트가 정한다 (window.__ko). 언어를 바꾸면 새로 고침.
import ts from 'typescript';
import fs from 'node:fs';

const HANGUL = /[가-힣ㄱ-ㆎ]/;
const TAG = /<[^<>]*>/g;
const ATTR = /\b(title|placeholder|aria-label|alt)="([^"]*)"/g;

/** 원문(자리표시 {i} 포함)에서 번역할 덩어리들의 위치 */
export function segments(text) {
  const out = [];
  const push = (start, end, raw) => {
    // 자리표시는 문장 안에서 0부터 다시 번호를 매긴다 (키가 앞쪽 HTML 에 따라 흔들리지 않게)
    const globals = [];
    const key = raw.replace(/\{(\d+)\}/g, (m, g) => { globals.push(Number(g)); return `{${globals.length - 1}}`; });
    out.push({ start, end, key, globals });
  };
  const addText = (from, to) => {
    const s = text.slice(from, to);
    if (!HANGUL.test(s)) return;
    const lead = s.length - s.trimStart().length;
    const key = s.trim();
    push(from + lead, from + lead + key.length, key);
  };
  let last = 0;
  for (const m of text.matchAll(TAG)) {
    addText(last, m.index);
    for (const a of m[0].matchAll(ATTR)) {
      if (!HANGUL.test(a[2])) continue;
      const vs = m.index + a.index + a[0].indexOf('"') + 1;
      push(vs, vs + a[2].length, a[2]);
    }
    last = m.index + m[0].length;
  }
  addText(last, text.length);
  return out;
}

function isTypeContext(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isTypeNode(p) && !ts.isExpressionWithTypeArguments(p)) return true;
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p)) return true;
  }
  return false;
}

/** 문자열/템플릿의 정적 부분(raw)과 ${} 식 목록 */
function partsOf(node, sf) {
  const src = sf.text;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    const t = src.slice(node.getStart(sf), node.end);
    return { quote: t[0], texts: [t.slice(1, -1)], exprs: [] };
  }
  // TemplateExpression
  const texts = [];
  const exprs = [];
  const headT = src.slice(node.head.getStart(sf), node.head.end); // `...${
  texts.push(headT.slice(1, -2));
  for (const span of node.templateSpans) {
    exprs.push(span.expression);
    const lt = src.slice(span.literal.getStart(sf), span.literal.end); // }...${  or }...`
    texts.push(ts.isTemplateTail(span.literal) ? lt.slice(1, -1) : lt.slice(1, -2));
  }
  return { quote: '`', texts, exprs };
}

function hasHangulText(node, sf) {
  return partsOf(node, sf).texts.some((t) => HANGUL.test(t));
}

const isLit = (n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n);

/**
 * 파일 하나를 바꾼다.
 * @returns {{ code: string, keys: {key:string, file:string}[], missing: string[] }}
 */
export function transform(code, file, dict) {
  const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const keys = [];
  const missing = [];

  const toTemplateText = (raw, fromQuote) => {
    if (fromQuote === '`') return raw;
    // '…' / "…" 안의 글을 `…` 안으로 옮길 때: 백틱과 ${ 만 이스케이프
    return raw.replace(/(\\*)`/g, (m, bs) => (bs.length % 2 ? m : `${bs}\\\``)).replace(/(\\*)\$\{/g, (m, bs) => (bs.length % 2 ? m : `${bs}\\\${`));
  };

  /** node 범위의 글자에 하위 편집을 적용한 결과 */
  function rewritten(node) {
    const start = node.getStart(sf);
    const edits = [];
    collect(node, edits);
    let out = code.slice(start, node.end);
    for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start - start) + e.text + out.slice(e.end - start);
    return out;
  }

  function genLiteral(node) {
    const { quote, texts, exprs } = partsOf(node, sf);
    const exprTexts = exprs.map((e) => rewritten(e));
    // 원문(한국어): 식만 바꿔 끼운다
    let ko = quote === '`' ? '`' + texts[0] : quote + texts[0];
    for (let i = 0; i < exprTexts.length; i++) ko += '${' + exprTexts[i] + '}' + texts[i + 1];
    ko += quote;
    // 번역문
    const joined = texts.reduce((acc, t, i) => (i ? `${acc}{${i - 1}}${t}` : t), '');
    let en = joined;
    let complete = true;
    for (const sg of segments(joined).sort((a, b) => b.start - a.start)) {
      keys.push({ key: sg.key, file });
      const tr = dict[sg.key];
      if (tr === undefined || tr === null || tr === '') { missing.push(sg.key); complete = false; continue; }
      // 사전의 {0} {1} … 은 그 문장 안에서의 순서 → 전체 템플릿의 번호로 되돌린다
      const back = tr.replace(/\{(\d+)\}/g, (m, i) => (sg.globals[Number(i)] !== undefined ? `{${sg.globals[Number(i)]}}` : m));
      en = en.slice(0, sg.start) + back + en.slice(sg.end);
    }
    if (!complete && dict.__strict) return ko;
    const pieces = en.split(/\{(\d+)\}/);
    let enSrc = '`';
    for (let i = 0; i < pieces.length; i++) {
      if (i % 2 === 0) enSrc += toTemplateText(pieces[i], quote);
      else enSrc += '${' + (exprTexts[Number(pieces[i])] ?? "''") + '}';
    }
    enSrc += '`';
    if (enSrc === ko) return ko;
    return `(__ko ? ${ko} : ${enSrc})`;
  }

  function collect(node, edits) {
    const visit = (n) => {
      if (ts.isTypeNode(n) && !ts.isExpressionWithTypeArguments(n)) return;
      if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return;
      if (ts.isTaggedTemplateExpression(n)) { ts.forEachChild(n, visit); return; }
      // 한국어 키를 가진 객체 속성: 값으로 찾을 때도 번역된 이름을 쓰니 키도 바꾼다 → ['…'] 계산 속성
      if (ts.isPropertyAssignment(n) && ts.isStringLiteral(n.name) && HANGUL.test(n.name.text)) {
        edits.push({ start: n.name.getStart(sf), end: n.name.end, text: `[${genLiteral(n.name)}]` });
        visit(n.initializer);
        return;
      }
      if (isLit(n) && !(n.parent && ts.isTaggedTemplateExpression(n.parent)) && hasHangulText(n, sf) && !isTypeContext(n)) {
        edits.push({ start: n.getStart(sf), end: n.end, text: genLiteral(n) });
        return;
      }
      ts.forEachChild(n, visit);
    };
    if (node === sf) ts.forEachChild(node, visit);
    else visit(node);
  }

  const edits = [];
  collect(sf, edits);
  let out = code;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return { code: out, keys, missing, changed: edits.length > 0 };
}

export function loadDict(path) {
  try { return JSON.parse(fs.readFileSync(path, 'utf8')); } catch { return {}; }
}

/** Vite 플러그인 */
export function i18nPlugin(dictPath, match = /\/src\/.*\.ts$/) {
  let dict = loadDict(dictPath);
  const missingAll = new Set();
  return {
    name: 'catwar-i18n' + (match.source.includes('survivor') ? '-survivor' : ''),
    enforce: 'pre',
    buildStart() { dict = loadDict(dictPath); this.addWatchFile?.(dictPath); },
    handleHotUpdate(ctx) { if (ctx.file.endsWith('en.json')) { dict = loadDict(dictPath); ctx.server.ws.send({ type: 'full-reload' }); return []; } },
    transform(code, id) {
      if (!match.test(id) || id.includes('node_modules')) return null;
      if (!HANGUL.test(code)) return null;
      const r = transform(code, id, dict);
      r.missing.forEach((k) => missingAll.add(k));
      return r.changed ? { code: r.code, map: null } : null;
    },
    buildEnd() {
      if (missingAll.size) this.warn(`[i18n] 번역 없는 문장 ${missingAll.size}개 (영어 화면에서 한국어로 보임). node tools/i18n-extract.mjs 로 확인`);
    },
  };
}
