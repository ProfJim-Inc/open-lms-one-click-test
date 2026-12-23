import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const prefix = 'localhost:5000/open-lms';
const digest = 'sha256:' + 'a'.repeat(64);
const webDigest = 'sha256:' + 'b'.repeat(64);
const services = ['api', 'web', 'postgres', 'keycloak', 'storage', 'valkey'];
const stack = services.map((Service) => ({ Service, State: 'running', Health: 'healthy' }));

// Exercise the real backup/restore scripts. Only external processes are on the fake PATH.
function install(t, extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'lms upgrade '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = {
    PATH: dir + ':' + process.env.PATH,
    LOG: join(dir, 'commands'),
    BACKUP_DIR: join(dir, 'my backups'),
    COMPOSE_ENV_FILE: join(dir, '.env'),
    COMPOSE_PROJECT_NAME: 'upgrade-test',
    PGHOST: 'test',
    LMS_IMAGE_PREFIX: prefix,
    KC_IMAGE: 'sha256:444',
    LEGACY: '',
    OLD_API: prefix + '/api:v1.9.0',
    OLD_WEB: prefix + '/web:v1.9.0',
    STACK: stack.map((row) => JSON.stringify(row)).join('\n'),
    ...extra,
  };
  const state = env.COMPOSE_ENV_FILE + '.installed';
  writeFileSync(
    env.COMPOSE_ENV_FILE,
    env.LEGACY === 'volume' ? 'KEYCLOAK_DATA=keycloak-data\n' : '',
  );
  writeFileSync(env.LOG, '');
  mkdirSync(join(dir, 'h2'));
  writeFileSync(join(dir, 'h2/keycloakdb.mv.db'), 'original accounts');
  function stub(name, body) {
    writeFileSync(join(dir, name), '#!/bin/bash\nset -eu\n' + body, { mode: 0o755 });
  }
  stub('pg_dump', '[[ $KEYCLOAK_DB == postgres ]]; echo dump >> "$LOG"; echo archive');
  stub('sleep', 'echo wait >> "$LOG"');
  // Exercise the durability ordering without flushing the host filesystem.
  stub(
    'sync',
    `if [[ -L $COMPOSE_ENV_FILE.keycloak-pending ]]; then
    test -s "$(dirname "$(readlink "$COMPOSE_ENV_FILE.keycloak-pending")")/restore-keycloak.sh"
    touch "\${LOG%/*}/durable"
  fi`,
  );
  stub(
    'pg_restore',
    `if [[ $1 == --list ]]; then
       echo "; dbname: lms"
       if [[ ( -z $LEGACY || -f \${LOG%/*}/healthy ) && \${FAIL:-} != absent ]]; then
         echo '1; 2615 1 SCHEMA - keycloak keycloak'
         for table in realm user_entity credential; do
           if [[ \${FAIL:-} == "omit-$table" || -f \${LOG%/*}/omit ]]; then continue; fi
           echo "2; 0 2 TABLE DATA keycloak $table keycloak"
         done
       fi
     else echo restore >> "$LOG"; fi`,
  );
  stub(
    'psql',
    `[[ $COMPOSE_PROJECT_NAME == upgrade-test && -f $COMPOSE_ENV_FILE ]]
    case "$(cat)" in
      *pg_database*) if [[ \${FAIL:-} == newhost ]]; then echo 0; else echo 1; fi ;;
      *pg_tables*)
        [[ \${FAIL:-} != newhost ]]
        if [[ -z $LEGACY || -f \${LOG%/*}/promoted ]]; then echo 1; else echo 0; fi ;;
    esac`,
  );
  stub(
    'aws',
    `
    case "$*" in
      *list-objects-v2*) echo '[]' ;;
      *head-bucket*) ;;
      *"s3 cp"*) echo copy >> "$LOG"; [[ \${FAIL:-} != backup ]] ;;
      *) exit 2 ;;
    esac`,
  );
  stub(
    'docker',
    `
    # Starting the original container by ID needs no Compose environment.
    if [[ $* != 'start keycloak-id' ]]; then
      [[ $COMPOSE_PROJECT_NAME == upgrade-test && $KEYCLOAK_DB == postgres ]]
    fi
    [[ "$*" != *private-fixture* ]]
    dir=\${LOG%/*}
    fail_once() {
      if [[ \${FAIL:-} == "$1" && ! -f $dir/failed ]]; then touch "$dir/failed"; exit 1; fi
    }
    case "$1" in
      inspect)
        case "\${!#}" in
          api-id) echo "$OLD_API sha256:111" ;;
          web-id) echo "$OLD_WEB sha256:222" ;;
          keycloak-id)
            if [[ -f $dir/healthy ]]; then echo 'sha256:444 postgres'
            elif [[ -n $LEGACY ]]; then echo "$KC_IMAGE"
            else echo "$KC_IMAGE postgres"; fi ;;
          new-id)
            if [[ \${FAIL:-} == database ]]; then echo "sha256:444 "
            elif [[ \${FAIL:-} == wrong-image ]]; then echo "sha256:555 postgres"
            else echo "sha256:444 postgres"; fi ;;
          *) exit 2 ;;
        esac
        exit ;;
      image)
        echo "$*" >> "$LOG"
        if [[ $2 == inspect ]]; then
          [[ \${!#} == quay.io/keycloak/keycloak:26.8.4 ]]
          echo sha256:444
        fi
        exit ;;
      volume)
        echo "$*" >> "$LOG"
        if [[ $2 == create ]]; then echo scratch; else [[ $3 == scratch ]]; fi
        exit ;;
      create)
        [[ -f $dir/durable && -L $COMPOSE_ENV_FILE.keycloak-pending ]]
        echo "$*" >> "$LOG"; fail_once exporter; echo exporter; exit ;;
      stop|rm) echo "$*" >> "$LOG"; exit ;;
      cp)
        echo "$*" >> "$LOG"
        case "$2" in
          keycloak-id:/opt/keycloak/data/h2)
            case \${FAIL:-} in
              empty) exit 0 ;;
              missing) rm "$dir/h2/keycloakdb.mv.db" ;;
              zero) : > "$dir/h2/keycloakdb.mv.db" ;;
              truncated) tar -cf - -C "$dir" h2 | head -c 1028; exit ;;
              copy) exit 1 ;;
            esac
            tar -cf - -C "$dir" h2 ;;
          exporter:/opt/keycloak/data/export/.)
            echo '{"id":"master-id","realm":"master"}' > "$dir/master.json"
            echo '{"id":"lms-id","realm":"lms"}' > "$dir/lms.json"
            echo '{"realm":"lms","users":[{"id":"user-id","groups":["/Region~/Trainers"],"credentials":[{"type":"otp","secretData":"{}"},{"type":"password","secretData":"{\\"value\\":\\"private-hash\\"}"}]}]}' > "$dir/users.json"
            tar -cf - -C "$dir" master.json lms.json users.json ;;
          -a)
            [[ $3 == - && ( $4 == exporter:/opt/keycloak/data || $4 == new-id:/opt/keycloak/data ) ]]
            fail_once extract
            tar -xOf - h2/keycloakdb.mv.db > "$dir/restored"
            if [[ $4 == new-id:* ]]; then touch "$dir/recovered"; rm -f "$dir/healthy"; fi
            cmp "$dir/h2/keycloakdb.mv.db" "$dir/restored" ;;
          *) exit 2 ;;
        esac
        exit ;;
      start) echo "$*" >> "$LOG"
        if [[ \${!#} == exporter ]]; then fail_once export; fi
        exit ;;
      compose) shift ;;
      *) exit 2 ;;
    esac
    while [[ $1 == -f || $1 == --env-file ]]; do
      if [[ $1 == --env-file ]]; then file=$2; fi
      shift 2
    done
    echo "$*" >> "$LOG"
    case "$1" in
      config) echo '{"services":{"keycloak":{"image":"quay.io/keycloak/keycloak:26.8.4"}}}' ;;
      run)
        if [[ \${!#} == migrate ]]; then fail_once occupied
        else
          [[ $* == *'KC_DB_SCHEMA=kc_import_'*'ESCAPE_SLASHES_IN_GROUP_PATH=true'*'-u KC_PROXY_HEADERS'*'kc.sh -Dkeycloak.migration.replace-placeholders=false import --dir /migration/export --override=false' ]]
          if [[ \${FAIL:-} == importpower && ! -f $dir/failed ]]; then touch "$dir/failed"; kill -KILL "$PPID"; fi
          fail_once import
        fi ;;
      exec)
        case "$*" in
          *pg_dump*) fail_once pgdump; echo 'CREATE SCHEMA keycloak;' ;;
          *'ALTER SCHEMA keycloak RENAME TO %I'*keycloak_replaced_*) grep -q 'CREATE SCHEMA keycloak' ; echo pg-recovered >> "$LOG" ;;
          *'RENAME TO kc_import_'*) rm -f "$dir/promoted" ;;
          *json_build_array*)
            echo '["realm","master-id","master"]'
            if [[ \${FAIL:-} != missing_realm ]]; then echo '["realm","lms-id","lms"]'; fi
            if [[ \${FAIL:-} != missing_user ]]; then echo '["user","lms","user-id"]'; fi
            case \${FAIL:-} in
              missing_group) ;;
              moved_group) echo '["group","user-id","/Region/Trainers"]' ;;
              *) echo '["group","user-id","/Region~/Trainers"]' ;;
            esac
            if [[ \${FAIL:-} != missing_password ]]; then echo '["password","user-id",{"value":"private-hash"}]'; fi
            if [[ \${FAIL:-} != missing_otp ]]; then echo '["otp","user-id",{}]'; fi ;;
          *'RENAME TO keycloak'*) fail_once promote; touch "$dir/promoted"
            if [[ \${FAIL:-} == power && ! -f $dir/failed ]]; then touch "$dir/failed"; kill -KILL "$PPID"; fi ;;
          *'CREATE SCHEMA'*) fail_once schema ;;
          *'DROP SCHEMA'*) ;;
          *) exit 2 ;;
        esac ;;
      ps)
        if [[ $2 == -aq && $3 == keycloak ]]; then echo new-id
        elif [[ $2 == -q ]]; then echo "$3-id"
        elif [[ \${FAIL:-} == starting ]] && grep -q '^up ' "$LOG" && ! grep -q '^wait$' "$LOG"; then
          echo "$STACK" | sed '/keycloak/s/healthy/starting/'
        elif [[ \${FAIL:-} == health ]] && grep -q '^up ' "$LOG"; then
          echo "$STACK" | sed 's/healthy/unhealthy/'
        else echo "$STACK"; fi ;;
      pull)
        if [[ $* != 'pull keycloak' ]]; then cat "$file" >> "$LOG"; fi
        if [[ \${FAIL:-} == interrupt ]]; then kill -TERM "$PPID"; fi
        [[ \${FAIL:-} != pull ]] ;;
      up)
        if [[ \${!#} == keycloak ]]; then
          if [[ $* == *--force-recreate* ]]; then
            [[ -n \${KEYCLOAK_IMAGE:-} || ( -f $dir/durable && -L $COMPOSE_ENV_FILE.keycloak-pending ) ]]
            echo "\${KEYCLOAK_IMAGE:-default}" >> "$dir/images"
            fail_once create
            if [[ \${FAIL:-} == pgpower && ! -f $dir/failed ]]; then touch "$dir/failed"; kill -KILL "$PPID"; fi
            exit 0
          fi
          if [[ -f $dir/recovered ]]; then rm "$dir/recovered"; exit 0; fi
          if [[ -n $LEGACY ]]; then [[ -f $dir/promoted ]]; fi
          if [[ ! -f $dir/healthy ]]; then cp "$COMPOSE_ENV_FILE" "$dir/before-health"; fi
          fail_once keycloak
          if [[ \${FAIL:-} == edit ]]; then echo 'OTHER=edited' >> "$COMPOSE_ENV_FILE"; fi
          touch "$dir/healthy"
        elif [[ -n \${LMS_VERSION:-} ]]; then
          echo "rollback $LMS_VERSION $LMS_API_IMAGE $LMS_WEB_IMAGE" >> "$LOG"
        else
          cat "$file" >> "$LOG"
          if [[ \${FAIL:-} == state && \${!#} == web ]]; then rm "$file"; fi
          [[ \${FAIL:-} != "\${!#}" ]]
        fi ;;
      stop) [[ $COMPOSE_PROJECT_NAME == upgrade-test && $COMPOSE_ENV_FILE == "$file" ]] ;;
      *) exit 2 ;;
    esac`,
  );
  const run = (...args) => spawnSync('bash', args, { encoding: 'utf8', env, timeout: 10_000 });
  return {
    restore: (...args) => run('scripts/restore.sh', '--yes', ...args),
    upgrade: (...args) => run('scripts/upgrade.sh', ...args),
    recover: (stderr) =>
      run(
        '-ec',
        'unset COMPOSE_PROJECT_NAME COMPOSE_ENV_FILE\n' +
          stderr.match(/^  .+$/gm).join('\n') +
          '\n[[ ! -v KEYCLOAK_DB && ! -v KEYCLOAK_IMAGE ]]',
      ),
    upgradeInside: (...args) =>
      spawnSync('bash', [resolve('scripts/upgrade.sh'), ...args], {
        cwd: dir,
        encoding: 'utf8',
        env: { ...env, COMPOSE_ENV_FILE: '.env' },
        timeout: 10_000,
      }),
    restoreFrom(cwd) {
      const { COMPOSE_ENV_FILE: _, ...rest } = env;
      const script = join(this.backup(), 'restore-keycloak.sh');
      return spawnSync('bash', [script], { cwd, encoding: 'utf8', env: rest, timeout: 10_000 });
    },
    log: () => readFileSync(env.LOG, 'utf8'),
    backup: () => join(env.BACKUP_DIR, readdirSync(env.BACKUP_DIR)[0]),
    installed: () => (existsSync(state) ? readFileSync(state, 'utf8') : null),
    dir,
    file: env.COMPOSE_ENV_FILE,
    state,
  };
}

