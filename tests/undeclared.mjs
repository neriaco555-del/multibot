/**
 * בדיקת משתנים לא מוגדרים — תופסת באגים כמו שימוש ב-`sender` מחוץ לבלוק שבו הוא הוגדר.
 * דורש acorn (קיים ב-node_modules של הבוט). מריצים: node tests/undeclared.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const FILES = ['index.js', 'wallet.js', 'partygames.js', 'grouptools.js', 'extras.js', 'social.js', 'smart.js', 'club.js', 'tournament.js'];
const WATCH = new Set(['sender', 'gd', 'text', 'prefix', 'sock', 'remoteJid', 'isGroup', 'isAdmin', 'msg']);

let acorn;
try {
  acorn = await import('acorn');
} catch {
  console.log('⏭️ acorn לא זמין — מדלגים על בדיקת המשתנים');
  process.exit(0);
}

const namesIn = (pat, out = []) => {
  if (!pat) return out;
  if (pat.type === 'Identifier') out.push(pat.name);
  else if (pat.type === 'ObjectPattern') (pat.properties || []).forEach((p) => namesIn(p.value || p.argument, out));
  else if (pat.type === 'ArrayPattern') (pat.elements || []).forEach((e) => namesIn(e, out));
  else if (pat.type === 'AssignmentPattern') namesIn(pat.left, out);
  else if (pat.type === 'RestElement') namesIn(pat.argument, out);
  return out;
};

const declared = (stack) => stack.some((n) => {
  if (['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(n.type)) {
    return (n.params || []).some((p) => namesIn(p).some((x) => WATCH.has(x)));
  }
  if (n.type === 'CatchClause') return namesIn(n.param).some((x) => WATCH.has(x));
  const b = n.body;
  if (Array.isArray(b)) {
    return b.some((s) => s.type === 'VariableDeclaration' &&
      s.declarations.some((d) => namesIn(d.id).some((x) => WATCH.has(x))));
  }
  return false;
});

function scanFile(file) {
  const src = fs.readFileSync(file, 'utf-8');
  let ast;
  try {
    ast = acorn.parse(src, { ecmaVersion: 2023, sourceType: 'module', locations: true });
  } catch (e) {
    return [`${file}: לא ניתן לפרסר (${e.message})`];
  }
  const bad = [];
  const walk = (node, stack, parent, key) => {
    if (!node || typeof node.type !== 'string') return;
    const isScope = /Function|BlockStatement|CatchClause|ForStatement|SwitchCase|StaticBlock/.test(node.type);
    const next = isScope ? [...stack, node] : stack;
    if (node.type === 'Identifier' && WATCH.has(node.name)) {
      const isDecl = parent && (
        (parent.type === 'VariableDeclarator' && key === 'id') ||
        (['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(parent.type) && (parent.params || []).includes(node)) ||
        (parent.type === 'Property' && key === 'key' && !parent.computed) ||
        (parent.type === 'MemberExpression' && key === 'property' && !parent.computed) ||
        (parent.type === 'ObjectPattern')
      );
      if (!isDecl && !declared(next)) bad.push(`${node.name} בשורה ${node.loc.start.line}`);
    }
    for (const k of Object.keys(node)) {
      if (k === 'loc') continue;
      const v = node[k];
      if (Array.isArray(v)) v.forEach((c) => walk(c, next, node, k));
      else if (v && typeof v.type === 'string') walk(v, next, node, k);
    }
  };
  walk(ast, [], null, null);
  return [...new Set(bad)].map((b) => `${file}: ${b}`);
}

let problems = [];
for (const f of FILES) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  problems.push(...scanFile(p));
}

if (problems.length) {
  console.log('❌ שימוש במשתנה שלא הוגדר:');
  for (const p of problems) console.log(`  • ${p}`);
  process.exit(1);
}
console.log('✅ אין שימושים במשתנים לא מוגדרים');
