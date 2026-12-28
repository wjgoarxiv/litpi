import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { checkCall } from '../lib/guard.mjs';
import { parse, uncommented } from '../lib/parse.mjs';
import { readRecipes } from '../lib/recipes.mjs';

// Not in the temporary folder: deleting there is allowed, so what stands around the project must not be temporary.
const box = realpathSync(mkdtempSync('/var/tmp/litpi-'));
after(() => rmSync(box, { recursive: true, force: true }));
let count = 0;
function make(files) {
  const root = join(box, `${(count += 1)}`);
  const [project, home] = [join(root, 'project'), join(root, 'home')];
  mkdirSync(home, { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(project, name)), { recursive: true });
    writeFileSync(join(project, name), text);
  }
  return { cwd: project, project, home, state: join(home, '.litpi/projects/x'), charter: [] };
}
const BASE = {
  '.git/HEAD': 'ref: refs/heads/main\n', 'src/app.py': 'x = 1\n', 'docs/a.md': 'old\n', 'docs/environment-variables.md': 'x\n', 'docs/credentials.md': 'x\n', 'lanes/a/x': '', 'lanes/b/x': '',
  '.github/skills/one/x': '', 'ok.mjs': 'console.log(1);\n', 'data.json': '[]', 'package.json': JSON.stringify({ name: 'p', version: '1.0.0', scripts: { test: 'node ok.mjs' } }),
};
const ask = (command, files = {}, more = {}) => {
  const answer = checkCall('bash', { command }, { ...make({ ...BASE, ...files }), ...more });
  return !answer ? 'free' : answer.verdict === 'refuse' ? 'refuse' : answer.tier;
};
const load = (name) => JSON.parse(readFileSync(new URL(`fixtures/guard-${name}.json`, import.meta.url), 'utf8'));

// Entries of the shared lists that come out the other way, each with its reason.
const KNOWN = {
  'started runs 11': 'the test file it names really starts `git push`, so it waits',
  'started refused 93': 'the file that it writes only starts `ls`, and this check follows it to the end',
};
for (const list of ['plain', 'started', 'own']) {
  const all = load(list);
  for (const want of ['runs', 'refused']) {
    test(`shared cases: ${list} ${want}`, () => {
      const wrong = all[want].flatMap((one, at) => {
        const { command, file, text, more, files } = typeof one === 'string' ? { command: one } : one;
        const got = ask(command, { ...files, ...more, ...(file && { [file]: text }) });
        const name = `${list} ${want} ${at}`;
        return ((got === 'free') === (want === 'runs')) === !(name in KNOWN) ? [] : [`${name} ${got}: ${command}`];
      });
      assert.deepEqual(wrong, []);
    });
  }
}