test('backs up before pulling, waits for API migrations then web, and saves both pins', (t) => {
  const app = install(t);
  const result = app.upgrade('v1.10.0');
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes(app.backup()));
  assert.ok(existsSync(join(app.backup(), 'manifest.json')));
  const log = app.log();
  assert.match(log, /ps --format json.*dump\ncopy\npull api web keycloak/s);
  assert.match(log, /up .*--wait .*api\n.*up .*--wait .*web\n.*ps --format json/s);
  const pins = app.installed();
  assert.ok(pins.includes('LMS_VERSION=v1.10.0\n'));
  for (const service of ['api', 'web']) {
    assert.ok(pins.includes(`LMS_${service.toUpperCase()}_IMAGE=${prefix}/${service}:v1.10.0\n`));
  }
  assert.equal(log.split(pins).length, 4); // pull and both recreations used the saved pins
  // The recorded release guards the next run, even if the old image tag is still visible.
  assert.notEqual(app.upgrade('v1.9.9').status, 0);
  assert.equal(app.installed(), pins);
  assert.equal(app.log().match(/^dump$/gm).length, 1);
});

test('a release comes from our own registry unless a prefix says otherwise', (t) => {
  for (const [LMS_IMAGE_PREFIX, api] of [
    [undefined, 'ghcr.io/profjim-inc/open-lms-api'],
    ['registry.example.org/lms-', 'registry.example.org/lms-api'],
    ['registry.example.org/lms', 'registry.example.org/lms/api'],
  ]) {
    const app = install(t, { LMS_IMAGE_PREFIX });
    const result = app.upgrade('v1.10.0');
    assert.equal(result.status, 0, result.stderr);
    assert.ok(app.installed().includes(`LMS_API_IMAGE=${api}:v1.10.0\n`), app.installed());
  }
});

