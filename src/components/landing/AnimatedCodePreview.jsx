import React, { memo, useEffect, useMemo, useState } from 'react';

const CODE_EXAMPLES = [
  {
    id: 'binary-search-js',
    filename: 'session_room.js',
    languageLabel: 'JavaScript',
    language: 'javascript',
    code: `// Binary Search · 1-on-1 Practice
function binarySearch(nums, target) {
  let left = 0;
  let right = nums.length - 1;

  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return -1;
}`,
  },
  {
    id: 'sorting-py',
    filename: 'sort_scores.py',
    languageLabel: 'Python',
    language: 'python',
    code: `# Sorting · Insertion Sort Walkthrough
def sort_scores(items):
  for i in range(1, len(items)):
    key = items[i]
    j = i - 1
    while j >= 0 and items[j] > key:
      items[j + 1] = items[j]
      j -= 1
    items[j + 1] = key
  return items

print(sort_scores([88, 64, 95, 72]))`,
  },
  {
    id: 'array-ops-js',
    filename: 'array_ops.js',
    languageLabel: 'JavaScript',
    language: 'javascript',
    code: `// Array Operations · Session Metrics
const logs = [
  { topic: "Trees", mins: 45 },
  { topic: "Graphs", mins: 60 },
];

const active = logs
  .filter((x) => x.mins >= 45)
  .map((x) => x.topic + " (" + x.mins + "m)");

const sum = logs.reduce((a, b) => a + b.mins, 0);`,
  },
  {
    id: 'functions-py',
    filename: 'memo_fib.py',
    languageLabel: 'Python',
    language: 'python',
    code: `# Functions · Memoized Fibonacci
def fib(n, m=None):
  if m is None:
    m = {}
  if n <= 1:
    return n
  if n not in m:
    m[n] = fib(n - 1, m) + fib(n - 2, m)
  return m[n]

label = "fib(8) ="
print(label, fib(8))`,
  },
];

const JS_KEYWORDS = new Set([
  'function',
  'let',
  'const',
  'var',
  'while',
  'if',
  'else',
  'return',
  'for',
  'of',
  'in',
  'true',
  'false',
  'null',
  'undefined',
  'new',
]);

const PY_KEYWORDS = new Set([
  'def',
  'return',
  'if',
  'elif',
  'else',
  'while',
  'for',
  'in',
  'and',
  'or',
  'not',
  'is',
  'True',
  'False',
  'None',
]);

const TOKEN_CLASSES = {
  keyword: 'text-[#8B48C7] dark:text-[#C49BFF] font-medium',
  function: 'text-[#315BC5] dark:text-[#82AAFF]',
  string: 'text-[#16845B] dark:text-[#6EE7B7]',
  number: 'text-[#B45309] dark:text-[#FDBA74]',
  variable: 'text-[#374151] dark:text-[#E5E7EB]',
  comment: 'text-[#929292] dark:text-[#8E8E98] italic',
  operator: 'text-[#5651DA] dark:text-[#A5B4FC]',
  punctuation: 'text-[#52525B] dark:text-[#A1A1AA]',
  whitespace: '',
};

const MULTI_CHAR_OPERATORS = [
  '===',
  '!==',
  '<=',
  '>=',
  '==',
  '!=',
  '+=',
  '-=',
  '*=',
  '/=',
  '=>',
  '&&',
  '||',
];

function tokenizeCode(code, language) {
  const tokens = [];
  const keywords = language === 'python' ? PY_KEYWORDS : JS_KEYWORDS;
  let i = 0;
  let prevSignificant = '';

  while (i < code.length) {
    const ch = code[i];

    // 1. Whitespace
    if (/\s/.test(ch)) {
      let end = i + 1;
      while (end < code.length && /\s/.test(code[end])) end += 1;
      tokens.push({ text: code.slice(i, end), type: 'whitespace' });
      i = end;
      continue;
    }

    // 2. Comments
    if (
      (language === 'javascript' && ch === '/' && code[i + 1] === '/') ||
      (language === 'python' && ch === '#')
    ) {
      let end = i;
      while (end < code.length && code[end] !== '\n') end += 1;
      tokens.push({ text: code.slice(i, end), type: 'comment' });
      i = end;
      continue;
    }

    // 3. String literals
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let end = i + 1;
      while (end < code.length && code[end] !== '\n') {
        if (code[end] === '\\') {
          end += 2;
          continue;
        }
        if (code[end] === quote) {
          end += 1;
          break;
        }
        end += 1;
      }
      tokens.push({ text: code.slice(i, end), type: 'string' });
      prevSignificant = 'string';
      i = end;
      continue;
    }

    // 4. Numbers
    if (/\d/.test(ch)) {
      let end = i + 1;
      while (end < code.length && /[\d._]/.test(code[end])) end += 1;
      tokens.push({ text: code.slice(i, end), type: 'number' });
      prevSignificant = 'number';
      i = end;
      continue;
    }

    // 5. Identifiers (Keywords, Functions, Variables)
    if (/[A-Za-z_$]/.test(ch)) {
      let end = i + 1;
      while (end < code.length && /[A-Za-z0-9_$]/.test(code[end])) end += 1;
      const word = code.slice(i, end);

      let type = 'variable';
      if (keywords.has(word)) {
        type = 'keyword';
      } else {
        let lookahead = end;
        while (lookahead < code.length && code[lookahead] === ' ') lookahead += 1;
        if (
          code[lookahead] === '(' ||
          prevSignificant === 'function' ||
          prevSignificant === 'def'
        ) {
          type = 'function';
        }
      }

      tokens.push({ text: word, type });
      prevSignificant = word;
      i = end;
      continue;
    }

    // 6. Operators
    const multiOp = MULTI_CHAR_OPERATORS.find((op) => code.startsWith(op, i));
    if (multiOp) {
      tokens.push({ text: multiOp, type: 'operator' });
      prevSignificant = multiOp;
      i += multiOp.length;
      continue;
    }

    if ('+-*/%<>=!&|:'.includes(ch)) {
      tokens.push({ text: ch, type: 'operator' });
      prevSignificant = ch;
      i += 1;
      continue;
    }

    // 7. Punctuation
    tokens.push({ text: ch, type: 'punctuation' });
    prevSignificant = ch;
    i += 1;
  }

  return tokens;
}

