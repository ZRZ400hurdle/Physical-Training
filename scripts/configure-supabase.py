#!/usr/bin/env python3
"""Validate a server-only Supabase key and store it directly in Cloudflare Secrets."""
import argparse
import base64
from datetime import datetime, timezone
import getpass
import json
from pathlib import Path
import re
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE_ID = '7b1e7100-0000-4000-8000-000000000001'
MEMBERS = {'y6756428@gmail.com': 'owner', 'rz3137007@gmail.com': 'editor'}


def request_json(url, *, method='GET', headers=None, body=None):
    request = urllib.request.Request(url, method=method,
        headers={'User-Agent': 'Physical-Training-Setup/1.0', **(headers or {})},
        data=json.dumps(body).encode() if body is not None else None)
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--project-ref', required=True)
    args = parser.parse_args()
    if not re.fullmatch('[a-z]{20}', args.project_ref):
        raise ValueError('Invalid Supabase project reference')
    endpoint = f'https://{args.project_ref}.supabase.co'
    print('Existing Supabase server secret will be validated and stored in Cloudflare Secrets only.', flush=True)
    print('No key is written into project files, terminal output or shell history.', flush=True)
    secret = getpass.getpass('Paste the existing Supabase secret/service_role key (input hidden): ').strip()
    if not secret.startswith('sb_secret_'):
        try:
            segment = secret.split('.')[1]
            payload = json.loads(base64.urlsafe_b64decode(segment + '=' * (-len(segment) % 4)))
        except (ValueError, IndexError, TypeError):
            raise ValueError('Expected a server secret or legacy service_role key') from None
        if payload.get('role') != 'service_role':
            raise ValueError('A publishable/anon key cannot configure the backend')
    headers = {'apikey': secret, 'Content-Type': 'application/json'}
    if not secret.startswith('sb_secret_'):
        headers['Authorization'] = 'Bearer ' + secret
    contexts = {}
    for email, role in MEMBERS.items():
        context = request_json(endpoint + '/rest/v1/rpc/training_workspace_context', method='POST',
            headers=headers, body={'p_actor_email': email})
        if context.get('workspace_id') != WORKSPACE_ID or context.get('role') != role or context.get('schema_version') != 1:
            raise ValueError('Remote workspace configuration differs from the expected setup')
        contexts[email] = {'role': role, 'member_id': context['member_id']}
    try:
        request_json(endpoint + '/rest/v1/rpc/training_workspace_context', method='POST',
            headers=headers, body={'p_actor_email': 'not-a-member@example.invalid'})
    except urllib.error.HTTPError as error:
        if error.code != 403:
            raise ValueError('Unexpected non-member rejection response') from None
    else:
        raise ValueError('Non-member access was not denied')
    print('Verified schema v1, both approved members and rejection of non-members.', flush=True)
    credentials = json.loads((Path.home() / '.config/cloudflare/credentials.json').read_text())
    result = request_json('https://api.cloudflare.com/client/v4/accounts/' + credentials['account_id']
        + '/workers/scripts/physical-training/secrets', method='PUT',
        headers={'X-Auth-Email': credentials['email'], 'X-Auth-Key': credentials['api_key'],
                 'Content-Type': 'application/json'},
        body={'name': 'SUPABASE_SECRET_KEY', 'type': 'secret_text', 'text': secret})
    if not result.get('success'):
        raise ValueError('Cloudflare did not confirm saving the secret')
    secret = None
    metadata = {'project_ref': args.project_ref, 'url': endpoint, 'workspace_id': WORKSPACE_ID,
                'schema_version': 1, 'members': contexts,
                'cloudflare_worker': 'physical-training', 'secret_binding': 'SUPABASE_SECRET_KEY',
                'verified_at': datetime.now(timezone.utc).isoformat()}
    (ROOT / 'supabase/project.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + '\n')
    deployment_path = ROOT / 'wrangler.jsonc'
    deployment = json.loads(deployment_path.read_text())
    deployment.setdefault('vars', {})['SUPABASE_URL'] = endpoint
    deployment_path.write_text(json.dumps(deployment, ensure_ascii=False, indent=2) + '\n')
    print('Saved SUPABASE_SECRET_KEY in Cloudflare Secrets; saved only non-secret project metadata locally.', flush=True)


if __name__ == '__main__':
    try:
        main()
    except urllib.error.HTTPError as error:
        raise SystemExit(f'Remote setup request failed: HTTP {error.code}; key was not printed.')
    except (ValueError, urllib.error.URLError) as error:
        if isinstance(error, urllib.error.URLError):
            raise SystemExit('Setup network request failed; key was not printed.')
        raise SystemExit(str(error))