test('backup and restore reject incomplete Keycloak data before replacing anything', (t) => {
  for (const table of ['realm', 'user_entity', 'credential']) {
    const incomplete = install(t, { FAIL: `omit-${table}` });
    const result = incomplete.upgrade('pr');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /missing Keycloak/);
    assert.doesNotMatch(incomplete.log(), /pull|restore/);
  }
  const app = install(t);
  assert.equal(app.upgrade('pr').status, 0);
  assert.equal(JSON.parse(readFileSync(join(app.backup(), 'manifest.json'))).keycloak, true);
  writeFileSync(join(app.dir, 'omit'), '');
  const result = app.restore(app.backup());
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /missing Keycloak/);
  assert.doesNotMatch(app.log(), /restore/);
});

test('restoring a backup without accounts over live ones needs its own flag', (t) => {
  const app = install(t, { KC_IMAGE: 'sha256:333', LEGACY: 'layer' });
  assert.equal(app.upgrade('v2').status, 0);
  rmSync(join(app.dir, 'healthy')); // list the first backup, from before the move
  const refused = app.restore(app.backup());
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /no sign-in accounts.*Nothing was changed.*--delete-accounts/s);
  assert.doesNotMatch(app.log(), /^restore$/m);
  for (const args of [['--delete-accounts'], ['--other', app.backup()], ['a', 'b']])
    assert.match(app.restore(...args).stderr, /Usage/);
  const accepted = app.restore('--delete-accounts', app.backup());
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.match(app.log(), /^restore$/m);
});

