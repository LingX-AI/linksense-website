# Deployment

The marketing site runs as a pull-only Docker Compose service on two hosts. `linksense.org` is served by the production host; the dev server keeps a separate preview deployment.

| | Production | Dev server |
| --- | --- | --- |
| URL | <https://linksense.org/> | <http://192.168.2.210:19010/> |
| Host | `c-ciss-prod-server` (`root@47.239.171.167`) | `linksense-dev-server` (`root@192.168.2.210`) |
| Compose file | `/root/devops/linksense-website-staging/docker-compose.yml` | `/root/devops/linksense-website/docker-compose.yml` |
| Compose project / service | `linksense-website-staging` / `web` | `linksense-website` / `web` |
| Port | `127.0.0.1:39032:3000` | `19010:3000` |

Host Nginx on `c-ciss-prod-server` proxies `/` and the non-documentation routes to `127.0.0.1:39032`; `/doc/` and its assets are proxied to the static documentation container on `127.0.0.1:39031`.

Runtime: Nitro node-server, `NITRO_HOST=0.0.0.0`, `NITRO_PORT=3000`. Restart policy: `unless-stopped`; json-file logs, 10 MB × 3. Image: `ghcr.io/lingx-ai/linksense-website` (public GHCR package), tags `latest` and `sha-<full commit>`, linux/amd64. Build: `.github/workflows/publish-image.yml` on every push to `main`.

The compose file pins a `sha-` tag. Do not build on the server and do not deploy `latest` in production; use the immutable commit tag and keep the previous compose file for rollback.

## Update production

1. Push the commit to `main`. On this Mac GitHub pushes go through the local proxy:

   ```bash
   HTTPS_PROXY=http://127.0.0.1:7890 HTTP_PROXY=http://127.0.0.1:7890 ALL_PROXY=http://127.0.0.1:7890 git push origin main
   ```

   Add `-c http.version=HTTP/1.1` if the push fails over HTTP/2.

2. Wait for the image job to succeed (it pushes `:sha-<full commit>` and `:latest`):

   ```bash
   gh run list --workflow publish-image.yml --limit 1
   gh run watch <run-id> --exit-status
   ```

3. Deploy that tag on `c-ciss-prod-server`. Back up the current compose first, then replace the image tag:

   ```bash
   ssh root@47.239.171.167
   cd /root/devops/linksense-website-staging
   cp -n docker-compose.yml docker-compose.yml.bak-<previous-sha>
   sed -i 's|ghcr.io/lingx-ai/linksense-website:sha-[0-9a-f]*|ghcr.io/lingx-ai/linksense-website:sha-<full commit>|' docker-compose.yml
   docker compose pull web
   docker compose up -d web
   docker compose ps
   ```

4. Verify the new build rather than only the container status:

   ```bash
   curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:39032/
   curl -fsS -o /dev/null -w '%{http_code}\n' https://linksense.org/zh
   curl -fsS https://linksense.org/ | grep -o 'linksense-lockup-light.png' | head -1
   curl -s -o /dev/null -w '%{http_code}\n' -H 'Range: bytes=0-255' https://linksense.org/media/product-demo.mp4
   docker compose logs --tail=20 web
   ```

   Expect 200s, the current logo/asset paths in the HTML, a 206 for the video range, and a listening log line. Check <https://linksense.org/> from outside the host as well.

## Rollback

The previous image is kept locally. Restore the backed-up compose file (or set its `image:` back to the previous `sha-` tag) and recreate the service:

```bash
   cd /root/devops/linksense-website-staging
cp docker-compose.yml.bak-<previous-sha> docker-compose.yml
docker compose up -d web
```

Do not run host-wide `docker system prune`; other stacks share this host on ports 19000/19001/19090/19443.

## Notes

- The GHCR package is public; anonymous `docker compose pull` works. The local `gh` token has no `read:packages` scope, so do not rely on `gh api` to inspect or change package visibility — use an anonymous pull or the GitHub UI.
- Compose file history: `docker-compose.yml.bak-<sha>` is the rollback config for that tag.
- The dev-server deployment on `192.168.2.210:19010` is updated separately from the production deployment and is not changed by the production steps above.
