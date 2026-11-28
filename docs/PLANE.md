# The run-card plane

One new object, three wires to things that already exist.

```
                    Run Card (run-card/1)
        input · requires · acceptance · budget · deadline · allowed_harnesses
                              |
        +---------------------+---------------------+
        |                     |                     |
   facet install         yongyi /digest         verifier
   (13 targets)          (digest recall)        (this package)
        |                     |                     |
        +----------> run-card run <card> --on <h> <+
                              |
                       evidence-bundle/1
                   pass / fail / unknown · sha256
                              |
              +---------------+---------------+
              |               |               |
         paas board       unified ledger     萬星 A2A
      (duration/quality)   (cost, later)    (rental, later)
```

## What is new

Only the Run Card and its Evidence Bundle. Everything else is an existing
surface:

| Existing | Used for |
|---|---|
| `paas:task-flow` | the criterion vocabulary, the verdict, "done only through a ruling" |
| `facet install` | getting a pack's skills/MCP into a harness |
| YongYi `/digest` | recall prefix before a run |
| `unified-call-ledger` | cost attribution (not wired in v1) |
| `a2a-task-handle` | the same task key across a disconnect |

## What is deliberately not built

- **No new runtime.** The runtime is the 13 harnesses plus 萬星 for hosted runs.
- **No second criterion language.** `artifact-exists`, `command-succeeds`,
  `output-contains`, `llm-judged` mirror paas; `file-contains`, `exit-code` are
  the only additions, and they live in this package.
- **No market service.** A listing is a metadata segment on an existing
  publish; v1 is `unverified`, unpriced and not rentable.

## What comes next (separate changes)

| Phase | Capability |
|---|---|
| P2 | hosted rental: 萬星 generalizes from trading packs to any listing |
| P3 | data custody: owner-held storage, grants, "move out" |
| P4 | de-identification and a data market |
| P5 | fine-tuning data export and domain model assets |

The boundary that makes P3–P5 possible is the one already drawn here: a user's
data and a user's agent may live anywhere; the plane only moves cards and
evidence between them.