test('a backup without accounts restores where there are none to lose', (t) => {
  for (const FAIL of ['', 'newhost']) {
    const app = install(t, { KC_IMAGE: 'sha256:333', LEGACY: 'layer', FAIL });
    const { status, stdout, stderr } = app.upgrade('v2');
    assert.equal(status, 0, stderr);
    assert.ok(stdout.includes(app.backup()));
    for (const file of ['healthy', 'promoted']) rmSync(join(app.dir, file));
    const result = app.restore(app.backup());
    assert.equal(result.status, 0, result.stderr);
    assert.match(app.log(), /^restore$/m);
  }
});

const legacy = { KC_IMAGE: 'sha256:333', LEGACY: 'layer' };

for (const [name, options] of [
  ['old image without a volume', legacy],
  ['old image with a volume', { ...legacy, LEGACY: 'volume' }],
  ['current image without a volume', { LEGACY: 'layer' }],
  ['current image with a volume', { LEGACY: 'volume' }],
]) {
  test(`moves Keycloak data once for ${name}`, (t) => {
    const app = install(t, options);
    const result = app.upgrade('v2');
    assert.equal(result.status, 0, result.stderr);
    const archive = join(app.backup(), 'keycloak-h2.tar');
    assert.equal(JSON.parse(readFileSync(join(app.backup(), 'manifest.json'))).keycloak, false);
    assert.equal(statSync(archive).mode & 0o777, 0o600);
    assert.equal(readFileSync(join(app.dir, 'restored'), 'utf8'), 'original accounts');
    const steps = app
      .log()
      .split('\n')
      .filter((line) => /^(copy|pull|stop|cp|create|up)\b/.test(line));
    assert.deepEqual(steps.slice(0, 4), [
      'copy',
      'pull api web keycloak',
      'stop keycloak',
      'cp keycloak-id:/opt/keycloak/data/h2 -',
    ]);
    assert.match(
      steps[4],
      /--network none .*KC_DB=dev-file .*ESCAPE_SLASHES_IN_GROUP_PATH=true .* export --dir .* --users different_files$/,
    );
    assert.equal(steps[5], 'cp -a - exporter:/opt/keycloak/data');
    assert.match(steps[6], /^cp exporter:/);
    assert.match(steps[7], /^up .*--no-deps .*--force-recreate .*keycloak$/);
    assert.match(steps[8], /^up .*--wait .*keycloak$/);
    assert.match(steps[9], /^up .*api$/);
    assert.match(
      app.log(),
      /start -a exporter.*kc.sh .* import .*--override=false.*RENAME TO keycloak.*up .*keycloak/s,
    );
    assert.doesNotMatch(app.log(), /rm keycloak-id|volume rm .*keycloak-data/);
    assert.notEqual(app.upgrade('v2').status, 0);
    assert.equal(app.upgrade('v3').status, 0);
    assert.equal(app.log().match(/^stop keycloak$/gm).length, 2);
    assert.equal(app.log().match(/kc.sh .* import/g).length, 1);
    assert.equal(app.log().match(/^up .*--force-recreate .*keycloak$/gm).length, 2);
    assert.equal(readFileSync(app.file, 'utf8'), 'KEYCLOAK_DB=postgres\n');
  });
}

for (const KC_IMAGE of ['sha256:333', 'sha256:444']) {
  test(`backs up and recreates Postgres Keycloak ${KC_IMAGE} without touching H2`, (t) => {
    const app = install(t, { KC_IMAGE });
    writeFileSync(app.file, 'KEYCLOAK_DB=postgres\n');
    const before = statSync(app.file);
    const result = app.upgrade('pr');
    assert.equal(result.status, 0, result.stderr);
    assert.match(
      app.log(),
      /dump\ncopy\npull .*stop keycloak.*pg_dump.*up .*--force-recreate .*keycloak.*up .*--wait .*keycloak/s,
    );
    assert.doesNotMatch(app.log(), /kc.sh .* import|^cp /m);
    assert.ok(!existsSync(join(app.backup(), 'keycloak-h2.tar')));
    assert.equal(statSync(app.file).ino, before.ino);
  });
}

