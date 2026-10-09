import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

const runner = resolve('scripts/local-ci-docker.ps1');
const source = readFileSync(runner, 'utf8');
const jobs = ['static', 'test', 'build', 'gitleaks', 'a11y-perf', 'security-e2e', 'a11y-perf-provider'];

test('all selects every CI gate without starting Docker', () => {
  const result = spawnSync('pwsh', ['-NoProfile', '-File', runner, '-Job', 'all', '-Plan'], { encoding: 'utf8' });
  assert.equal(result.status, 0);
  const plan = JSON.parse(result.stdout);
  assert.deepEqual(plan.jobs, jobs);
  assert.equal(plan.nodeMajor, 22);
  assert.equal(plan.isolatedDatabase, true);
  assert.equal(plan.importsHostSessions, false);
});

test('the default selects all jobs and covers every workflow job', () => {
  const result = spawnSync('pwsh', ['-NoProfile', '-File', runner, '-Plan'], { encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout).jobs, jobs);
  const workflowJobs = ['.github/workflows/ci.yml', '.github/workflows/secret-scan.yml']
    .flatMap(path => [...readFileSync(path, 'utf8').split(/^jobs:\s*$/m)[1].matchAll(/^  ([a-z][a-z0-9-]*):$/gm)].map(match => match[1]));
  assert.deepEqual([...jobs].sort(), workflowJobs.sort());
});

