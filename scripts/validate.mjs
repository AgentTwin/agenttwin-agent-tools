import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(join(root, path), 'utf8');
const json = path => JSON.parse(read(path));
const exists = path => existsSync(join(root, path));
const isFile = path => exists(path) && statSync(join(root, path)).isFile();

const expectedSkills = [
  'agenttwin-investigate',
  'agenttwin-prepare',
  'agenttwin-replay',
  'agenttwin-test-workflow',
];

// Package and plugin manifests
const pkg = json('package.json');
assert.equal(pkg.name, 'agenttwin-agent-tools');
assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
for (const file of ['.claude-plugin/plugin.json', '.cursor-plugin/plugin.json', 'plugin.json']) {
  const plugin = json(file);
  assert.equal(plugin.name, 'agenttwin', `${file}: name`);
  assert.equal(plugin.version, pkg.version, `${file}: version matches package.json`);
  assert.ok(plugin.description && plugin.description.length <= 1024, `${file}: description`);
  assert.ok(pkg.files.includes(file.startsWith('.') ? file.split('/')[0] : file), `${file}: listed in package.json files`);
}
const claude = json('.claude-plugin/plugin.json');
assert.equal(claude.repository, 'https://github.com/AgentTwin/agenttwin-agent-tools');
assert.equal(claude.license, 'MIT');
assert.ok(claude.icon && isFile(claude.icon.replace(/^\.\//, '')), 'Claude icon exists');
const claudeMarket = json('.claude-plugin/marketplace.json');
assert.equal(claudeMarket.name, 'agenttwin');
assert.equal(claudeMarket.owner?.name, 'AgentTwin');
const claudeEntry = claudeMarket.plugins?.find(p => p.name === 'agenttwin');
assert.ok(claudeEntry, 'Claude marketplace lists agenttwin');
assert.equal(claudeEntry.source, './');
assert.ok(isFile('.claude-plugin/plugin.json'));

const cursor = json('.cursor-plugin/plugin.json');
assert.equal(cursor.skills, 'skills');
assert.equal(cursor.mcpServers, '.mcp.json');
assert.ok(exists(cursor.skills), 'Cursor skills directory exists');
assert.ok(isFile(cursor.mcpServers), 'Cursor MCP config exists');
const cursorMarket = json('.cursor-plugin/marketplace.json');
assert.equal(cursorMarket.name, 'agenttwin');
assert.equal(cursorMarket.owner?.name, 'AgentTwin');
const cursorEntry = cursorMarket.plugins?.find(p => p.name === 'agenttwin');
assert.ok(cursorEntry && cursorEntry.source === '.', 'Cursor marketplace lists agenttwin at .');

const portable = json('plugin.json');
assert.equal(portable.$schema, 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');

for (const file of ['mcp.json', '.mcp.json']) {
  const servers = json(file).mcpServers;
  assert.ok(servers?.agenttwin, `${file}: agenttwin server`);
  assert.equal(servers.agenttwin.command, 'npx', `${file}: local command`);
  assert.deepEqual(servers.agenttwin.args, ['-y', 'agenttwin@latest', 'mcp'], `${file}: local args`);
  assert.equal(servers['agenttwin-docs']?.url, 'https://agenttwin.si/mcp/docs', `${file}: docs URL`);
  assert.ok(pkg.files.includes(file), `${file}: listed in package.json files`);
}
assert.ok(pkg.files.includes('skills'));
assert.ok(pkg.files.includes('AGENTS.md'));
assert.ok(pkg.files.includes('LICENSE'));
assert.ok(pkg.files.includes('README.md'));

// Skills: frontmatter, name matches directory, non-empty description, concise body
const skillDirs = readdirSync(join(root, 'skills'), { withFileTypes: true })
  .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
assert.deepEqual(skillDirs, expectedSkills, 'expected skill directories');
for (const name of expectedSkills) {
  const path = `skills/${name}/SKILL.md`;
  assert.ok(isFile(path), `${path} exists`);
  const text = read(path);
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]+)$/.exec(text);
  assert.ok(match, `${path}: YAML-style frontmatter delimiters`);
  const [, frontmatter, body] = match;
  const fields = {};
  for (const line of frontmatter.split('\n')) {
    const field = /^([a-zA-Z0-9_-]+):\s*(.+)$/.exec(line);
    assert.ok(field, `${path}: frontmatter line must be key: value`);
    fields[field[1]] = field[2].trim();
  }
  assert.deepEqual(Object.keys(fields).sort(), ['description', 'name'], `${path}: frontmatter keys`);
  assert.equal(fields.name, name, `${path}: name matches directory`);
  assert.ok(fields.description.length >= 40 && fields.description.length <= 1024, `${path}: description length`);
  assert.ok(!/^[\"'>|]/.test(fields.description), `${path}: description is a plain YAML scalar`);
  assert.ok(body.trim().length > 100, `${path}: body is not empty`);
  assert.ok(text.length <= 6000, `${path}: keep the skill short`);
}

// Markdown links and local paths
const markdownFiles = [
  'README.md',
  'AGENTS.md',
  '.cursor/rules/agenttwin.mdc',
  ...expectedSkills.map(name => `skills/${name}/SKILL.md`),
];
const localLinks = [];
const remoteLinks = new Map();
for (const file of markdownFiles) {
  const text = read(file);
  const withoutFences = text.replace(/```[\s\S]*?```/g, '');
  for (const match of withoutFences.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = match[1];
    if (target.startsWith('#')) continue;
    if (/^https?:\/\//.test(target)) {
      if (!remoteLinks.has(target)) remoteLinks.set(target, []);
      remoteLinks.get(target).push(file);
    } else if (!/^[a-z][a-z0-9+.-]*:/i.test(target)) {
      localLinks.push({ file, target });
    }
  }
}
for (const { file, target } of localLinks) {
  const path = resolve(root, dirname(file), target.split('#')[0]);
  assert.ok(existsSync(path), `${file}: relative link target exists: ${target}`);
}

// Check every remote Markdown link returns HTTP 200.
const failures = [];
const entries = [...remoteLinks.entries()];
for (let i = 0; i < entries.length; i += 6) {
  const batch = entries.slice(i, i + 6);
  await Promise.all(batch.map(async ([url, files]) => {
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        headers: { 'user-agent': 'agenttwin-agent-tools-link-check' },
        signal: AbortSignal.timeout(20_000),
      });
      await response.body?.cancel();
      if (response.status !== 200) failures.push(`${response.status} ${url} (${files.join(', ')})`);
    } catch (error) {
      failures.push(`${error instanceof Error ? error.message : String(error)} ${url} (${files.join(', ')})`);
    }
  }));
}
assert.deepEqual(failures, [], `remote links must return 200:\n${failures.join('\n')}`);

console.log(`Validated ${expectedSkills.length} skills, 8 manifests, ${localLinks.length} local links and ${remoteLinks.size} remote links (all 200).`);