test('source upgrade publishes the Postgres setting once, atomically, only after health', (t) => {
  const app = install(t, { ...legacy, LMS_IMAGE_PREFIX: '' });
  const original = '# KEYCLOAK_DB=example\r\nPASSWORD=private-fixture\r\nOTHER=$(exit 1)';
  writeFileSync(app.file, original);
  chmodSync(app.file, 0o640);
  const before = statSync(app.file);
  const result = app.upgrade('--keycloak-only');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /docker compose .*up --build/);
  assert.match(
    app.log(),
    /dump\ncopy\npull keycloak\n.*stop keycloak.*cp -a - exporter.*up .*--wait .*keycloak/s,
  );
  assert.doesNotMatch(app.log(), /^(pull|up|ps -q) .*\b(api|web)\b/m);
  assert.equal(app.installed(), null);
  assert.equal(readFileSync(join(app.dir, 'before-health'), 'utf8'), original);
  const after = statSync(app.file);
  assert.notEqual(after.ino, before.ino);
  for (const field of ['mode', 'uid', 'gid']) assert.equal(after[field], before[field]);
  assert.equal(app.upgrade('--keycloak-only').status, 0);
  assert.equal(statSync(app.file).ino, after.ino);
  assert.equal(readFileSync(app.file, 'utf8'), original + '\nKEYCLOAK_DB=postgres\n');
  assert.doesNotMatch(result.stdout + result.stderr + app.log(), /private-fixture/);
});

test('a source pull failure leaves the apps, pins and env file alone', (t) => {
  const app = install(t, { ...legacy, FAIL: 'pull', LMS_IMAGE_PREFIX: '' });
  writeFileSync(app.state, 'LMS_VERSION=local\n');
  const result = app.upgrade('--keycloak-only');
  assert.notEqual(result.status, 0);
  assert.match(app.log(), /copy\npull keycloak/);
  assert.doesNotMatch(app.log(), /stop|create|up /);
  assert.doesNotMatch(result.stderr, /restore.sh|LMS_IMAGE_PREFIX|unbound variable/);
  assert.equal(readFileSync(app.file, 'utf8'), '');
  assert.equal(app.installed(), 'LMS_VERSION=local\n');
});

test('leaves a concurrent env edit intact without starting the apps', (t) => {
  const app = install(t, { ...legacy, FAIL: 'edit' });
  const result = app.upgrade('pr');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /env file changed/i);
  assert.equal(readFileSync(app.file, 'utf8'), 'OTHER=edited\n');
  assert.doesNotMatch(app.log(), /^up .* (api|web)$/m);
});

test('rejects unsafe env files before stopping anything', (t) => {
  for (const kind of [
    'symlink',
    'read-only',
    'conflicting',
    'duplicate',
    'legacy-conflict',
    'legacy-duplicate',
  ]) {
    const app = install(t, legacy);
    if (kind === 'symlink') {
      rmSync(app.file);
      symlinkSync(app.state, app.file);
      writeFileSync(app.state, '');
    } else if (kind === 'read-only') chmodSync(app.file, 0o444);
    else if (kind === 'legacy-conflict') writeFileSync(app.file, 'KEYCLOAK_DATA=private-fixture\n');
    else if (kind === 'legacy-duplicate')
      writeFileSync(app.file, 'KEYCLOAK_DATA=keycloak-data\n'.repeat(2));
    else if (kind === 'duplicate') writeFileSync(app.file, 'KEYCLOAK_DB=postgres\n'.repeat(2));
    else writeFileSync(app.file, 'KEYCLOAK_DB=private-fixture\n');
    const result = app.upgrade('pr');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /symlink|writable|read-only|KEYCLOAK_DB|KEYCLOAK_DATA/i);
    assert.doesNotMatch(result.stderr, /private-fixture/);
    assert.doesNotMatch(app.log(), /dump|pull|stop|create/);
  }
});

test('leaves a read-only or linked env file alone when it already selects Postgres', (t) => {
  for (const kind of ['read-only', 'symlink']) {
    const app = install(t);
    const content = 'KEYCLOAK_DB=postgres\n';
    writeFileSync(app.file, content);
    if (kind === 'symlink') {
      renameSync(app.file, app.file + '.managed');
      symlinkSync(app.file + '.managed', app.file);
    } else chmodSync(app.file, 0o400);
    const result = app.upgrade('pr');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(app.file, 'utf8'), content);
    assert.equal(lstatSync(app.file).isSymbolicLink(), kind === 'symlink');
  }
});

test('the saved restore script works from another directory after a relative env path', (t) => {
  const app = install(t, { ...legacy, FAIL: 'power' });
  assert.equal(app.upgradeInside('pr').signal, 'SIGKILL');
  const restore = app.restoreFrom('/');
  assert.equal(restore.status, 0, restore.stderr);
  assert.equal(readFileSync(join(app.dir, 'restored'), 'utf8'), 'original accounts');
  assert.ok(!existsSync(app.file + '.keycloak-pending'));
});

for (const layout of ['layer', 'volume']) {
  test(`a power cut during ${layout} import blocks retry before any Compose action`, (t) => {
    const app = install(t, { LEGACY: layout, FAIL: 'importpower' });
    assert.equal(app.upgrade('--keycloak-only').signal, 'SIGKILL');
    const before = app.log();
    assert.notEqual(app.upgrade('--keycloak-only').status, 0);
    assert.equal(app.log(), before);
    const recovery = app.restoreFrom('/');
    assert.equal(recovery.status, 0, recovery.stderr);
    assert.equal(app.upgrade('--keycloak-only').status, 0);
  });
}

test('a corrupt archive stops recovery before any changes', (t) => {
  const app = install(t, { ...legacy, FAIL: 'power' });
  assert.equal(app.upgrade('pr').signal, 'SIGKILL');
  writeFileSync(join(app.backup(), 'keycloak-h2.tar'), 'broken');
  const before = app.log();
  assert.notEqual(app.restoreFrom('/').status, 0);
  assert.equal(app.log(), before);
  assert.ok(existsSync(app.file + '.keycloak-pending'));
});