const PRETOKENIZED_EXAMPLES = CODE_EXAMPLES.map((example) => ({
  ...example,
  tokens: tokenizeCode(example.code, example.language),
  length: example.code.length,
}));

function getPrefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const AnimatedCodePreview = memo(function AnimatedCodePreview() {
  const [exampleIndex, setExampleIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(getPrefersReducedMotion);
  const [typedCount, setTypedCount] = useState(() =>
    getPrefersReducedMotion() ? PRETOKENIZED_EXAMPLES[0].length : 0
  );
  const [isFading, setIsFading] = useState(false);

  const currentExample = PRETOKENIZED_EXAMPLES[exampleIndex];

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const handleChange = (event) => {
      const nextReduced = event.matches;
      setReducedMotion(nextReduced);
      if (nextReduced) {
        setIsFading(false);
        setTypedCount(PRETOKENIZED_EXAMPLES[exampleIndex].length);
      } else {
        setTypedCount(0);
      }
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [exampleIndex]);

  useEffect(() => {
    if (reducedMotion) return undefined;

    let timerId;

    if (typedCount < currentExample.length) {
      const nextChar = currentExample.code[typedCount];
      let delay = 28;
      if (nextChar === ' ') delay = 14;
      else if (nextChar === '\n') delay = 75;
      else if (nextChar === ';' || nextChar === ':') delay = 55;

      timerId = window.setTimeout(() => {
        setTypedCount((prev) => Math.min(prev + 1, currentExample.length));
      }, delay);
    } else if (!isFading) {
      // Pause cleanly once full snippet is visible, then fade to next example
      timerId = window.setTimeout(() => {
        setIsFading(true);
      }, 2200);
    } else {
      timerId = window.setTimeout(() => {
        setExampleIndex((prev) => (prev + 1) % PRETOKENIZED_EXAMPLES.length);
        setTypedCount(0);
        setIsFading(false);
      }, 220);
    }

    return () => {
      if (timerId) window.clearTimeout(timerId);
    };
  }, [currentExample.code, currentExample.length, isFading, reducedMotion, typedCount]);

  const renderedTokens = useMemo(() => {
    const limit = reducedMotion ? currentExample.length : typedCount;
    let remaining = limit;
    const nodes = [];

    for (let idx = 0; idx < currentExample.tokens.length && remaining > 0; idx += 1) {
      const token = currentExample.tokens[idx];
      const sliceLen = Math.min(token.text.length, remaining);
      const chunk = token.text.slice(0, sliceLen);
      remaining -= sliceLen;

      if (token.type === 'whitespace') {
        nodes.push(chunk);
      } else {
        nodes.push(
          <span key={idx} className={TOKEN_CLASSES[token.type]}>
            {chunk}
          </span>
        );
      }
    }

    return nodes;
  }, [currentExample.length, currentExample.tokens, reducedMotion, typedCount]);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_18px_42px_rgba(8,8,8,0.06)] dark:shadow-[0_18px_42px_rgba(0,0,0,0.45)]">
      {/* Subtle Pastel Header */}
      <div className="flex items-center justify-between gap-3 border-b border-border bg-gradient-to-r from-[#E9E4FF]/70 via-[#DDF5F6]/70 to-[#F0F5D9]/65 dark:from-[#221E36]/80 dark:via-[#14262A]/80 dark:to-[#1E2414]/80 px-4 py-3 text-xs">
        <span className="min-w-0 truncate font-mono font-medium text-foreground">
          {currentExample.filename} · {currentExample.languageLabel}
        </span>
        <span className="shrink-0 font-medium text-foreground/85">Yjs Synced</span>
      </div>

      {/* Light #FAFAF8 Syntax-Highlighted Code Canvas */}
      <div className="bg-[#FAFAF8] dark:bg-[#141418] px-4 py-4 sm:px-5 sm:py-5">
        <pre
          aria-label={`${currentExample.languageLabel} collaborative code preview`}
          className={`h-[292px] overflow-x-auto overflow-y-hidden font-mono text-[10.5px] sm:text-xs leading-[22px] text-[#374151] dark:text-[#E5E7EB] transition-opacity duration-200 ease-out ${
            isFading ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <code>
            {renderedTokens}
            {!reducedMotion && (
              <span
                aria-hidden="true"
                className="ml-px inline-block h-[14px] w-[2px] translate-y-[2.5px] rounded-xs bg-[#080808] dark:bg-[#F5F5F7] animate-pulse"
              />
            )}
          </code>
        </pre>
      </div>

      {/* Subtle Pastel Footer */}
      <div className="flex items-center justify-between gap-3 border-t border-border bg-gradient-to-r from-[#F0F5D9]/55 via-[#FAFAF8] to-[#DDF5F6]/55 dark:from-[#1E2414]/65 dark:via-[#141418] dark:to-[#14262A]/65 px-4 py-3 text-xs text-muted-foreground">
        <span className="truncate">Mentor · Student (2/2 connected)</span>
        <span className="shrink-0 font-mono tabular-nums font-medium text-foreground">
          WebRTC Active
        </span>
      </div>
    </div>
  );
});