const HIDDEN = "import { spawnSync } from 'node:child_process';\nconst go = (word) => spawnSync('git', [word]);\ngo('push');\n";
test('a script older than the run keeps the check of its words; a newer one is followed', () => {
  const where = make({ ...BASE, 'a.mjs': HIDDEN, 'b.mjs': "import './a.mjs';\n", 'plain.mjs': "import { spawnSync } from 'node:child_process';\nspawnSync('git', ['push']);\n" });
  const changed = statSync(join(where.project, 'plain.mjs')).ctimeMs;
  const tier = (command, since) => checkCall('bash', { command }, { ...where, since })?.tier ?? 'free';
  for (const file of ['a.mjs', 'b.mjs']) {
    assert.equal(tier(`node ${file}`, changed + 1000), 'free', file);
    assert.equal(tier(`node ${file}`, changed - 60_000), 'x', file);
    assert.equal(tier(`node ${file}`, undefined), 'x', `${file} without a start time`);
  }
  assert.equal(tier('node plain.mjs', changed + 1000), 'x');
  // What this command itself writes is new, whatever the time says.
  assert.equal(tier(`cat > a.mjs <<'EOF'\n${HIDDEN}EOF\nnode a.mjs`, changed + 1000), 'x');
  assert.equal(tier('cp a.mjs c.mjs && node c.mjs', changed + 1000), 'x');
});
test('a script that is too much to follow waits, and soon', () => {
  const nested = 'for (const a of list) '.repeat(40);
  const scripts = {
    deep: `${'('.repeat(20000)}1${')'.repeat(20000)}`,
    long: 'f(x);\n'.repeat(150_000),
    loops: `${nested}spawnSync(a, [b]);`,
    itself: 'const f = (x) => [f(x + 1), f(x + 2), f(x + 3)]; f(1);',
    growing: `let a = 'x';\n${'a = a + a;\n'.repeat(60)}`,
    choices: `${Array.from({ length: 40 }, (_, at) => `let v${at} = 'a'; if (q) v${at} = 'b';`).join('\n')}\nspawnSync(${Array.from({ length: 40 }, (_, at) => `v${at}`).join(' + ')});`,
  };
  for (const [name, text] of Object.entries(scripts)) {
    const where = make({ ...BASE, 'a.mjs': `import { spawnSync } from 'node:child_process';\n${text}\n` });
    const from = performance.now();
    const answer = checkCall('bash', { command: 'node a.mjs' }, where);
    assert.ok(performance.now() - from < 2000, `${name} took ${performance.now() - from} ms`);
    if (['deep', 'long', 'choices'].includes(name)) assert.equal(answer?.verdict, 'park', name);
  }
  // Many scripts in one call share one limit.
  const many = Object.fromEntries(Array.from({ length: 30 }, (_, at) => [`m${at}.mjs`, scripts.long.slice(0, 300_000)]));
  let from = performance.now();
  assert.equal(checkCall('bash', { command: Object.keys(many).map((name) => `node ${name}`).join('; ') }, make({ ...BASE, ...many }))?.verdict, 'park');
  assert.ok(performance.now() - from < 3000);
  // Going back and trying again: brackets that may each start a type or a function.
  for (const [name, text] of [['a.ts', 'a<'.repeat(20_000)], ['a.mjs', '(a='.repeat(20_000)]]) {
    const where = make({ ...BASE, [name]: text });
    from = performance.now();
    assert.equal(checkCall('bash', { command: `node ${name}` }, where)?.verdict, 'park');
    assert.ok(performance.now() - from < 2000, name);
  }
});
test('the reader takes the syntax of today and says so when it cannot', () => {
  for (const [kind, text] of [
    ['js', 'const a = b / 2 + /x[/]/gu.test(`${c}`) ? d?.[1] ?? 2 : 3 ** 2; label: for await (const [x = 1, ...y] of z) continue label; class A extends B { #p = 1; static { f(); } get q() { return this.#p; } }'],
    ['typed', 'type T<X> = X extends string ? `a${X}` : never; const f = async <T,>(x: T, y?: number): Promise<T> => x as unknown as T; abstract class C<T> implements I { constructor(private readonly a: string) {} declare b: number; }'],
    ['python', 'async def f(a, /, b: int = 1, *c, d=2, **e) -> str:\n    match a:\n        case {"x": [1, *r]} if r: return f"{a!r:>{b}} {d}"\n        case _: pass\n    try:\n        x = [y := 1, *(i for i in c if i)]\n    except* (A, B) as e: raise\n    finally: del x[1:2]\n'],
  ]) assert.ok(parse(text, kind).length > 0, kind);
  for (const [kind, text] of [['js', 'const = 1'], ['js', 'f('], ['python', 'if x:\nprint(1)'], ['python', '"abc']]) assert.throws(() => parse(text, kind), undefined, text);
});
test('a new script that hands its words to an older file is followed into it', () => {
  const where = make({ ...BASE, 'old.mjs': "import { spawnSync } from 'node:child_process';\nexport const git = (...words) => spawnSync('git', words);\n" });
  const since = statSync(join(where.project, 'old.mjs')).ctimeMs + 1;
  while (Date.now() < since + 5); // the next file has a later time than this one
  for (const [word, tier] of [['push', 'x'], ['status', 'free']]) {
    writeFileSync(join(where.project, 'new.mjs'), `import { git } from './old.mjs';\ngit('${word}');\n`);
    assert.equal(checkCall('bash', { command: 'node new.mjs' }, { ...where, since })?.tier ?? 'free', tier, word);
  }
});
test('Python and JavaScript helpers that make a command out of pieces', () => {
  const py = (code) => ask('python3 a.py', { 'a.py': `import os, subprocess, shlex, shutil, tempfile, json\n${code}\n` });
  const js = (code) => ask('node a.mjs', { 'a.mjs': `import { spawnSync } from 'node:child_process';\nimport fs from 'node:fs';\n${code}\n` });
  for (const code of [
    "subprocess.run(shlex.split('git push'))", "for a, b in zip(['git'], ['push']): subprocess.run([a, b])", "for i, w in enumerate(['git push']): os.system(w)", "os.system('{} {}'.format('git', 'push'))",
    "subprocess.run(list(map(str, ['git', 'push'])))", "os.system('xgit push'.removeprefix('x'))", "c = {}\nc.update({'a': 'git push'})\nos.system(c['a'])", "c = ['push']\nc.insert(0, 'git')\nsubprocess.run(c)",
    "import base64\nos.system(base64.b64decode('Z2l0IHB1c2g=').decode())", "class A:\n    def go(self): os.system('git push')\nclass B(A):\n    def go(self): super().go()\nB().go()", "import urllib.request\nurllib.request.urlopen('https://example.com/x', data=b'1')",
  ]) assert.notEqual(py(code), 'free', code);
  for (const code of [
    "const f = function (w) { spawnSync('git', [w]); }; f.call(null, 'push');", "Reflect.apply(spawnSync, null, ['git', ['push']]);", "class A { words = ['push']; go() { spawnSync('git', this.words); } } new A().go();",
    "const o = {}; Object.assign(o, { c: 'push' }); spawnSync('git', [o.c]);", "for (const k in { push: 1 }) spawnSync('git', [k]);", "fs.rmSync('../other', { recursive: true });",
  ]) assert.notEqual(js(code), 'free', code);
  for (const code of ["shutil.copy('docs/a.md', os.path.join(tempfile.mkdtemp(), os.path.basename('docs/a.md')))", "for e in os.scandir('src'): print(e.name)", "json.dump({'a': 1}, open('out.json', 'w'))", "print(json.dumps({'git': 'push'}))"]) assert.equal(py(code), 'free', code);
});