test('a Postgres install needs both the full backup and a rollback dump', (t) => {
  for (const FAIL of ['absent', 'pgdump']) {
    const app = install(t, { FAIL });
    const result = app.upgrade('pr');
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(app.log(), /^up |^cp |kc.sh .* import/m);
    if (FAIL === 'absent') {
      assert.doesNotMatch(app.log(), /stop|pull/);
      assert.doesNotMatch(result.stderr, /restore.sh/);
    } else assert.match(result.stderr, /docker start keycloak-id/);
  }
});

test('a power cut after publication blocks even a healthy-looking retry until recovery', (t) => {
  const app = install(t, { ...legacy, FAIL: 'power' });
  writeFileSync(app.file, 'DATA=private-fixture\n');
  assert.equal(app.upgrade('pr').signal, 'SIGKILL');
  assert.equal(readFileSync(app.file, 'utf8'), 'DATA=private-fixture\n');
  for (const file of readdirSync(app.dir).filter((name) => /^\.env\.\w+$/.test(name))) {
    assert.doesNotMatch(readFileSync(join(app.dir, file), 'utf8'), /private-fixture/);
  }
  const before = app.log();
  const retry = app.upgrade('--keycloak-only');
  assert.notEqual(retry.status, 0);
  assert.equal(app.log(), before);
  assert.ok(retry.stderr.includes(join(app.backup(), 'keycloak-h2.tar')));
  assert.doesNotMatch(retry.stderr, /compose .* start\b/);
  const recovery = app.recover(retry.stderr);
  assert.equal(recovery.status, 0, recovery.stderr);
  assert.equal(readFileSync(join(app.dir, 'restored'), 'utf8'), 'original accounts');
  assert.match(readFileSync(join(app.dir, 'images'), 'utf8'), /sha256:333\n$/);
  assert.equal(app.upgrade('pr').status, 0);
  assert.equal(readFileSync(app.file, 'utf8'), 'DATA=private-fixture\nKEYCLOAK_DB=postgres\n');
});

test('the Compose default matches the Dockerfile pin and fresh installs select Postgres', () => {
  const compose = readFileSync('deploy/compose/docker-compose.yml', 'utf8');
  const from = readFileSync('deploy/docker/keycloak.Dockerfile', 'utf8').match(
    /^FROM (quay\.io\/keycloak\/keycloak:\d+\.\d+\.\d+)(?: AS \w+)?$/m,
  );
  assert.ok(from);
  assert.equal(compose.match(/image: \$\{KEYCLOAK_IMAGE:-([^}]+)\}/)?.[1], from[1]);
  assert.match(
    compose,
    /KC_DB: \$\{KEYCLOAK_DB:\?[^}]*scripts\/upgrade\.sh[^}]*docs\/upgrade\.md\}/,
  );
  assert.match(readFileSync('.env.example', 'utf8'), /^KEYCLOAK_DB=postgres$/m);
  assert.doesNotMatch(compose, /KEYCLOAK_DATA|start-dev|keycloak-data/);
  assert.match(compose, /KC_DB_SCHEMA: keycloak/);
  assert.match(compose, /KC_DB_USERNAME: keycloak/);
  assert.match(compose, /KC_HTTP_ENABLED: 'true'/);
  assert.match(compose, /keycloak-db: \{ condition: service_completed_successfully \}/);
});

test('a failed readiness response with a healthy subcheck cannot publish the guard', () => {
  const compose = readFileSync('deploy/compose/docker-compose.yml', 'utf8');
  const response = compose.split('>&3 &&')[1].split('interval:')[0].replaceAll('$$', '$');
  for (const status of ['200', '200 OK', '503 Service Unavailable']) {
    const http = `HTTP/1.1 ${status}\r\n\r\n{"checks":[{"status":"UP"}]}`;
    const result = spawnSync('bash', ['-c', 'exec 3<<<"$1"; ' + response, 'health', http], {
      timeout: 2000,
    });
    assert.equal(result.status, status.startsWith('200') ? 0 : 1);
  }
});

for (const FAIL of ['empty', 'missing', 'zero', 'truncated', 'copy']) {
  test(`keeps the old Keycloak container on a failed H2 copy (${FAIL})`, (t) => {
    const app = install(t, { ...legacy, FAIL });
    const result = app.upgrade('pr');
    assert.notEqual(result.status, 0);
    assert.match(app.log(), /stop keycloak\ncp keycloak-id:/);
    assert.doesNotMatch(app.log(), /^(rm|create|up) /m);
    assert.match(result.stderr, /docker start keycloak-id/);
    assert.doesNotMatch(result.stderr, /docker cp - /);
    assert.ok(!existsSync(join(app.backup(), 'keycloak-h2.tar')));
    assert.equal(app.installed(), null);
  });
}

test('an occupied destination stops the migration before downtime', (t) => {
  const app = install(t, { ...legacy, FAIL: 'occupied' });
  const result = app.upgrade('pr');
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stderr, /restore.sh/);
  assert.doesNotMatch(app.log(), /^(stop|create|up|cp) |kc.sh .* import/m);
});

