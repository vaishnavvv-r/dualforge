# Security Model

- Provider credentials remain server-side and are read from environment variables.
- Hugging Face output is parsed as a strict action protocol; arbitrary shell commands are not accepted.
- Workspace paths reject absolute paths, traversal, and `.dualforge` control-file mutation.
- Quality checks run through an allowlist and bounded timeout.
- Generated code must be executed by a separate authenticated executor service, never by the API process.
- Container execution should use non-root users, dropped capabilities, no-new-privileges, CPU/memory/PID limits, a read-only root filesystem where practical, and no network by default.
- Docker does not provide perfect isolation; gVisor, Firecracker, or a managed sandbox may be appropriate for higher-risk deployments.
- Logs must be scrubbed of credentials and sensitive environment values.
