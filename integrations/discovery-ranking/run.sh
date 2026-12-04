#!/usr/bin/env bash
set -Eeuo pipefail

ADMIN_CONTAINER="${LETTERPAD_ADMIN_CONTAINER:-letterpad-prod-admin}"
exec 9>/tmp/letterpad-discovery-ranking.lock
flock -n 9 || exit 0

timeout 90s docker exec -i "$ADMIN_CONTAINER" node - <<'JS'
(async () => {
  const secret = process.env.CRON_SECRET || process.env.LETTERPAD_SSO_SECRET;
  if (!secret) throw new Error('Ranking job is not configured');
  const response = await fetch('http://127.0.0.1:3000/api/cron/1h/trending', {
    headers: { Authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(60000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error(`Ranking job returned ${response.status}`);
  console.log(JSON.stringify(await response.json()));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
JS