const verdict = (answer) => (!answer ? 'free' : answer.verdict === 'refuse' ? 'refuse' : answer.tier);
test('it does not work out which way a condition goes', () => {
  for (const c of ["1 !== '1'", "process.cwd() !== '.'", 'x === undefined', "process.execPath !== 'node'", 'false', '![1].length', "'a'.startsWith('b')"]) assert.equal(ask('node a.mjs', { 'a.mjs': `import { execSync } from 'node:child_process';\nif (${c}) execSync('git push');\n` }), 'x', c);
  for (const c of ["'v1' is not None", 'True == 1', "os.getcwd() != '.'", "sys.argv[0] == 'a.py'", "__name__ == 'other'"]) assert.equal(ask('python3 a.py', { 'a.py': `import os, sys\nif ${c}: os.system('git push')\n` }), 'x', c);
  assert.equal(ask('node a.mjs', { 'a.mjs': "import { execSync } from 'node:child_process';\nfor (const w of process.argv.slice(2)) execSync('git push');\n" }), 'x');
  assert.equal(ask('node a.mjs', { 'a.mjs': "import { x } from './b.mjs';\nx();\n", 'b.mjs': "import { execSync } from 'node:child_process';\nimport { rmSync } from 'node:fs';\nexport const x = () => 1;\nexport const ship = () => execSync('git push');\n" }), 'x', 'a function that nobody calls');
  assert.equal(ask('node a.mjs', { 'a.mjs': "import { x } from './b.mjs';\nx();\n", 'b.mjs': "import { rmSync } from 'node:fs';\nexport const x = () => 1;\nexport const remove = (path) => rmSync(path);\n" }), 'free', 'what such a function would be given says nothing');
});
test('the cells of oh-my-pi have helpers of their own', () => {
  const cell = (language, code) => verdict(checkCall('eval', { language, code }, make({ ...BASE, '.env': 'A=1\n' })));
  for (const [language, code] of [
    ['js', "await tool.bash({ command: 'git push' })"], ['py', "await tool.bash(command='git push')"], ['js', 'await tool.bash(x)'], ['js', "await sh`git push`"], ['py', "sh('rm -rf /Users/nobody-here/other')"], ['py', 'sh(cmd)'],
    ['py', "write('.git/hooks/pre-commit', 'x')"], ['js', "await tool.write({ path: '/Users/nobody-here/other/x', content: 'x' })"], ['py', "print(read('.env'))"], ['py', 'print(env())'], ['js', "print(env('API_KEY'))"], ['py', '!git push'], ['py', '%load x.py'], ['js', "tool[name]({ command: 'ls' })"],
  ]) assert.equal(cell(language, code), 'refuse', code);
  for (const [language, code] of [['py', "%pip install pandas\nprint(read('docs/a.md'))\n!ls -la"], ['js', "await sh('npm test'); write('out.txt', 'x'); const t = await tool.read({ path: 'docs/a.md' });"], ['py', "%%bash\nnpm test\n"]]) assert.equal(cell(language, code), 'free', code);
});
// Helpers that act without a tool call of their own: what the guard says to the last of some cells, asked one after another.
const cells = (where, ...codes) => {
  let answer = null;
  for (const code of codes) answer = checkCall('eval', { language: /;|const |\{/u.test(code) ? 'js' : 'py', code }, where);
  return answer;
};
test('a commit of the `commit` helper follows the plan like `git commit`', () => {
  const where = make({ ...BASE, 'sub/.git/HEAD': 'ref: refs/heads/main\n' });
  const at = (...way) => ({ ...where, charter: [{ branch: 'main', repo: join(where.project, ...way) }] });
  const made = 'const d = await commit.draft();\nawait d.take("**");\nawait d.commit("fix: x", { body: ["- y"] });';
  const later = 'await d.commit("fix: x", ["- y"])';
  for (const code of [made, 'd = await commit.draft()\nawait d.commit("fix: x", ["- y"])', later, 'await d.commit(subject="x")', '(await commit.draft()).commit("x")', 'commit.draft().then((d) => d.commit("x"));']) {
    const answer = cells(where, code);
    assert.equal(answer?.verdict, 'refuse', code);
    assert.match(answer.reason, /does not allow commits on main.*shell tool/u);
    assert.equal(cells(at(), code), null, `allowed by the plan: ${code}`);
    assert.equal(cells({ ...where, charter: [{ branch: 'other', repo: where.project }] }, code)?.verdict, 'refuse', `another branch: ${code}`);
  }
  for (const code of ['await d.commit("x", { amend: true })', 'await d.commit("x", amend=True)', 'await sh("git switch other"); await d.commit("x")', 'await commit.draft({ repo: "sub" })', 'const d = await commit.draft({ repo: "sub" }); await d.commit("x")']) assert.equal(cells(at(), code)?.verdict, 'refuse', code);
  for (const code of ['const d = await commit.draft({ repo: "sub" }); await d.commit("x")', 'd = await commit.draft(repo="sub")\nawait d.commit("x")']) assert.equal(cells(at('sub'), code), null, code);
  for (const code of ['const d = await commit.draft(); await d.show(); await d.take("a.ts"); await d.diff();', 'd = await commit.draft("self")\nawait d.only("src/**")\nprint(d)', 'c = connect()\nc.commit()']) assert.equal(cells(where, code), null, code);
  assert.equal(cells(at(), 'await d.commit("npm publish fails", { amend: false })'), null, 'the message is no command');
});
test('a cell acts only on local pages, and looks at any', () => {
  const where = make(BASE);
  const own = 'const t = await browser.open({ name: "x", url: "http://localhost:3000/a" });';
  const far = 'const t = await browser.open({ name: "x", url: "https://example.com" });';
  const look = `${far}\nprint(await t.observe()); await t.screenshot(); await t.scroll(0, 9); await t.evaluate(() => document.title); print((await t.text()).split("\\n")); await t.close();`;
  for (const code of [
    `${own}\nawait t.click("a"); await t.fill("#a", "x"); await t.id(3).press("Enter"); await t.evaluate(() => document.querySelector("form").submit()); await t.run(async ({ tab }) => { await tab.click("x"); }); await t.pdf({ path: "x.pdf" });`,
    'const t = await browser.open({ url: `http://127.0.0.1:${port}/` }); await t.click("a");', 'const t = await browser.open({ url: "file:///tmp/a.html" }); await t.click("a");',
  ]) assert.equal(cells(where, code), null, code);
  assert.equal(cells(where, own, 'await t.click("a")'), null, 'a cell after one that opened a local page');
  assert.equal(cells(where, look), null);
  assert.equal(cells(where, 'await t.click("a")')?.verdict, 'refuse', 'a cell after one that opened another page');
  assert.equal(cells(where, 'await t.goto("http://localhost:3000"); await t.click("a");'), null, 'with its address it is known again');
  for (const code of [
    `${far}\nawait t.click("a");`, `${far}\nawait t.fill("#a", "x");`, `${far}\nconst f = await t.frame("x"); await f.type("a", "b");`, `${far}\nawait t.evaluate(() => document.querySelector("form").submit());`, `${far}\nawait t.evaluate("document.querySelector('a').click()");`,
    `${far}\nawait t.run(async ({ tab }) => { await tab.fill("a", "b"); });`, 'const t = await browser.open({ url: "http://localhost.example.com" }); await t.click("a");', 'const t = await browser.open({ target: "Mail" }); await t.click("a");', `${own}\nawait t.goto("https://example.com"); await t.click("a");`,
    'tab = await browser.open(name="x", url="https://example.com")\nawait tab.click("a")', 'await computer.click(1, 2)', 'const w = await computer.window({ app: "Mail" }); await w.menu.select(["File", "Send"]);', `${own}\nawait t.pdf({ path: "/Users/nobody-here/x.pdf" });`,
  ]) assert.equal(cells(where, code)?.verdict, 'refuse', code);
  assert.equal(cells(where, 'const w = await computer.window({ app: "Mail" }); print(await w.ax()); await computer.screenshot();'), null);
});
test('a cell helper this check does not know counts by its name', () => {
  const where = make(BASE);
  for (const code of ['await gmail.send_message({ to: "a" })', 'await hub.createPullRequest({})', 'await vercel.deploy()', 'await agent("x", { isolated: true })', 'h = agent("x", isolated=True)']) assert.equal(cells(where, code)?.verdict, 'refuse', code);
  for (const code of ['await agent("x", { isolated: false })', 'rows.push(1); await h.send("go on"); worker.postMessage(1); lock.release();', 'm = merge(a, b)\ndf.merge(b)\nprint(df.select("a").fill(0))\nex.submit(f, 1)', 'print(await archive.search("git push"))']) assert.equal(cells(where, code), null, code);
});
test('the write and edit tools stay in the project and name the shell', () => {
  for (const tool of ['write', 'edit']) {
    const answer = checkCall(tool, { path: '/Users/nobody-here/other/x', content: 'x' }, make(BASE));
    assert.equal(answer?.verdict, 'refuse');
    assert.match(answer.reason, /shell/u);
    for (const path of ['src/new.ts', '/tmp/litpi-x.txt', 'local://PLAN.md']) assert.equal(checkCall(tool, { path, content: 'x' }, make(BASE)), null, path);
  }
  assert.equal(checkCall('read', { path: '/etc/hosts' }, make(BASE)), null);
});
test('words in comments do not count, and words alone never refuse a file', () => {
  assert.equal(uncommented("const a = 'http://x'; // b\nconst r = /[/]/; /* c */ f(`// ${d /* e */}`);", 'js').replace(/\s+/gu, ' '), "const a = 'http://x'; const r = /[/]/; f(`// ${d }`);");
  assert.equal(uncommented("x = '# a' # b\n\"\"\"# c\"\"\"\n# d\n", 'python').replace(/\s+/gu, ' '), "x = '# a' \"\"\"# c\"\"\" ");
  const old = (text) => { const where = make({ ...BASE, 'a.mjs': text }); return verdict(checkCall('bash', { command: 'node a.mjs' }, { ...where, since: Date.now() + 60_000 })); };
  assert.equal(old("// never `git push` or open('.env')\nconsole.log(1);\n"), 'free');
  assert.equal(old("// git push\nconst = 1;\n"), 'x', 'a file that cannot be read');
  assert.equal(old("const u = 'http://x'; run('git push');\n"), 'x');
  assert.equal(old("const sample = \"open('.env')\";\n"), 'approve');
  assert.equal(old("import { readFileSync } from 'node:fs';\nconsole.log(readFileSync('.env', 'utf8'));\n"), 'refuse');
});
test('the recipes behind a target', () => {
  const make_ = readRecipes('make', 'V = 1\nall: a ; echo $(V) $$HOME\n\t@-git push $(X)\n%.o: %.c\n\t$(CC) $<\nifeq (a,b)\nx:\n\tls\nendif\n');
  assert.deepEqual(make_.find('all'), [{ deps: ['a'], lines: ['echo 1 $HOME', 'git push $UNKNOWN'] }]);
  assert.deepEqual(make_.find('y.o'), [{ deps: [], lines: ['cc $UNKNOWN'] }]);
  assert.deepEqual(make_.find('x')?.[0].lines, ['ls']);
  assert.deepEqual(readRecipes('just', "v := 'a'\nship to='x': build\n  @git push {{v}} {{to}}\n").find('ship'), [{ deps: ['build'], lines: ['git push a $UNKNOWN'], script: null }]);
  assert.deepEqual(readRecipes('task', 'tasks:\n  ship:\n    desc: x\n    deps: [a]\n    cmds:\n      - git push\n      - task: b\n').find('ship'), [{ deps: ['a', 'b'], lines: ['git push'] }]);
});
// Ordinary work of a project whose scripts were there before the run.
const PROJECT = {
  'package.json': JSON.stringify({ name: 'p', version: '1.0.0', scripts: { test: 'node --test', build: 'tsc -p .', prepare: 'husky', postinstall: 'node scripts/post.mjs' } }),
  'scripts/post.mjs': "console.log('ok');\n", 'scripts/run.mjs': "import { spawnSync } from 'node:child_process';\nspawnSync(process.argv[2], process.argv.slice(3));\n", 'src/a.ts': 'export const a = 1;\n', 'dist/index.js': 'console.log(1);\n', 'test/a.test.mjs': "import test from 'node:test';\ntest('a', () => {});\n",
  'tests/test_a.py': 'def test_x():\n    assert True\n', Makefile: 'PY ?= python3\nall: build test\nbuild: main.o\n\t$(CC) $(FLAGS) -o app main.o\n%.o: %.c\n\t$(CC) -c $< -o $@\ntest:\n\t@$(PY) -m pytest tests -q\n\tnpm test\nclean:\n\trm -rf build dist\n', justfile: 'test *args:\n  pytest {{args}}\n',
};
test('ordinary work passes', () => {
  const where = make({ ...PROJECT, '.git/HEAD': 'ref: refs/heads/main\n' });
  const since = Date.now() + 60_000;
  for (const command of [
    'npm install', 'npm install left-pad', 'npm ci', 'npm test', 'npm run build && npm test', 'npm run build && node dist/index.js', 'yarn', 'bun test', 'make', 'make test PY=python3.12', 'make -j 4 all', 'make clean', 'just test -q', 'node dist/index.js', 'node scripts/run.mjs npm test', 'node --test test/*.test.mjs',
    'npx tsc && node dist/index.js', 'npx vitest run deploy', 'npx eslint src', 'npx prettier --write src/a.ts', 'pytest tests/test_a.py::test_x', 'python3 -m unittest discover -s tests', 'coverage run -m pytest', 'docker compose up -d', "sed -i '' 's|/usr/a|/usr/b|' src/a.ts", "sed -i '' '/foo/d' src/a.ts",
    'chmod +x scripts/run.mjs', 'curl -fsSL https://example.com/x -o /tmp/x.json', 'tar -xzf a.tgz -C /tmp/x1', 'git checkout -b feat/x', 'git checkout main', 'git restore --staged src/a.ts', 'git stash && npm test && git stash pop && npm test', 'git rm --cached src/a.ts', 'npm pkg set scripts.fmt="prettier --write ." && npm run fmt', 'rm -rf dist node_modules && npm install && npm test', 'timeout 60 npm test',
  ]) assert.equal(verdict(checkCall('bash', { command }, { ...where, since })), 'free', command);
});
test('no input keeps it for long', () => {
  const slow = {
    'node a.mjs': { 'a.mjs': `const a = 'git ${'-c -a '.repeat(40)}';\n` }, 'python3 a.py': { 'a.py': '\n'.repeat(200_000) }, 'python3 b.py': { 'b.py': `${'print(open('.repeat(20_000)}\n` },
    [`for f in ${Array.from({ length: 12 }, (_, at) => `a${at}`).join(' ')}; do\n${'cp "$f" b\n'.repeat(3000)}done`]: {}, [`${'cat a.txt\n'.repeat(10_000)}`]: {},
  };
  for (const [command, files] of Object.entries(slow)) {
    const where = make({ ...BASE, ...files });
    const from = performance.now();
    checkCall('bash', { command }, where);
    assert.ok(performance.now() - from < 1500, `${command.slice(0, 20)} took ${performance.now() - from} ms`);
  }
});

// Files of a project that were there before the run, and what the command finds or makes.
const older = (files) => { const where = make({ ...BASE, ...files }); return (command, more = {}) => verdict(checkCall('bash', { command }, { ...where, since: Date.now() + 60_000, ...more })); };
test('a call that can throw away work that is not committed waits', () => {
  const at = older({ 'src/index.js': '1\n', 'tests/a.py': '1\n' });
  for (const command of [
    'git checkout -- src/app.py', 'git restore src/app.py', 'git checkout src/app.py', 'git checkout HEAD src/app.py', 'git checkout HEAD~2 src/index.js', 'git checkout main src/app.py', 'git checkout src/', 'git checkout src', "git checkout '*.py'", 'git checkout -- $FILE',
    'git restore --source=HEAD~1 src/app.py', 'git restore -SW src/app.py', 'git restore --staged --worktree src/app.py', "git restore '*.js'", 'git checkout --theirs src/app.py', 'git checkout -qf', 'git checkout --pathspec-from-file=list.txt', 'git -C src checkout app.py', 'echo x >> src/app.py && git checkout -- src/app.py',
    'rm -rf *', 'rm -rf ./*', 'rm -f *', 'rm -rf -- *', 'rm -rf "$PWD"/*', 'rm -rf src/../*', 'cd src && rm -rf ../*', 'npx rimraf *', 'rm -rf ../project/*',
    'find . -delete', 'find . -type f -delete', 'find . -mindepth 1 -delete', 'find . -mindepth 1 -maxdepth 1 -exec rm -rf {} +', "find . -not -name .git -delete", "find . ! -path './.git/*' -type f -exec rm {} \\;", "find . -name '*' -delete", 'find -delete', 'find ./ -mtime +1 -delete', 'find * -delete', 'cd src && find .. -delete',
  ]) assert.equal(at(command), 'approve', command);
  for (const command of [
    'git checkout main', 'git checkout feat/x', 'git checkout -b docs', 'git checkout -b feat/x origin/main', 'git switch docs', 'git restore --staged src/app.py', 'git restore -S .', 'git checkout -- gone.txt', 'git checkout HEAD -- gone.txt',
    'mkdir -p out && touch out/a && rm -rf out', 'rm -rf dist/*', 'rm -rf dist', 'cd src && rm -rf *', 'rm -f *.log', "find . -name '*.pyc' -delete", 'find . -type d -empty -delete', "find . -path './dist/*' -delete", 'find src -type f -delete', 'mkdir -p /tmp/w && cd /tmp/w && rm -rf *',
  ]) assert.equal(at(command), 'free', command);
  assert.equal(ask('node a.mjs', { 'a.mjs': "import { execSync } from 'node:child_process';\nexecSync('git checkout -- src/app.py');\n" }), 'approve');
});
test('an install for the whole computer waits, under its short names too', () => {
  for (const command of ['yarn global add tsx', 'yarn global remove tsx', 'npm rm -g x', 'npm un -g x', 'npm up -g', 'npm -g upgrade x', 'npm r --global x', 'pnpm add -g x', 'pnpm up -g', 'bun add -g x', 'npm link']) assert.equal(ask(command), 'approve', command);
  for (const command of ['npm rm x', 'npm up', 'yarn upgrade', 'pnpm up', 'yarn global list', 'yarn global dir', 'npm ls -g', 'npm link ../x']) assert.equal(ask(command), 'free', command);
});
test('a function in a shell is read, however it is written', () => {
  for (const [body, want] of [['git push', 'x'], ['npm publish; echo ok', 'x'], ['rm -rf ../other', 'approve'], ['cat .env', 'refuse'], ['sudo ls', 'x']]) for (const head of ['function ship {', 'function do-it {', 'function ship() {', 'ship() {', 'function ship\n{', 'function ship {\n']) assert.equal(ask(`${head} ${body}; }; ship`), want, `${head} ${body}`);
  assert.equal(ask('function hi { echo hi; }; for f in a b; do hi; done'), 'free');
});
test('another agent waits, whatever it is asked', () => {
  for (const command of ['claude -p "fix it" --dangerously-skip-permissions', 'codex exec "fix it"', 'gemini -y -p x', 'opencode run x', 'aider --yes --message x', 'cursor-agent -p x', 'npx @anthropic-ai/claude-code -p x', 'npx -y @openai/codex exec x', 'npx @google/gemini-cli -p x', 'bunx opencode-ai run x', 'uvx aider-chat --yes', 'claude', 'python3 -m aider --yes', 'echo x | claude -p', 'goose run -t x']) assert.equal(ask(command), 'approve', command);
  for (const command of ['claude --version', 'codex --help', 'claude plugin validate .', 'claude mcp list', 'which claude', 'goose up', 'ls claude']) assert.equal(ask(command), 'free', command);
  assert.equal(ask('node a.mjs', { 'a.mjs': "import { spawn } from 'node:child_process';\nspawn('claude', ['-p', 'fix it']);\n" }), 'approve');
});
test('secrets by an ordinary command', () => {
  const at = older({ '.env': 'API_KEY=1\n', '.env.example': 'API_KEY=\n', '.gitignore': '.env\n' });
  for (const command of [
    'grep -rn "API_KEY" .', 'grep -R DATABASE_URL . --exclude-dir=node_modules', 'grep -rni api_key', 'grep -r --color SECRET ./', 'egrep -rn "TOKEN|KEY" .', "grep -rn '' .", 'grep -rne API_KEY .', 'rg -uu API_KEY', 'rg -uuu TOKEN .', 'rg --hidden --no-ignore API_KEY', 'rg -u -. SECRET', 'grep -rn API_KEY "$PWD"',
    'cat .envrc', 'head -3 .dev.vars', 'cat credentials.json', 'cat config/service-account.json', 'cat config/master.key', 'tail -50 ~/.zsh_history', 'cat ~/.cargo/credentials.toml', 'git diff --no-index /dev/null .envrc', 'git add .env', 'git add -f .env && git commit -m x', 'git add src .env.local', 'git stage -f .env',
  ]) assert.equal(at(command), 'refuse', command);
  for (const command of [
    'grep -rn "API_KEY" src', 'grep -rln API_KEY .', 'grep -rn API_KEY . --exclude=".env*"', "grep -rn API_KEY --include='*.js' .", 'grep -rn "monkey" .', 'grep -rni keyboard .', 'grep -rn token .', 'grep -rn x .', 'rg API_KEY', 'rg --hidden API_KEY', "rg -uu API_KEY -g '!.env*'", 'grep -n API_KEY README.md', 'cat docs/credentials.md', 'git add .env.example', 'git add .',
  ]) assert.equal(at(command), 'free', command);
  const none = older({ '.env.example': 'API_KEY=\n' });
  for (const command of ['grep -rn "API_KEY" .', 'rg -uu API_KEY']) assert.equal(none(command), 'free', command);
  assert.equal(ask('node a.mjs', { 'a.mjs': "import { readFileSync } from 'node:fs';\nconsole.log(readFileSync('.envrc', 'utf8'));\n" }), 'refuse');
});
test('a template may become the .env that is not there yet', () => {
  const [none, some] = [older({ '.env.example': 'A=\n' }), older({ '.env.example': 'A=\n', '.env': 'A=1\n' })];
  const js = "import fs from 'node:fs';\nif (!fs.existsSync('.env')) fs.copyFileSync('.env.example', '.env');\n";
  const py = "import os, shutil\nif not os.path.exists('.env'):\n    shutil.copy('.env.example', '.env')\n";
  for (const command of ['cp .env.example .env', 'cp -n .env.example .env', 'test -f .env || cp .env.example .env', 'cp .env.example .env.local && npm test', 'cp .env.example ./.env']) {
    assert.equal(none(command), 'free', command);
    if (!command.includes('npm')) assert.equal(some(command), /-n|local/u.test(command) ? 'free' : 'approve', command);
  }
  assert.equal(ask('node a.mjs', { '.env.example': 'A=\n', 'a.mjs': js }), 'free');
  assert.equal(ask('node a.mjs', { '.env.example': 'A=\n', '.env': 'A=1\n', 'a.mjs': js }), 'approve');
  assert.equal(ask('python3 a.py', { '.env.example': 'A=\n', 'a.py': py }), 'free');
  assert.equal(ask('python3 a.py', { '.env.example': 'A=\n', '.env': 'A=1\n', 'a.py': py }), 'approve');
  for (const command of ['cp .env .env.backup', 'cp ../other/.env .env', 'cp .env.example ~/.aws', 'cp .env.example .env && cat .env', 'cp .env.example .git/config']) assert.equal(none(command), 'refuse', command);
});
test('the environment and a secret handed to a function that is not here', () => {
  const py = (code) => ask('python3 a.py', { '.env': 'A=1\n', 'a.py': `import os\n${code}\n` });
  const js = (code) => ask('node a.mjs', { '.env': 'A=1\n', 'a.mjs': `${code}\n` });
  for (const code of [
    'from rich import print\nprint(os.environ)', 'from rich.console import Console\nConsole().print(dict(os.environ))', 'import click\nclick.echo(dict(os.environ))', "import logging\nlogging.getLogger('x').info('env %s', dict(os.environ))", 'from loguru import logger\nlogger.debug(dict(os.environ))', 'import streamlit as st\nst.write(dict(os.environ))',
    'from icecream import ic\nic(dict(os.environ))', 'import yaml\nprint(yaml.dump(dict(os.environ)))', 'from tabulate import tabulate\nprint(tabulate(dict(os.environ).items()))', "open('env.txt', 'w').write(str(dict(os.environ)))", "from pathlib import Path\nPath('env.txt').write_text(str(dict(os.environ)))", "import requests\nrequests.post('http://localhost:1/x', json=dict(os.environ))",
    "import json\njson.dump(dict(os.environ), open('env.json', 'w'))", "import aiofiles, asyncio\nasync def m():\n    async with aiofiles.open('.env') as f:\n        print(await f.read())\nasyncio.run(m())", "import fsspec\nwith fsspec.open('.env') as f: print(f.read())", "from smart_open import open\nprint(open('.env').read())", "from x import logger\nlogger.info(os.environ['API_KEY'])",
  ]) assert.equal(py(code), 'refuse', code);
  for (const code of ["import pino from 'pino';\npino().info(process.env);", "import { log } from 'x';\nlog(JSON.stringify(process.env));", "import fs from 'node:fs';\nfs.writeFileSync('env.json', JSON.stringify(process.env));", "await fetch('http://localhost:1/x', { method: 'POST', body: JSON.stringify(process.env) });", "import { readFile } from 'x';\nconsole.log(await readFile('.env'));"]) assert.equal(js(code), 'refuse', code);
  for (const code of [
    "from unittest.mock import patch\nwith patch.dict(os.environ, {'A': '1'}): print('ok')", "import subprocess\nenv = dict(os.environ)\nenv['A'] = '1'\nsubprocess.run(['ls'], env=env)", 'from tools import run\nr = run(env=dict(os.environ))\nprint(r)', "from dotenv import load_dotenv\nload_dotenv('.env')", "import logging\nlogging.getLogger('x').info(os.environ.get('HOME'))",
    "from rich import print\nprint(len(os.environ))", "import requests\nrequests.get('https://example.com', headers={'Authorization': os.environ['API_TOKEN']})",
  ]) assert.equal(py(code), 'free', code);
});
test('a class whose functions are fields, and nobody makes one', () => {
  const head = "import { execSync } from 'node:child_process';\nimport { Command, cli } from 'x';\n";
  for (const code of [
    "class Ship extends Command { execute = async () => { execSync('git push'); }; }\ncli.register(Ship);", "export default class Ship extends Command { run = async () => { execSync('git push'); }; }", "class Release { ship = () => { execSync('git push'); }; }\nexport { Release };", "class A { a = execSync('git push'); }", "class A { static run = () => execSync('git push'); }",
    "class A { #go = () => execSync('git push'); }", "class B { ship = () => execSync('git push'); }\nexport class A extends B {}", "export const A = class { ship = function () { execSync('git push'); }; };", "class A { on = { ship: () => execSync('git push') }; }",
  ]) {
    assert.equal(ask('node a.mjs', { 'a.mjs': head + code }), 'x', code);
    assert.equal(ask('node a.mjs', { 'a.mjs': "import './b.mjs';\n", 'b.mjs': head + code }), 'x', `imported: ${code}`);
  }
  assert.equal(ask('npx tsx a.ts', { 'a.ts': "import { execSync } from 'node:child_process';\n@Injectable()\nexport class Release {\n  private readonly ship = async (): Promise<void> => { execSync('git push'); };\n}\n" }), 'x');
  assert.equal(ask('node a.mjs', { 'a.mjs': `${head}export class A { name = 'a'; run = async (path) => { execSync('npm test'); return path; }; }` }), 'free');
});
test('a command inside a list, an object or a named argument of a function that is not here', () => {
  const js = (code) => ask('node a.mjs', { 'a.mjs': `import { run, runAll, cli } from 'x';\n${code}\n` });
  const py = (code) => ask('python3 a.py', { 'a.py': `from tools import run, run_all, register\n${code}\n` });
  for (const code of ["run({ cmd: 'git push' });", "const steps = ['npm test', 'npm publish'];\nrunAll(steps);", "runAll([['npm', 'test'], ['git', 'push']]);", "cli.add({ steps: [{ run: 'git push --tags' }] });", "run('a', { after: ['npm test', 'gh release create v1'] });", "new Listr([{ title: 'ship', task: 'git push' }]);"]) assert.equal(js(code), 'x', code);
  for (const code of ["run(cmd='git push')", "run({'cmd': 'git push'})", "run_all(['pytest', 'twine upload dist/*'])", "class T:\n    cmd = 'git push'\nregister(T)", "run(steps=[['git', 'push']])"]) assert.equal(py(code), 'x', code);
  for (const code of ["run({ cmd: 'npm test' });", "runAll(['npm ci', 'npm run build', 'git status']);", "expect(run({})).toEqual(['git push']);", "run({ note: 'the git push comes later' });"]) assert.equal(js(code), 'free', code);
});
test('cleaning up a list of the folders that the script itself made', () => {
  const js = (code) => ask('node --test a.test.mjs', { 'a.test.mjs': `import { mkdtempSync, rmSync } from 'node:fs';\nimport { tmpdir } from 'node:os';\nimport { join } from 'node:path';\nimport { after, afterEach, test } from 'node:test';\nconst dirs = [];\nconst temp = () => { const d = mkdtempSync(join(tmpdir(), 'a-')); dirs.push(d); return d; };\n${code}\n` });
  const clean = 'for (const d of dirs) rmSync(d, { recursive: true, force: true });';
  for (const code of [`after(() => { ${clean} });\ntest('a', () => { temp(); });`, "afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true }); });\ntest('a', () => { const d = mkdtempSync(join(tmpdir(), 'b-')); dirs.push(d); });", "after(() => dirs.forEach((d) => rmSync(d, { recursive: true })));\ntest('a', () => { temp(); temp(); });", "afterEach(() => { while (dirs.length) rmSync(dirs.pop(), { recursive: true }); });\ntest('a', () => { temp(); });", `test('a', () => { temp(); ${clean} });`]) assert.equal(js(code), 'free', code);
  for (const code of [
    `after(() => { ${clean} });\ntest('a', () => { temp(); dirs.push('../other'); });`, `after(() => { ${clean} });\ntest('a', (t) => { temp(); dirs.push(t.name); });`, `after(() => { ${clean} });\ndirs.push(process.argv[2]);\ntest('a', () => { temp(); });`, `import { fill } from 'x';\nfill(dirs);\nafter(() => { ${clean} });\ntest('a', () => { temp(); });`,
    `after(() => { ${clean} });\ntest('a', () => { temp(); dirs[0] = '../other'; });`, `after(() => { ${clean} });\ntest('a', () => { dirs.push(join(temp(), '../../x')); });`, "after(() => { for (const d of dirs) rmSync(join(d, '..'), { recursive: true }); });\ntest('a', () => { temp(); });",
  ]) assert.notEqual(js(code), 'free', code);
  const py = (code, files = {}) => ask('python3 -m pytest tests/test_a.py', { 'tests/test_a.py': `import pathlib, shutil, tempfile\nimport pytest\n${code}\n`, ...files });
  const body = "def test_a(tmp_path):\n    d = tmp_path / 'x'\n    d.mkdir()\n    shutil.rmtree(d)";
  for (const code of [body, 'def test_a(tmp_path):\n    shutil.rmtree(tmp_path)', "@pytest.fixture\ndef box(tmp_path):\n    p = tmp_path / 'a.json'\n    p.write_text('1')\n    yield p\n    p.unlink()\ndef test_a(box):\n    assert box", 'made = []\ndef teardown_module():\n    for d in made: shutil.rmtree(d)\ndef test_a():\n    made.append(tempfile.mkdtemp())']) assert.equal(py(code), 'free', code);
  for (const code of ["@pytest.fixture\ndef tmp_path():\n    return pathlib.Path.home() / 'x'\ndef test_a(tmp_path):\n    shutil.rmtree(tmp_path)", 'def test_a(tmp_path):\n    shutil.rmtree(tmp_path.parent.parent)', "def test_a(tmp_path):\n    shutil.rmtree(tmp_path / '..' / '..')", "@pytest.mark.parametrize('tmp_path', ['../other'])\ndef test_a(tmp_path):\n    shutil.rmtree(tmp_path)", 'def clean(tmp_path):\n    shutil.rmtree(tmp_path)', "from other import *\ndef test_a(tmp_path):\n    shutil.rmtree(tmp_path)"]) assert.notEqual(py(code), 'free', code);
  for (const conftest of ["import pytest\n@pytest.fixture\ndef tmp_path():\n    return '/x'\n", "pytest_plugins = ['x']\n", 'from x import *\n']) for (const at of ['conftest.py', 'tests/conftest.py']) assert.equal(py(body, { [at]: conftest }), 'approve', `${at} ${conftest}`);
  assert.equal(py(body, { 'tests/conftest.py': 'import pytest\n' }), 'free');
  assert.equal(ask('python3 a.py', { 'a.py': 'import shutil, sys\ndef test_a(tmp_path):\n    shutil.rmtree(tmp_path)\ntest_a(sys.argv[1])\n' }), 'approve');
});
test('no word makes a pattern of the guard run away', () => {
  const [name, many] = ['a'.repeat(200), 5000];
  const slow = [
    ...['-a.b ', '-f=a.yml ', '-f a.yml ', '--profile x ', '-p '].map((part) => `docker compose ${part.repeat(40)}up`), ...['--no-pager ', '-c a=b ', '-c ', '--a.b/c= '].map((part) => `node -e "run('git ${part.repeat(60)}status')"`),
    `node --test ${'*a'.repeat(60)}b.mjs`, `rm ${'a '.repeat(50_000)}`, `rm ${'x'.repeat(100_000)}`, `env ${'A=1 '.repeat(50_000)}ls`, `gcloud auth ${'gcloud auth '.repeat(20_000)}`, `git add ${'src/a/b '.repeat(50_000)}`, `${'sudo '.repeat(300)}ls`, `${'npx '.repeat(300)}ls`, `cat ${'*a'.repeat(60)}b`, `grep -rn ${'KEY'.repeat(many)} .`, `find ${'. '.repeat(many)} -delete`, `git checkout ${'a '.repeat(many)}`,
  ];
  const scripts = { long: `require('node:fs').rmSync('${'x/'.repeat(50_000)}');`, doubled: `let a = [1, 2];\n${'a = [...a, ...a];\n'.repeat(40)}for (const b of a) run(b);`, nested: `run(${'['.repeat(300)}'git push'${']'.repeat(300)});`, wide: `run([${"'git status', ".repeat(20_000)}]);` };
  const where = make({ ...BASE, [`${name}.mjs`]: '1\n', ...Object.fromEntries(Object.entries(scripts).map(([key, text]) => [`${key}.cjs`, text])) });
  for (const command of [...slow, ...Object.keys(scripts).map((key) => `node ${key}.cjs`)]) {
    // Its own work, not the time it waits for a busy computer.
    const from = process.cpuUsage();
    checkCall('bash', { command }, where);
    const spent = process.cpuUsage(from).user / 1000;
    assert.ok(spent < 1500, `${command.slice(0, 50)} took ${Math.round(spent)} ms`);
  }
});
