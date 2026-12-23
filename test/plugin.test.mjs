import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const json = path => JSON.parse(read(path));

test('Claude Code, Cursor and portable Codex bundles all launch the local stdio server', () => {
  const pkg = json('package.json');
  for (const file of ['.claude-plugin/plugin.json', '.cursor-plugin/plugin.json', 'plugin.json']) {
    const plugin = json(file);
    assert.equal(plugin.version, pkg.version);
    assert.equal(plugin.name, 'agenttwin');
    assert.match(plugin.description, /check_receipt/);
    assert.ok(pkg.files.includes(file.split('/')[0]));
  }
  assert.equal(json('.cursor-plugin/plugin.json').skills, 'skills');
  assert.equal(json('.cursor-plugin/plugin.json').mcpServers, '.mcp.json');
  for (const file of ['.mcp.json', 'mcp.json']) {
    assert.ok(pkg.files.includes(file));
    const servers = json(file).mcpServers;
    assert.deepEqual(servers.agenttwin, { type: 'stdio', command: 'npx', args: ['-y', 'agenttwin@latest', 'mcp'] });
    assert.equal(servers['agenttwin-docs'].url, 'https://agenttwin.si/mcp/docs');
  }
});

test('the default skill names the seven local actions and distinguishes replay from a pass', () => {
  const skill = read('skills/agenttwin-test-workflow/SKILL.md');
  for (const tool of ['contract', 'twin', 'run', 'break', 'verify', 'check_receipt', 'list'])
    assert.ok(skill.includes('`' + tool + '`'), tool);
  assert.match(skill, /outcome.expectationSource/);
  assert.match(skill, /reproducedOnReplay:true/);
  assert.match(skill, /replayed.verdict/);
  for (const skill of ['prepare', 'investigate', 'replay'])
    assert.match(read(`skills/agenttwin-${skill}/SKILL.md`), /check_receipt/);
});
