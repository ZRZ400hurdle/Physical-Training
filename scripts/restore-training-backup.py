#!/usr/bin/env python3
"""Verify a WebDAV backup and generate restoration SQL for a NEW EMPTY database."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TABLES = {'schema_versions','workspaces','workspace_members','workspace_settings','athletes','plans','plan_branches','plan_commits','plan_days','plan_items','plan_commit_changes','training_sessions','training_entries','audit_events','sync_changes','mutation_receipts','import_batches','app_state','backup_runs'}

def restore_sql(backup):
    if backup.get('format') != 'physical-training-backup-v1' or backup.get('schema_version') != 2:
        raise ValueError('Unsupported backup format')
    tables = backup['tables']
    if set(tables) != TABLES or any(not isinstance(rows, list) for rows in tables.values()):
        raise ValueError('Missing or unexpected tables')
    # Execute reviewed repository migrations, never executable text supplied inside a backup.
    sql = '-- RESTORE ONLY INTO A NEW EMPTY DATABASE; existing schema causes an error.\nset standard_conforming_strings=on;\n'
    sql += '\n'.join(p.read_text() for p in sorted((ROOT / 'supabase/migrations').glob('*.sql')))
    sql += '''\nbegin;
do $$ declare c record; begin
 for c in select conrelid::regclass as tab,conname from pg_constraint where contype='f' and connamespace='training'::regnamespace loop
  execute format('alter table %s alter constraint %I deferrable initially deferred',c.tab,c.conname);
 end loop;
end $$;
set constraints all deferred;
'''
    sql += 'truncate table ' + ','.join('training.'+name for name in sorted(TABLES)) + ';\n'
    for name, rows in sorted(tables.items()):
        data = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).replace("'", "''")
        sql += f"insert into training.{name} select * from jsonb_populate_recordset(null::training.{name}, '{data}'::jsonb);\n"
    sql += '''set constraints all immediate;
do $$ declare c record; begin
 for c in select conrelid::regclass as tab,conname from pg_constraint where contype='f' and connamespace='training'::regnamespace loop
  execute format('alter table %s alter constraint %I not deferrable initially immediate',c.tab,c.conname);
 end loop;
end $$;
commit;
'''
    return sql

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('backup', type=Path)
    parser.add_argument('--manifest', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    data = args.backup.read_bytes()
    manifest = json.loads(args.manifest.read_text())
    if hashlib.sha256(data).hexdigest() != manifest['sha256'] or len(data) != manifest['bytes']:
        raise ValueError('Backup checksum or size does not match manifest')
    backup = json.loads(gzip.decompress(data))
    if {k:len(v) for k,v in backup['tables'].items()} != manifest['table_counts']:
        raise ValueError('Backup table counts do not match manifest')
    sql = restore_sql(backup)
    with args.output.open('x') as stream:
        args.output.chmod(0o600)
        stream.write(sql)
    print(f'Verified {len(backup["tables"])} tables; restoration SQL generated for a NEW EMPTY database.')

if __name__ == '__main__':
    main()