test('route-surface gate rejects new API routes unless a security probe changes', () => {
  const gate = source.match(/\$routeGate = @'\r?\n([\s\S]*?)\r?\n'@/)[1];
  const dir = mkdtempSync(join(tmpdir(), 'ua-ci-route-test-'));
  const git = (...args) => {
    const result = spawnSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', '-c', 'user.name=CI Fixture', '-c', 'user.email=ci@example.test', ...args], { cwd: dir, encoding: 'utf8' });
    assert.equal(result.status, 0);
    return result.stdout.trim();
  };
  try {
    git('init');
    git('commit', '--allow-empty', '-m', 'base');
    const base = git('rev-parse', 'HEAD');
    const runGate = () => spawnSync('bash', ['-c', gate], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI_BASE_COMMIT: base, CI_SOURCE_COMMIT: git('rev-parse', 'HEAD') } }).status;
    assert.equal(runGate(), 0);
    mkdirSync(join(dir, 'apps/customer/app/api/fixture'), { recursive: true });
    writeFileSync(join(dir, 'apps/customer/app/api/fixture/route.ts'), 'export {};');
    git('add', '.'); git('commit', '-m', 'route');
    assert.equal(runGate(), 1);
    mkdirSync(join(dir, 'e2e/tests'), { recursive: true });
    writeFileSync(join(dir, 'e2e/tests/route-surface.security.e2e.spec.ts'), 'export {};');
    git('add', '.'); git('commit', '-m', 'probe');
    assert.equal(runGate(), 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('each job can be selected independently', () => {
  for (const job of jobs) {
    const result = spawnSync('pwsh', ['-NoProfile', '-File', runner, '-Job', job, '-Plan'], { encoding: 'utf8' });
    assert.equal(result.status, 0);
    assert.deepEqual(JSON.parse(result.stdout).jobs, [job]);
  }
});

test('unknown jobs are refused before execution', () => {
  const result = spawnSync('pwsh', ['-NoProfile', '-File', runner, '-Job', 'deploy', '-Plan'], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
});

test('credential values are never interpolated into Docker arguments', () => {
  assert.doesNotMatch(source, /-e\s+\w*(?:KEY|TOKEN|PASSWORD)\w*=\$(?:env:|stripe)/);
  assert.match(source, /-e STRIPE_SECRET_KEY -e NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY/);
  assert.match(source, /-e NEXT_PUBLIC_SUPABASE_ANON_KEY -e SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(source, /--collect\.settings\.extraHeaders/);
});

test('cleanup and source sync cannot target existing shared CI resources or sessions', () => {
  assert.doesNotMatch(source, /docker volume rm -f|supabase stop --all|ua-ci-src|ua-ci-net/);
  assert.doesNotMatch(source, /repoRoot.*e2e\/\.auth/);
  assert.match(source, /supabase stop --project-id \$runId --no-backup/);
  assert.match(source, /SetAccessRuleProtection\(\$true, \$false\)/);
});

test('Windows report directories restrict parent and child access', { skip: process.platform !== 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'ua-ci-acl-test-'));
  try {
    const setup = source.slice(source.indexOf('if ($IsWindows) {'), source.indexOf('function Write-Step'));
    const command = `$ErrorActionPreference='Stop'; $ArtifactRoot='${dir.replaceAll("'", "''")}'; ${setup}; $child=Join-Path $ArtifactRoot 'fixture.log'; [IO.File]::WriteAllText($child,'synthetic'); $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value; $checks=@(foreach($p in @($ArtifactRoot,$child)) { $a=Get-Acl $p; $rules=@($a.Access); @{ protected=$a.AreAccessRulesProtected; ruleCount=$rules.Count; onlyCurrentUser=(@($rules | Where-Object { $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -ne $sid }).Count -eq 0); fullControl=($rules.Count -eq 1 -and $rules[0].FileSystemRights -eq 'FullControl' -and $rules[0].AccessControlType -eq 'Allow') } }); $checks | ConvertTo-Json`;
    const result = spawnSync('pwsh', ['-NoProfile', '-Command', command], { encoding: 'utf8' });
    assert.equal(result.status, 0, 'private directory setup must succeed');
    assert.deepEqual(JSON.parse(result.stdout), [
      { protected: true, ruleCount: 1, onlyCurrentUser: true, fullControl: true },
      { protected: false, ruleCount: 1, onlyCurrentUser: true, fullControl: true },
    ]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('database archive extraction runs inside Docker, not host tar with a Windows drive path', () => {
  assert.match(source, /docker run --rm -v.*CiDbRoot.*tar -xf \/ci\/supabase\.tar -C \/ci/);
  assert.doesNotMatch(source, /Invoke-Native "tar -xf/);
});

test('database resets retain the dedicated network used at startup', () => {
  assert.match(source, /supabase start --network-id \$UaNet/);
  assert.match(source, /supabase db reset --local --yes --network-id \$UaNet/);
});

test('native commands normalize CRLF shell scripts and keep child output private', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ua-ci-native-test-'));
  try {
    const command = `$ast=[System.Management.Automation.Language.Parser]::ParseFile('${runner.replaceAll("'", "''")}',[ref]$null,[ref]$null); $fn=$ast.Find({param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Invoke-Native'},$true); . ([scriptblock]::Create($fn.Extent.Text)); $ArtifactRoot='${dir.replaceAll("'", "''")}'; $CurrentJob='fixture'; $CiLogIndex=0; Invoke-Native "bash -lc 'set -eu\`r\`necho synthetic-output\`r\`n'"`;
    const result = spawnSync('pwsh', ['-NoProfile', '-Command', command], { encoding: 'utf8' });
    assert.equal(result.status, 0);
    assert.doesNotMatch(result.stdout + result.stderr, /synthetic-output/);
    assert.match(readFileSync(join(dir, 'fixture-001.log'), 'utf8'), /synthetic-output/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('native commands persist private output before exit and propagate failures', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ua-ci-live-log-test-'));
  const release = join(dir, 'release');
  const fixture = join(dir, 'fixture.cjs');
  writeFileSync(fixture, `const { existsSync } = require('node:fs'); console.log('synthetic-live-output'); console.error('synthetic-error'); setInterval(() => { if (existsSync(${JSON.stringify(release)})) process.exit(7); }, 25); setTimeout(() => process.exit(8), 5000);`);
  const command = `$ErrorActionPreference='Stop'; $ast=[System.Management.Automation.Language.Parser]::ParseFile('${runner.replaceAll("'", "''")}',[ref]$null,[ref]$null); $fn=$ast.Find({param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Invoke-Native'},$true); . ([scriptblock]::Create($fn.Extent.Text)); $ArtifactRoot='${dir.replaceAll("'", "''")}'; $CurrentJob='fixture'; $CiLogIndex=0; try { Invoke-Native "node '${fixture.replaceAll("'", "''")}'" } catch { exit $LASTEXITCODE }`;
  const child = spawn('pwsh', ['-NoProfile', '-Command', command], { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const closed = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  try {
    let persistedBeforeExit = false;
    const deadline = Date.now() + 6_000;
    while (child.exitCode === null && Date.now() < deadline) {
      try {
        const log = readFileSync(join(dir, 'fixture-001.log'), 'utf8');
        if (log.includes('synthetic-live-output') && log.includes('synthetic-error')) {
          persistedBeforeExit = child.exitCode === null;
          writeFileSync(release, 'release');
          break;
        }
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      await delay(25);
    }
    assert.equal(await closed, 7);
    assert.equal(persistedBeforeExit, true, 'private logs must be readable while the command is running');
    assert.doesNotMatch(output, /synthetic-live-output|synthetic-error/);
  } finally {
    if (child.exitCode === null) child.kill();
    await closed;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('isolated TOML edits preserve unrelated sections and existing OTP fixtures', () => {
  const command = `$ast=[System.Management.Automation.Language.Parser]::ParseFile('${runner.replaceAll("'", "''")}',[ref]$null,[ref]$null); $fn=$ast.Find({param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Set-CiTomlValue'},$true); . ([scriptblock]::Create($fn.Extent.Text)); $t="project_id = 'old'\n[auth.sms.test_otp]\n123 = 'fixture'\n[api]\nport = 54321\n[db]\nport = 54322\n"; $t=Set-CiTomlValue $t 'api' 'port' '57001'; $t=Set-CiTomlValue $t 'db' 'shadow_port' '57002'; $t=Set-CiTomlValue $t 'studio' 'port' '57003'; $t`;
  const result = spawnSync('pwsh', ['-NoProfile', '-Command', command], { encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /\[api\]\r?\nport = 57001/);
  assert.match(result.stdout, /\[db\]\r?\nport = 54322\r?\nshadow_port = 57002/);
  assert.match(result.stdout, /\[studio\]\r?\nport = 57003/);
  assert.match(result.stdout, /123 = 'fixture'/);
});

for (const valid of [true, false]) {
  test(`provider LHCI ${valid ? 'attaches fresh local authentication' : 'rejects missing/expired authentication'}`, () => {
    const dir = mkdtempSync(join(tmpdir(), 'ua-lhci-test-'));
    try {
      mkdirSync(join(dir, 'e2e/.auth'), { recursive: true });
      writeFileSync(join(dir, 'lighthouserc.provider.json'), JSON.stringify({ ci: { collect: { settings: {} } } }));
      writeFileSync(join(dir, 'e2e/.auth/provider.json'), JSON.stringify({ cookies: [
        { name: 'fixture', value: 'synthetic-test-value', domain: '127.0.0.1', expires: valid ? -1 : 1 },
        { name: 'foreign', value: 'synthetic-foreign-value', domain: 'example.com', expires: -1 },
      ] }));
      const helper = resolve('scripts/local-ci-provider.lhci.cjs');
      const code = `const c=require(${JSON.stringify(helper)}); if(c.ci.collect.settings.extraHeaders.Cookie !== 'fixture=synthetic-test-value') process.exit(2)`;
      const result = spawnSync(process.execPath, ['-e', code], { cwd: dir, encoding: 'utf8', env: { ...process.env, UA_LHCI_FORM_FACTOR: 'desktop' } });
      assert.equal(result.status, valid ? 0 : 1);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

test('database and browser containers reap orphaned child processes', () => {
  const commands = source.split('\n').filter(line => line.includes('docker run') && line.includes('--shm-size=2g'));
  assert.equal(commands.length, 5);
  for (const command of commands) assert.match(command, /docker run --rm --init --network \$UaNet/);
});

test('browser image pins the workflow Node major without installing a floating Playwright package', () => {
  const dockerfile = readFileSync('infra/local-ci/Dockerfile', 'utf8');
  assert.match(dockerfile, /FROM node:22-bookworm AS node/);
  assert.match(dockerfile, /COPY --from=node \/opt\/ \/opt\//);
  assert.match(dockerfile, /RUN corepack enable/);
  assert.match(dockerfile, /playwright:v\$\{PLAYWRIGHT_VERSION\}-noble/);
  assert.doesNotMatch(source, /npx --yes playwright/);
});
