# Back up and restore open-lms

Run `scripts/backup.sh` on the install you want to protect. It saves the whole LMS Postgres
database, including Keycloak accounts, password hashes and authenticators, and the current S3 files.
Protect the dump like a password. Save configuration and secrets separately,
with both [encryption keys](deploy.md#encryption-keys): without them, a restored database cannot open
its saved AI provider keys and LTI signing keys. After changing one, keep the old key for as long as
you keep a backup made with it. The backup
excludes Valkey, object versions, bucket policies and S3 metadata.

On an older H2 install, [run the upgrade](upgrade.md) to save H2 and move accounts to Postgres.
An external Keycloak on a different database needs its own backup.

**The nightly GitHub workflow tests recovery on a disposable stack.** Schedule a separate job on
your own infrastructure to keep backups of your data.

The [Compose upgrade script](upgrade.md) takes a backup before pulling images and prints the
restore and rollback commands if a later step fails.

## Take a backup

On the Compose host, use Bash, Docker Compose, AWS CLI v2, `jq`, GNU find and `sha256sum`.
Start the [development stack](../README.md#run-it-on-one-server-development-setup) with the
repo-root `.env`. If it lacks `KEYCLOAK_DB`, [upgrade first](upgrade.md). The upgrade runs
the backup for you. Do not add the setting by hand. Run these commands from the repo root.

The bucket must exist. The API makes it when it starts and it is missing.

Pause writes during the backup if database rows and files must represent the same instant.
PostgreSQL takes a consistent snapshot, then the script copies the bucket separately.

```bash
backup=$(scripts/backup.sh) && cat "$backup/manifest.json"
```

The script prints the completed folder path, for example `backups/20261222T021700Z-a1b2c3d4`.
It contains a custom-format `database.dump`, an `objects/` tree, `objects.sha256` with one
`sha256sum` line per object path, and `manifest.json` with the UTC `timestamp`, `db_sha256`,
`keycloak`, `object_count` and `objects_sha256` (the digest of `objects.sha256`).
Check that `keycloak` is true after migration. A failed copy returns a non-zero status. Only use
completed folders, never a `.partial.*` directory. Keys must map to relative file paths without
empty, `.` or `..` components.

### Configuration

Export overrides in the job environment. Compose reads its own env file. The scripts do not
source that file as shell code.

| Variable                                   | Default and use                                                                                                                                                                                                             |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BACKUP_DIR`                               | `backups/` at the repo root. Use a durable volume outside the checkout for scheduled jobs.                                                                                                                                  |
| `PGDATABASE`, `PGUSER`                     | Both default to `lms`.                                                                                                                                                                                                      |
| `COMPOSE_ENV_FILE`, `COMPOSE_PROJECT_NAME` | Repo-root `.env` and the Compose project's default `open-lms`. Use the same values as the running stack.                                                                                                                    |
| `PGHOST`                                   | Unset runs PostgreSQL clients inside the Compose `postgres` service. Set a host or socket directory to run local PostgreSQL 17 clients instead. Use libpq settings such as `PGPORT` and `PGPASSFILE` for these connections. |
| `S3_ENDPOINT`, `S3_BUCKET`                 | `http://127.0.0.1:8333` and `lms`. From inside the Compose network use `http://storage:8333`.                                                                                                                               |
| `S3_ANONYMOUS`, `AWS_DEFAULT_REGION`       | `true` and `us-east-1` for development. Set `S3_ANONYMOUS=false` for authenticated storage and supply credentials through the AWS CLI credential chain.                                                                     |

Keep passwords and keys out of command lines, URLs and logs. The backup job needs database read
access and permission to list and read bucket objects. Use TLS for remote connections.

## Schedule and retain backups

For cron, create a private directory on a mounted backup volume and give the job user access to
Docker, the repo and the required tools. This example runs at 02:17 in the host's time zone.

```cron
PATH=/usr/local/bin:/usr/bin:/bin
BACKUP_DIR=/var/backups/open-lms
17 2 * * * cd /opt/open-lms && flock -n "$BACKUP_DIR/.lock" scripts/backup.sh
```

For Kubernetes, build a job image with the scripts in `/app/scripts`, PostgreSQL 17 clients and
the host tools listed above except Docker. Replace the example image and claim. Provide
`PGHOST`, database credentials and `S3_ENDPOINT` in the referenced Secret. Use a workload identity
or supply AWS credentials there for authenticated storage.

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: open-lms-backup
spec:
  schedule: '17 2 * * *'
  timeZone: Etc/UTC
  concurrencyPolicy: Forbid
  jobTemplate:
    spec:
      template:
        spec:
          restartPolicy: Never
          containers:
            - name: backup
              image: registry.example.org/open-lms-backup:1
              command: [/app/scripts/backup.sh]
              envFrom:
                - secretRef: { name: open-lms-backup }
              env:
                - { name: BACKUP_DIR, value: /backups }
                - { name: S3_ANONYMOUS, value: 'false' }
              volumeMounts:
                - { name: backups, mountPath: /backups }
          volumes:
            - name: backups
              persistentVolumeClaim: { claimName: open-lms-backups }
```

Monitor exit codes and alert if a scheduled backup is missing. The scripts never prune backups.
For example, keep 14 daily and 8 weekly copies using a storage lifecycle policy. Encrypt them at
rest, keep a separate off-site copy and test a restore before expiring older copies.

## Restore

1. Choose a trusted backup and check the target database, bucket and Compose project. Take a
   fresh backup of the current state if possible. Stop writers and leave PostgreSQL and S3 running.
   Ensure the destination bucket exists. Restore to an empty bucket for an exact file set.
2. Use the original database name and ensure its roles exist. On a fresh Compose host,
   start Postgres and run the `keycloak-db` job first to create the `keycloak` login.
   The restore user needs access to the `postgres` maintenance database. It must be able to
   disconnect sessions, drop and create the LMS database and write to the bucket.
3. Run the following with the chosen path, or pass a folder name relative to `BACKUP_DIR`.

   ```bash
   compose=(docker compose -f deploy/compose/docker-compose.yml --env-file .env)
   if [[ -f .env.installed ]]; then
     compose+=(-f deploy/compose/images.yml --env-file .env.installed)
   fi
   "${compose[@]}" stop api keycloak
   scripts/restore.sh --yes backups/20261222T021700Z-a1b2c3d4
   ```

   Without `--yes` the script refuses to run. It checks the dump digest, Keycloak tables,
   object count, paths and digests, database name and bucket access. It then recreates the
   database with `pg_restore --create --clean --if-exists` and overwrites the saved object keys.
   Other keys remain in the bucket.

   **Backups from before Keycloak moved to Postgres have no sign-in accounts.** The script refuses
   to restore one over a database that has accounts, because that would delete all of them. Use
   a newer backup if you can. Add `--delete-accounts` only if you will bring the accounts back
   from another source straight after, as the [upgrade rollback](upgrade.md#if-an-upgrade-fails)
   does from its saved H2 archive.

4. If either stage fails, keep writes paused, resolve the error and rerun the restore from a
   verified copy. The two stores do not roll back together. After success, restart the API and
   Keycloak. Check sign-in, readiness, a known LMS record and a downloaded file before resuming traffic.

   ```bash
   "${compose[@]}" up -d --wait api keycloak
   curl -fsS http://localhost:4000/ready
   ```

## Rehearse recovery

Run `scripts/__tests__/backup-restore-test.sh` with Docker Compose 2.24.4 or later, Python 3 and OpenSSL. It builds
an isolated stack, adds an account, an organisation and a file, backs them up and deletes them.
After restore it signs in with the same password and checks the user ID, row and file bytes. It also
checks that restore refuses missing confirmation, a corrupt dump or a damaged object.
It removes its volumes and temporary backup on exit. The same test runs at 02:17 UTC nightly,
on relevant pull requests and on manual dispatch in [backup.yml](../.github/workflows/backup.yml).
