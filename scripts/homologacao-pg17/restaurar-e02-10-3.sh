#!/bin/sh
set -eu
umask 077

base=/tmp/neia-e02103
cd "$base"
export PGHOST="$base/socket" PGUSER=supabase_admin PGDATABASE=postgres PGCLIENTENCODING=UTF8 PGTZ=UTC
unset PGPASSWORD PGSERVICE PGSERVICEFILE PGHOSTADDR PGPORT PGOPTIONS
export PGPASSFILE="$base/sem-arquivo-de-senha"

case "$(pg_restore --version)" in
  *' 17.'*) ;;
  *) echo 'PostgreSQL 17 exigido.' >&2; exit 1 ;;
esac

for ext in pg_cron supabase_vault pg_stat_statements pgcrypto uuid-ossp; do
  test -f "$(pg_config --sharedir)/extension/$ext.control"
done

mkdir -m 700 "$PGHOST"
initdb -D "$base/data" -U supabase_admin --encoding=UTF8 --locale=C \
  --auth-local=peer --auth-host=scram-sha-256 --no-instructions >"$base/init.log" 2>&1
printf '%s\n' 'local all supabase_admin peer map=neia_restore' 'local all all reject' >"$base/data/pg_hba.conf"
printf '%s\n' 'neia_restore postgres supabase_admin' >"$base/data/pg_ident.conf"

# O dump exige pg_cron e pg_stat_statements carregados e o pg_cron só aceita
# CREATE EXTENSION no banco configurado em cron.database_name. A execução de
# jobs permanece desligada durante todo o ensaio.
pg_ctl -D "$base/data" -l "$base/postgres.log" \
  -o "-c listen_addresses='' -c unix_socket_directories=$PGHOST -c unix_socket_permissions=0700 -c shared_preload_libraries=pg_cron,pg_stat_statements -c cron.database_name=postgres -c cron.launch_active_jobs=off -c wal_level=logical" \
  -w -t 45 start >"$base/start.log" 2>&1

psql_checked() {
  psql -X -w -v ON_ERROR_STOP=1 "$@"
}

