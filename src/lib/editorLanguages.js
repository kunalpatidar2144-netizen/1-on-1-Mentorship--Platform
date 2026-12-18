export const EDITOR_LANGUAGES = [
  {
    id: 'javascript',
    monacoId: 'javascript',
    label: 'JavaScript',
    fileName: 'main.js',
    extension: '.js',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: true,
    workerLabel: 'javascript / typescript (ts.worker)',
  },
  {
    id: 'typescript',
    monacoId: 'typescript',
    label: 'TypeScript',
    fileName: 'main.ts',
    extension: '.ts',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: true,
    workerLabel: 'typescript (ts.worker)',
  },
  {
    id: 'python',
    monacoId: 'python',
    label: 'Python',
    fileName: 'main.py',
    extension: '.py',
    tabSize: 4,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'java',
    monacoId: 'java',
    label: 'Java',
    fileName: 'Main.java',
    extension: '.java',
    tabSize: 4,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'c',
    monacoId: 'c',
    label: 'C',
    fileName: 'main.c',
    extension: '.c',
    tabSize: 4,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'cpp',
    monacoId: 'cpp',
    label: 'C++',
    fileName: 'main.cpp',
    extension: '.cpp',
    tabSize: 4,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'csharp',
    monacoId: 'csharp',
    label: 'C#',
    fileName: 'Program.cs',
    extension: '.cs',
    tabSize: 4,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'go',
    monacoId: 'go',
    label: 'Go',
    fileName: 'main.go',
    extension: '.go',
    tabSize: 4,
    insertSpaces: false,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'rust',
    monacoId: 'rust',
    label: 'Rust',
    fileName: 'main.rs',
    extension: '.rs',
    tabSize: 4,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'php',
    monacoId: 'php',
    label: 'PHP',
    fileName: 'index.php',
    extension: '.php',
    tabSize: 4,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'ruby',
    monacoId: 'ruby',
    label: 'Ruby',
    fileName: 'main.rb',
    extension: '.rb',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'swift',
    monacoId: 'swift',
    label: 'Swift',
    fileName: 'main.swift',
    extension: '.swift',
    tabSize: 4,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'kotlin',
    monacoId: 'kotlin',
    label: 'Kotlin',
    fileName: 'Main.kt',
    extension: '.kt',
    tabSize: 4,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'sql',
    monacoId: 'sql',
    label: 'SQL',
    fileName: 'query.sql',
    extension: '.sql',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'html',
    monacoId: 'html',
    label: 'HTML',
    fileName: 'index.html',
    extension: '.html',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: true,
    workerLabel: 'html (html.worker)',
  },
  {
    id: 'css',
    monacoId: 'css',
    label: 'CSS',
    fileName: 'styles.css',
    extension: '.css',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: true,
    workerLabel: 'css (css.worker)',
  },
  {
    id: 'json',
    monacoId: 'json',
    label: 'JSON',
    fileName: 'data.json',
    extension: '.json',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: true,
    workerLabel: 'json (json.worker)',
  },
  {
    id: 'xml',
    monacoId: 'xml',
    label: 'XML',
    fileName: 'config.xml',
    extension: '.xml',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'yaml',
    monacoId: 'yaml',
    label: 'YAML',
    fileName: 'config.yaml',
    extension: '.yaml',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'markdown',
    monacoId: 'markdown',
    label: 'Markdown',
    fileName: 'README.md',
    extension: '.md',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'shell',
    monacoId: 'shell',
    label: 'Shell',
    fileName: 'script.sh',
    extension: '.sh',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'powershell',
    monacoId: 'powershell',
    label: 'PowerShell',
    fileName: 'script.ps1',
    extension: '.ps1',
    tabSize: 4,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'r',
    monacoId: 'r',
    label: 'R',
    fileName: 'analysis.r',
    extension: '.r',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'dart',
    monacoId: 'dart',
    label: 'Dart',
    fileName: 'main.dart',
    extension: '.dart',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'scala',
    monacoId: 'scala',
    label: 'Scala',
    fileName: 'Main.scala',
    extension: '.scala',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'lua',
    monacoId: 'lua',
    label: 'Lua',
    fileName: 'script.lua',
    extension: '.lua',
    tabSize: 2,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'perl',
    monacoId: 'perl',
    label: 'Perl',
    fileName: 'script.pl',
    extension: '.pl',
    tabSize: 4,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'objective-c',
    monacoId: 'objective-c',
    label: 'Objective-C',
    fileName: 'main.m',
    extension: '.m',
    tabSize: 4,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
  {
    id: 'fsharp',
    monacoId: 'fsharp',
    label: 'F#',
    fileName: 'Program.fs',
    extension: '.fs',
    tabSize: 4,
    insertSpaces: true,
    hasBuiltInWorker: false,
    workerLabel: null,
  },
];

const LANGUAGE_MAP = new Map(EDITOR_LANGUAGES.map((lang) => [lang.id, lang]));
const LANGUAGE_LABEL_MAP = new Map(
  EDITOR_LANGUAGES.map((lang) => [lang.label.toLowerCase(), lang])
);

export const SUPPORTED_LANGUAGE_IDS = EDITOR_LANGUAGES.map((lang) => lang.id);

export function isSupportedEditorLanguage(languageId) {
  return typeof languageId === 'string' && LANGUAGE_MAP.has(languageId);
}

export function normalizeEditorLanguage(languageId, fallback = 'javascript') {
  if (typeof languageId !== 'string') return fallback;
  const trimmed = languageId.trim().toLowerCase();
  if (LANGUAGE_MAP.has(trimmed)) return trimmed;
  const byLabel = LANGUAGE_LABEL_MAP.get(trimmed);
  if (byLabel) return byLabel.id;
  return fallback;
}

export function getEditorLanguage(languageId) {
  const normalized = normalizeEditorLanguage(languageId, 'javascript');
  return LANGUAGE_MAP.get(normalized) || EDITOR_LANGUAGES[0];
}

export function getEditorLanguageLabel(languageId) {
  return getEditorLanguage(languageId).label;
}

export function getStarterCodeForLanguage(languageId = 'javascript') {
  const lang = getEditorLanguage(languageId);
  switch (lang.id) {
    case 'python':
      return `# 1-on-1 Live Mentorship Session (Python)\n# Both mentor and student can edit this file simultaneously.\n\ndef solve(items):\n    """Starter function for live problem solving."""\n    return [item for item in items]\n\nif __name__ == "__main__":\n    print(solve([1, 2, 3]))\n`;
    case 'javascript':
      return `// 1-on-1 Live Mentorship Session (JavaScript)\n// Both mentor and student can edit this file simultaneously.\n\nfunction solve(items) {\n  return items.map((item) => item);\n}\n\nconsole.log(solve([1, 2, 3]));\n`;
    case 'typescript':
      return `// 1-on-1 Live Mentorship Session (TypeScript)\n// Both mentor and student can edit this file simultaneously.\n\nfunction solve<T>(items: T[]): T[] {\n  return items.map((item) => item);\n}\n\nconsole.log(solve<number>([1, 2, 3]));\n`;
    case 'java':
      return `// 1-on-1 Live Mentorship Session (Java)\n// Both mentor and student can edit this file simultaneously.\n\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println("1-on-1 Live Mentorship Session");\n    }\n}\n`;
    case 'c':
      return `// 1-on-1 Live Mentorship Session (C)\n#include <stdio.h>\n\nint main(void) {\n    printf("1-on-1 Live Mentorship Session\\n");\n    return 0;\n}\n`;
    case 'cpp':
      return `// 1-on-1 Live Mentorship Session (C++)\n#include <iostream>\n#include <vector>\n\nint main() {\n    std::vector<int> items = {1, 2, 3};\n    std::cout << "Items count: " << items.size() << std::endl;\n    return 0;\n}\n`;
    case 'csharp':
      return `// 1-on-1 Live Mentorship Session (C#)\nusing System;\n\nclass Program {\n    static void Main() {\n        Console.WriteLine("1-on-1 Live Mentorship Session");\n    }\n}\n`;
    case 'go':
      return `// 1-on-1 Live Mentorship Session (Go)\npackage main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("1-on-1 Live Mentorship Session")\n}\n`;
    case 'rust':
      return `// 1-on-1 Live Mentorship Session (Rust)\nfn solve(items: &[i32]) -> Vec<i32> {\n    items.to_vec()\n}\n\nfn main() {\n    println!("{:?}", solve(&[1, 2, 3]));\n}\n`;
    case 'php':
      return `<?php\n// 1-on-1 Live Mentorship Session (PHP)\nfunction solve(array $items): array {\n    return $items;\n}\n\nprint_r(solve([1, 2, 3]));\n`;
    case 'ruby':
      return `# 1-on-1 Live Mentorship Session (Ruby)\ndef solve(items)\n  items.map { |item| item }\nend\n\np solve([1, 2, 3])\n`;
    case 'swift':
      return `// 1-on-1 Live Mentorship Session (Swift)\nfunc solve(_ items: [Int]) -> [Int] {\n    return items\n}\n\nprint(solve([1, 2, 3]))\n`;
    case 'kotlin':
      return `// 1-on-1 Live Mentorship Session (Kotlin)\nfun solve(items: List<Int>): List<Int> = items\n\nfun main() {\n    println(solve(listOf(1, 2, 3)))\n}\n`;
    case 'sql':
      return `-- 1-on-1 Live Mentorship Session (SQL)\nSELECT id, title, created_at\nFROM sessions\nORDER BY created_at DESC;\n`;
    case 'html':
      return `<!-- 1-on-1 Live Mentorship Session (HTML) -->\n<!DOCTYPE html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <title>Mentorship Session</title>\n  </head>\n  <body>\n    <h1>Hello, Mentorship Session</h1>\n  </body>\n</html>\n`;
    case 'css':
      return `/* 1-on-1 Live Mentorship Session (CSS) */\n.container {\n  display: grid;\n  gap: 1rem;\n  padding: 1.5rem;\n}\n`;
    case 'json':
      return `{\n  "session": "1-on-1 Live Mentorship",\n  "collaborative": true,\n  "items": [1, 2, 3]\n}\n`;
    case 'xml':
      return `<?xml version="1.0" encoding="UTF-8"?>\n<!-- 1-on-1 Live Mentorship Session (XML) -->\n<session>\n  <collaborative>true</collaborative>\n</session>\n`;
    case 'yaml':
      return `# 1-on-1 Live Mentorship Session (YAML)\nsession:\n  collaborative: true\n  participants:\n    - mentor\n    - student\n`;
    case 'markdown':
      return `# 1-on-1 Live Mentorship Session\n\nBoth mentor and student can edit this Markdown document simultaneously.\n\n- Goal 1: Review problem statement\n- Goal 2: Walk through solution\n`;
    case 'shell':
      return `#!/usr/bin/env bash\n# 1-on-1 Live Mentorship Session (Shell)\n\necho "1-on-1 Live Mentorship Session"\n`;
    case 'powershell':
      return `# 1-on-1 Live Mentorship Session (PowerShell)\nWrite-Output "1-on-1 Live Mentorship Session"\n`;
    case 'r':
      return `# 1-on-1 Live Mentorship Session (R)\nsolve <- function(items) {\n  return(items)\n}\n\nprint(solve(c(1, 2, 3)))\n`;
    case 'dart':
      return `// 1-on-1 Live Mentorship Session (Dart)\nvoid main() {\n  final items = [1, 2, 3];\n  print(items);\n}\n`;
    case 'scala':
      return `// 1-on-1 Live Mentorship Session (Scala)\nobject Main {\n  def main(args: Array[String]): Unit = {\n    println("1-on-1 Live Mentorship Session")\n  }\n}\n`;
    case 'lua':
      return `-- 1-on-1 Live Mentorship Session (Lua)\nlocal function solve(items)\n  return items\nend\n\nprint(#solve({1, 2, 3}))\n`;
    case 'perl':
      return `# 1-on-1 Live Mentorship Session (Perl)\nuse strict;\nuse warnings;\n\nprint "1-on-1 Live Mentorship Session\\n";\n`;
    case 'objective-c':
      return `// 1-on-1 Live Mentorship Session (Objective-C)\n#import <Foundation/Foundation.h>\n\nint main(int argc, const char * argv[]) {\n    @autoreleasepool {\n        NSLog(@"1-on-1 Live Mentorship Session");\n    }\n    return 0;\n}\n`;
    case 'fsharp':
      return `// 1-on-1 Live Mentorship Session (F#)\nlet solve items = items\n\nprintfn "%A" (solve [1; 2; 3])\n`;
    default:
      return `// 1-on-1 Live Mentorship Session (${lang.label})\n`;
  }
}
