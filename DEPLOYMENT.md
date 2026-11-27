# Deployment

Deploy the API and worker as separate Render services, PostgreSQL and Redis as managed services, and the Docker execution service on a restricted VM. Do not mount the Docker socket into Render and do not expose the Docker Engine API publicly.

Set variables from `.env.example` in each service's secret manager. Store generated artifacts in external object storage rather than relying on an ephemeral container filesystem. Verify `/health`, migrations, queue connectivity, executor authentication, and graceful shutdown before sending traffic.