assert_cluster() {
  checked=$(psql_checked -d template1 -Atc "
    SELECT current_setting('data_directory') = '$base/data'
       AND current_setting('server_version_num')::integer BETWEEN 170000 AND 179999
       AND inet_server_addr() IS NULL
       AND current_setting('listen_addresses') = ''
       AND current_setting('cron.database_name') = 'postgres'
       AND EXISTS (SELECT 1 FROM pg_settings WHERE name='cron.launch_active_jobs'
                      AND setting='off' AND source='command line')
       AND EXISTS (SELECT 1 FROM pg_roles WHERE oid=10 AND rolname='supabase_admin');")
  test "$checked" = t
}
assert_cluster

pg_restore --list "$base/database-full.dump" >"$base/source.list"
test "$(grep -Ec '^[0-9]+; [0-9]+ [0-9]+ TABLE DATA ' "$base/source.list")" = 147
test "$(grep -Ec '^[0-9]+; [0-9]+ [0-9]+ SUBSCRIPTION ' "$base/source.list" || true)" = 0
for entry in 'cron job ' 'cron job_run_details ' 'vault secrets '; do
  grep -F " TABLE DATA $entry" "$base/source.list" >/dev/null
done
pg_restore --create --schema-only --file="$base/source.schema" "$base/database-full.dump"
pg_restore --data-only --file="$base/source.data" "$base/database-full.dump"

# A identidade inicial é o grantor original do pg_dumpall. O próprio initdb
# criou esse papel. Somente sua instrução CREATE redundante é omitida da cópia.
test "$(grep -xc 'CREATE ROLE supabase_admin;' "$base/roles-no-passwords.sql")" = 1
sed '/^CREATE ROLE supabase_admin;$/d' "$base/roles-no-passwords.sql" >"$base/roles-replay.sql"
psql_checked -d template1 --single-transaction -f "$base/roles-replay.sql" >"$base/roles.log" 2>&1

# A substituição é limitada ao banco vazio que o initdb acabou de criar. O
# agendador do pg_cron mantém uma sessão nesse banco; FORCE encerra somente
# essa sessão local e descartável antes do replay.
fresh=$(psql_checked -d postgres -Atc "
  SELECT NOT EXISTS (SELECT 1 FROM pg_namespace
    WHERE nspname NOT IN ('pg_toast','pg_catalog','public','information_schema'))
    AND NOT EXISTS (SELECT 1 FROM pg_class WHERE relnamespace='public'::regnamespace);")
test "$fresh" = t
assert_cluster
psql_checked -d template1 -c 'DROP DATABASE postgres WITH (FORCE)' >"$base/drop-empty.log" 2>&1

# O pg_restore só aplica as entradas de banco com --create. Como o banco é
# recriado aqui, as instruções são extraídas do próprio dump e reaplicadas.
awk '/^-- Name: postgres; Type: DATABASE;/{f=1;next} f&&/^-- Name: /{exit} f' "$base/source.schema" \
  | grep -E '^(CREATE DATABASE|ALTER DATABASE postgres OWNER TO )' >"$base/db-create.sql"
test "$(wc -l <"$base/db-create.sql")" = 2
psql_checked -d template1 -f "$base/db-create.sql" >"$base/db-create.log" 2>&1

# Os schemas das extensões são criados antes das extensões para que cada
# extensão pertença ao papel que a criou na origem.
psql_checked -d postgres >"$base/schemas.log" 2>&1 <<'SQL'
CREATE SCHEMA extensions AUTHORIZATION postgres;
CREATE SCHEMA vault AUTHORIZATION supabase_admin;
SQL

# pgcrypto, uuid-ossp e pg_stat_statements pertencem a postgres na origem;
# pg_cron e supabase_vault pertencem a supabase_admin. O proprietário da
# extensão define o dono dos membros e o registro de privilégios iniciais.
psql_checked -d postgres >"$base/extensions.log" 2>&1 <<'SQL'
ALTER ROLE postgres SUPERUSER;
SET ROLE postgres;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements WITH SCHEMA extensions;
RESET ROLE;
ALTER ROLE postgres NOSUPERUSER;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS supabase_vault WITH SCHEMA vault;
SQL

grep -vE ' SCHEMA - (extensions|vault) ' "$base/source.list" >"$base/rest.list"
test "$(wc -l <"$base/rest.list")" = "$(( $(wc -l <"$base/source.list") - 2 ))"
pg_restore --exit-on-error --no-subscriptions --no-acl -L "$base/rest.list" -d postgres \
  "$base/database-full.dump" >"$base/restore.log" 2>&1
assert_cluster

awk '/^-- Name: DATABASE postgres; Type: COMMENT;/{f=1;next} f&&/^-- Name: /{exit} f' "$base/source.schema" \
  | grep '^COMMENT ON DATABASE' >"$base/db-comment.sql"
awk '/^-- Name: postgres; Type: DATABASE PROPERTIES;/{f=1;next} f&&/^-- Name: /{exit} f' "$base/source.schema" \
  | grep '^ALTER DATABASE' >"$base/db-props.sql"
awk '/^-- Name: DATABASE postgres; Type: ACL;/{f=1;next} f&&/^-- Name: /{exit} f' "$base/source.schema" \
  | grep -E '^(GRANT|REVOKE)' >"$base/db-acl.sql"
for f in db-comment.sql db-props.sql db-acl.sql; do
  test -s "$base/$f"
  psql_checked -d postgres -f "$base/$f" >>"$base/database-entries.log" 2>&1
done

# Segunda passagem: somente ACLs e privilégios padrão.
grep -E '^;| ACL ' "$base/source.list" >"$base/acl.list"
pg_restore --exit-on-error --no-subscriptions -L "$base/acl.list" -d postgres \
  "$base/database-full.dump" >>"$base/restore.log" 2>&1
assert_cluster

pg_dump -w --create --schema-only --file="$base/restored.schema" postgres
pg_dump -w --data-only --file="$base/restored.data" postgres
pg_dumpall -w --roles-only --no-role-passwords --file="$base/restored.roles"

psql_checked -At >"$base/catalog.json" <<'SQL'
SELECT jsonb_build_object(
  'postgres',current_setting('server_version'),
  'cron_launch_active_jobs',current_setting('cron.launch_active_jobs'),
  'bootstrap_grantor',(SELECT rolname FROM pg_roles WHERE oid=10),
  'memberships_supabase_admin',(SELECT count(*) FROM pg_auth_members WHERE grantor=10),
  'extensions',(SELECT jsonb_object_agg(extname,extversion) FROM pg_extension),
  'cron_jobs',(SELECT count(*) FROM cron.job),
  'cron_runs',(SELECT count(*) FROM cron.job_run_details),
  'vault_records',(SELECT count(*) FROM vault.secrets),
  'ledger',(SELECT count(*) FROM supabase_migrations.schema_migrations),
  'ledger_last',(SELECT max(version) FROM supabase_migrations.schema_migrations),
  'policies',(SELECT count(*) FROM pg_policies),
  'fk',(SELECT count(*) FROM pg_constraint WHERE contype='f'),
  'invalid_indexes',(SELECT count(*) FROM pg_index WHERE NOT indisvalid),
  'source_unvalidated',(SELECT jsonb_agg(conname ORDER BY conname) FROM pg_constraint WHERE NOT convalidated),
  'pdv_0145_md5',md5(pg_get_functiondef('public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)'::regprocedure))
);
SQL

assert_cluster
printf '%s\n' 'REPLAY_COMPLETO_AGUARDANDO_COMPARACAO'
