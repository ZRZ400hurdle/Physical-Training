#!/usr/bin/env python3
"""Check Access before deployment; credentials stay outside the project."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
WRANGLER = '4.168.0'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Check Access and anonymous requests without deploying')
    args = parser.parse_args()
    config = json.loads((ROOT / 'cloudflare-access.json').read_text())
    deployment = json.loads((ROOT / 'wrangler.jsonc').read_text())
    if (deployment.get('name') != 'physical-training'
            or deployment.get('workers_dev') is not True
            or deployment.get('preview_urls') is not False
            or deployment.get('assets', {}).get('directory') != './site'
            or deployment.get('routes')):
        raise ValueError('Deployment configuration differs from the protected static website')
    env = os.environ.copy()
    credentials_path = Path.home() / '.config/cloudflare/credentials.json'
    credentials = json.loads(credentials_path.read_text()) if credentials_path.exists() else {}
    account = env.get('CLOUDFLARE_ACCOUNT_ID') or credentials.get('account_id')
    if env.get('CLOUDFLARE_API_TOKEN'):
        headers = {'Authorization': 'Bearer ' + env['CLOUDFLARE_API_TOKEN']}
    else:
        key = env.get('CLOUDFLARE_API_KEY') or credentials.get('api_key')
        email = env.get('CLOUDFLARE_EMAIL') or credentials.get('email')
        if not key or not email:
            raise ValueError('Missing Cloudflare credentials')
        headers = {'X-Auth-Email': email, 'X-Auth-Key': key}
        env.update(CLOUDFLARE_API_KEY=key, CLOUDFLARE_EMAIL=email)
    if not account:
        raise ValueError('Missing Cloudflare account ID')
    env.update(CLOUDFLARE_ACCOUNT_ID=account, WRANGLER_SEND_METRICS='false')

    def api(path):
        request = urllib.request.Request(
            f'https://api.cloudflare.com/client/v4/accounts/{account}{path}',
            headers={**headers, 'User-Agent': 'Physical-Training-Deploy/1.0'})
        with urllib.request.urlopen(request, timeout=30) as response:
            data = json.load(response)
        if not data.get('success'):
            raise ValueError('Cloudflare API failed')
        return data['result']

    idp = api('/access/identity_providers/' + config['identity_provider_id'])
    if idp['type'] != 'onetimepin':
        raise ValueError('Expected email verification code login')
    worker = next((worker for worker in api('/workers/scripts')
                   if worker.get('id') == deployment['name']), None)
    if not worker or worker.get('tag') != config['worker_id']:
        raise ValueError('Worker identity differs from the Access configuration')
    for field in ('hostname_application_id', 'worker_application_id'):
        app = api('/access/apps/' + config[field])
        if app.get('type') != 'self_hosted' or app.get('allowed_idps') != [idp['id']]:
            raise ValueError('Unexpected Access application or identity provider')
        if field == 'hostname_application_id' and app.get('domain') != config['hostname']:
            raise ValueError('Access hostname mismatch')
        if field == 'worker_application_id' and app.get('destinations') != [
                {'type': 'worker', 'worker_id': config['worker_id']}]:
            raise ValueError('Worker Access destination mismatch')
        policies = app.get('policies', [])
        if len(policies) != 1 or policies[0]['decision'] != 'allow':
            raise ValueError('Expected exactly one allow policy, without bypass')
        rules = policies[0].get('include', [])
        expected = [{'email': {'email': email}} for email in config['allowed_emails']]
        if sorted(rules, key=json.dumps) != sorted(expected, key=json.dumps):
            raise ValueError('Access email whitelist differs from deployment configuration')
    print('Access verified: only the two configured emails can sign in.', flush=True)
    if not args.check:
        subprocess.run([sys.executable, 'scripts/build.py'], cwd=ROOT, check=True)
        subprocess.run(['npx', '--yes', f'wrangler@{WRANGLER}', 'deploy'],
                       cwd=ROOT, env=env, check=True)
    settings = api('/workers/scripts/physical-training/subdomain')
    if not settings.get('enabled') or settings.get('previews_enabled'):
        raise ValueError('Expected production URL enabled and preview URLs disabled')

    for path in ('/', '/index.html', '/app.js', '/typing.js', '/training.js', '/data.js', '/styles.css', '/cloud-sync.js', '/api/me', '/api/state', '/api/backups'):
        for forged in (False, True):
            command = ['curl', '--silent', '--show-error', '--max-time', '30',
                       '--retry', '2', '--retry-all-errors', '--retry-delay', '1',
                       '--output', os.devnull, '--write-out', '%{http_code}\n%{redirect_url}',
                       '--user-agent', 'Physical-Training-Access-Check/1.0']
            if forged:
                for header in ['Cookie: CF_Authorization=invalid',
                               'Cf-Access-Authenticated-User-Email: ' + config['allowed_emails'][0],
                               'Cf-Access-Jwt-Assertion: invalid']:
                    command.extend(['--header', header])
            command.append('https://' + config['hostname'] + path)
            result = subprocess.run(command, capture_output=True, text=True, check=True)
            status, redirect = result.stdout.split('\n', 1)
            location = urllib.parse.urlparse(redirect)
            if status != '302' or location.hostname != config['team_domain']:
                raise ValueError(f'Expected Access login redirect for {path}: HTTP {status}')
    print('Anonymous and forged-cookie requests to frontend assets and /api/me require Access login.')
    print('https://' + config['hostname'])


if __name__ == '__main__':
    main()