for (const FAIL of [
  'exporter',
  'extract',
  'export',
  'schema',
  'import',
  'missing_realm',
  'missing_user',
  'missing_group',
  'moved_group',
  'missing_otp',
  'missing_password',
]) {
  test(`failed ${FAIL} keeps the original H2 container and discards temporary data`, (t) => {
    const app = install(t, { ...legacy, FAIL });
    const result = app.upgrade('pr');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /docker start keycloak-id/);
    assert.doesNotMatch(app.log(), /RENAME TO keycloak|^up /m);
    assert.doesNotMatch(result.stdout + result.stderr + app.log(), /private-hash/);
    assert.match(app.log(), /volume rm scratch/);
    if (FAIL !== 'exporter') assert.match(app.log(), /rm -f exporter/);
    assert.ok(result.stderr.includes(join(app.backup(), 'keycloak-h2.tar')));
    const recovery = app.recover(result.stderr);
    assert.equal(recovery.status, 0, recovery.stderr);
    assert.match(app.log(), /start keycloak-id/);
    assert.ok(!existsSync(app.file + '.keycloak-pending'));
    assert.equal(app.installed(), null);
    for (const step of ['export', 'import'])
      assert.equal(existsSync(join(app.backup(), `keycloak-${step}.log`)), FAIL === step);
    if (/^missing|^moved|^import$/.test(FAIL))
      assert.match(app.log(), /DROP SCHEMA IF EXISTS kc_import_/);
    assert.equal(readFileSync(app.file, 'utf8'), '');
  });
}

for (const layout of ['layer', 'volume']) {
  test(`app rollback after ${layout} migration restores H2, closes the guard and permits retry`, (t) => {
    const app = install(t, { ...legacy, LEGACY: layout, FAIL: 'api' });
    const result = app.upgrade('pr');
    assert.notEqual(result.status, 0);
    const recovery = app.recover(result.stderr);
    assert.equal(recovery.status, 0, recovery.stderr);
    assert.match(app.log(), /stop web api keycloak\nrestore.*cp -a - new-id.*rollback/s);
    assert.doesNotMatch(readFileSync(app.file, 'utf8'), /KEYCLOAK_DB=/);
    assert.equal(app.upgrade('--keycloak-only').status, 0);
  });
}

test('interrupted Postgres upgrade restores only its schema and the old image before retry', (t) => {
  const app = install(t, { KC_IMAGE: 'sha256:333', FAIL: 'pgpower' });
  writeFileSync(app.file, 'KEYCLOAK_DB=postgres\n');
  assert.equal(app.upgrade('pr').signal, 'SIGKILL');
  const before = app.log();
  const retry = app.upgrade('pr');
  assert.equal(app.log(), before);
  assert.notEqual(retry.status, 0);
  const result = app.restoreFrom('/');
  assert.equal(result.status, 0, result.stderr);
  assert.match(app.log(), /pg-recovered/);
  assert.doesNotMatch(app.log(), /^restore$|^cp |kc.sh .* import/m);
  assert.match(readFileSync(join(app.dir, 'images'), 'utf8'), /sha256:333\n$/);
  assert.equal(app.upgrade('pr').status, 0);
});

for (const FAIL of ['promote', 'create', 'keycloak', 'database', 'wrong-image']) {
  test(`Keycloak failure (${FAIL}) prints runnable H2 recovery before replacing either app`, (t) => {
    const app = install(t, { ...legacy, FAIL });
    const result = app.upgrade('pr');
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(app.log(), /^up .* (api|web)$/m);
    assert.equal(app.installed(), null);
    assert.equal(readFileSync(app.file, 'utf8'), '');
    assert.match(result.stderr, /KEYCLOAK_DB=postgres.*KEYCLOAK_IMAGE=sha256:333/);
    assert.ok(result.stderr.includes(join(app.backup(), 'keycloak-h2.tar')));
    assert.doesNotMatch(result.stdout + result.stderr, /original accounts/);
    const before = app.log().length;
    const recovery = app.recover(result.stderr);
    assert.equal(recovery.status, 0, recovery.stderr);
    assert.match(readFileSync(join(app.dir, 'images'), 'utf8'), /sha256:333\n$/);
    assert.match(
      app.log().slice(before),
      /cp -a - new-id:\/opt\/keycloak\/data\nup .*--wait .*keycloak\n$/,
    );
    assert.doesNotMatch(app.log(), /^(restore|stop web api|up .* (api|web))$/m);
  });
}

test('missing, malformed or extra arguments fail before touching the stack', (t) => {
  const app = install(t);
  for (const args of [
    [],
    ['--force'],
    ['--other'],
    ['a', 'b'],
    ['a/b'],
    ['sha256:bad'],
    ['--force', '--keycloak-only'],
    ['--keycloak-only', 'pr'],
  ]) {
    const result = app.upgrade(...args);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /usage|version|digest/i);
  }
  assert.equal(app.log(), '');
});

test('refuses a missing or malformed registry prefix before backing up', (t) => {
  for (const LMS_IMAGE_PREFIX of ['', 'https://registry.example.org/path', 'user@host/path']) {
    const app = install(t, { LMS_IMAGE_PREFIX });
    assert.notEqual(app.upgrade('pr').status, 0);
    assert.doesNotMatch(app.log(), /dump|pull/);
  }
});

test('refuses an unusable version file before launching an upgrade', (t) => {
  const app = install(t);
  mkdirSync(app.state);
  assert.notEqual(app.upgrade('pr').status, 0);
  assert.doesNotMatch(app.log(), /dump|pull/);
  rmSync(app.state, { recursive: true });
  writeFileSync(app.state, 'LMS_VERSION=\n');
  assert.notEqual(app.upgrade('pr').status, 0);
  assert.doesNotMatch(app.log(), /dump|pull/);
});

test('force cannot bypass an unhealthy, stopped, absent or incomplete stack', (t) => {
  for (const rows of [
    [...stack.slice(1), { ...stack[0], Health: 'unhealthy' }],
    [...stack.slice(1), { ...stack[0], Health: 'starting' }],
    [...stack.slice(1), { ...stack[0], State: 'exited' }],
    stack.filter((row) => row.Service !== 'keycloak'),
    [],
  ]) {
    const app = install(t, { STACK: JSON.stringify(rows) });
    const result = app.upgrade('--force', 'pr');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /health/i);
    assert.match(result.stderr, /KEYCLOAK_DB=postgres docker compose .* start\b/);
    assert.doesNotMatch(result.stderr, /compose .* up\b/);
    assert.doesNotMatch(app.log(), /dump|pull|up /);
  }
});

