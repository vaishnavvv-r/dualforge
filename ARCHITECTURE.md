# DualForge Architecture

DualForge retains a CLI orchestration core and adds provider, execution-service, API, worker, and frontend boundaries incrementally.

```mermaid
flowchart LR
  CLI[CLI] --> Core[Orchestrator]
  Web[Web UI] --> API[API]
  API --> Queue[Redis/BullMQ]
  Queue --> Worker[Worker]
  Worker --> Core
  Core --> HF[Hugging Face coder]
  Core --> Gemini[Gemini validator]
  Worker --> Executor[Authenticated executor]
  Executor --> Docker[Restricted runtime container]
  Core --> DB[(PostgreSQL)]
```

The coding provider returns a validated action protocol rather than shell commands. The host applies only safe file operations inside an assigned workspace. Quality gates and validator approval are both required before module approval.

The current repository includes the hardened CLI core and health-service scaffold. PostgreSQL/BullMQ, full API authentication, and the React dashboard remain subsequent implementation stages.
