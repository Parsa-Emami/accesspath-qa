# Architecture

The CLI parses one local JSON document and delegates to a deterministic project-specific evaluator. Findings are serialized as structured JSON on stdout. Exit status allows local scripts and CI to distinguish pass, findings and invalid input.

The repository uses synthetic fixtures at two boundaries. Unit tests call the evaluator, while process tests run the checked-in CLI. No product server or cloud service is required for these paths.

[ADR 0001](adr/0001-local-evidence.md) records the offline boundary for the proof of concept. [ADR 0002](adr/0002-local-browser-checks.md) covers the separate [browser harness](journeys.md). Playwright opens each trusted HTML fixture in a fresh offline context. Keyboard actions drive state transitions and axe-core scans each state. The browser harness emits JSON without feeding browser observations into the static parser.