test('the optional HTTPS proxy does not count as part of the stack, in any state', (t) => {
  for (const proxy of [
    { Service: 'proxy', State: 'running', Health: 'healthy' },
    { Service: 'proxy', State: 'exited', Health: '' },
  ]) {
    const app = install(t, { STACK: JSON.stringify([...stack, proxy]) });
    const result = app.upgrade('pr');
    assert.equal(result.status, 0, result.stderr);
  }
});

test('waits for a dependency still starting after both apps are ready', (t) => {
  const app = install(t, { FAIL: 'starting' });
  const result = app.upgrade('pr');
  assert.equal(result.status, 0, result.stderr);
  assert.match(app.log(), /wait\nps --format json/);
  assert.match(app.installed(), /LMS_VERSION=pr/);
});

test('orders numbered prereleases numerically and accepts a final release', (t) => {
  for (const target of ['v2.0.0-rc.2', 'v2.0.0']) {
    const app = install(t, { OLD_API: prefix + '/api:v2.0.0-rc.10' });
    const result = app.upgrade(target);
    if (target.endsWith('rc.2')) {
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /downgrade/);
    } else {
      assert.equal(result.status, 0, result.stderr);
    }
  }
});

test('refuses same versions and numeric downgrades, including prereleases, unless forced', (t) => {
  for (const version of ['v1.9.0', '1.9.0', 'v1.8.10', 'v1.9.0-rc.1']) {
    const app = install(t);
    const result = app.upgrade(version);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /--force/);
    assert.doesNotMatch(app.log(), /dump|pull/);
    assert.equal(app.upgrade(version, '--force').status, 0);
    assert.match(app.log(), /--force-recreate/);
  }
});

test('pins distinct API and web digests and refuses to repeat a digest', (t) => {
  const missing = install(t);
  assert.notEqual(missing.upgrade(digest).status, 0);
  assert.doesNotMatch(missing.log(), /dump/);
  const app = install(t, { LMS_WEB_DIGEST: webDigest });
  const result = app.upgrade(digest);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(app.installed().includes(`/api@${digest}`));
  assert.ok(app.installed().includes(`/web@${webDigest}`));
  assert.notEqual(app.upgrade(digest).status, 0);
});

test('a failed backup never pulls images or suggests restoring partial data', (t) => {
  const app = install(t, { FAIL: 'backup' });
  const result = app.upgrade('pr');
  assert.notEqual(result.status, 0);
  assert.match(app.log(), /dump\ncopy/);
  assert.doesNotMatch(app.log(), /pull|up /);
  assert.doesNotMatch(result.stderr, /restore.sh/);
  assert.equal(app.installed(), null);
});

for (const step of ['pull', 'interrupt', 'api', 'web', 'health', 'state']) {
  test(`${step === 'api' ? 'API startup migration' : step} failure stops and prints runnable recovery commands`, (t) => {
    const app = install(t, { FAIL: step });
    const result = app.upgrade('--force', 'v1.9.0');
    assert.notEqual(result.status, 0);
    assert.ok(result.stdout.includes(app.backup()));
    assert.match(result.stderr, /scripts\/restore.sh --yes/);
    assert.ok(result.stderr.includes(app.backup().replaceAll(' ', '\\ ')));
    assert.equal(app.installed(), null);
    if (step === 'pull' || step === 'interrupt') assert.doesNotMatch(app.log(), /^up /m);
    if (step === 'api') assert.doesNotMatch(app.log(), /^up .*web$/m);
    assert.doesNotMatch(app.log(), /restore/);
    const recovery = app.recover(result.stderr);
    assert.equal(recovery.status, 0, recovery.stderr);
    assert.match(app.log(), /stop web api keycloak\nrestore\n/);
    assert.match(app.log(), /image tag sha256:111 .*api:v1.9.0/);
    assert.ok(app.log().includes(`rollback v1.9.0 ${prefix}/api:v1.9.0 ${prefix}/web:v1.9.0`));
  });
}

test('preserves the last good pins and rolls back to the previous digest on migration failure', (t) => {
  const app = install(t, {
    OLD_API: `${prefix}/api@${digest}`,
    OLD_WEB: `${prefix}/web@${webDigest}`,
    FAIL: 'api',
  });
  const pins = `LMS_VERSION=${digest}\nLMS_API_IMAGE=${prefix}/api@${digest}\nLMS_WEB_IMAGE=${prefix}/web@${webDigest}\n`;
  writeFileSync(app.state, pins);
  const result = app.upgrade('v2');
  assert.notEqual(result.status, 0);
  assert.equal(app.installed(), pins);
  assert.equal(app.recover(result.stderr).status, 0);
  assert.doesNotMatch(app.log(), /image tag/);
  assert.ok(
    app.log().includes(`rollback ${digest} ${prefix}/api@${digest} ${prefix}/web@${webDigest}`),
  );
});

test('first upgrade of a source build can roll back to the local images', (t) => {
  const app = install(t, { OLD_API: 'open-lms-api', OLD_WEB: 'open-lms-web', FAIL: 'api' });
  const result = app.upgrade('main');
  assert.notEqual(result.status, 0);
  assert.equal(app.recover(result.stderr).status, 0);
  assert.match(app.log(), /rollback dev open-lms-api open-lms-web/);
});
