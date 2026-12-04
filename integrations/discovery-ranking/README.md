# Daily discovery ranking

Run `run.sh` on the Letterpad Docker host daily at 07:15 Europe/Berlin:

```cron
15 7 * * * /home/abhishek.saha/letterpad-migration/production-private/discovery-ranking/run.sh 2>&1 | /usr/bin/logger -t letterpad-ranking
```

The runner calls the existing internal trending-job endpoint using the container's
`CRON_SECRET`, or its existing SSO secret when no cron-specific secret is set.
It does not print or copy credentials. The legacy endpoint path contains `1h`;
the host cron above controls the actual daily frequency.

The job queries GA4 seven-day active users and atomically replaces `Trending`.
The existing `views` column holds that active-user score. It does not update
editorial `FeaturedWeek` records. A successful empty report clears the ranking;
GA failures leave the previous snapshot unchanged. The homepage only reads the
database and ignores snapshots older than 48 hours, falling back to discovery.
The five-reader minimum and six-story requirement still apply.

After deploying the admin app, run the script once to initialize the snapshot.
No database migration is needed. Container restarts and deployments do not
remove the saved database result or the host's cron schedule.
