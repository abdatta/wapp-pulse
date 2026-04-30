# AI Eval Conventions

Phase 00 does not produce AI-generated product output, so no AI evals are required yet.

When a later phase adds AI-generated or subjective output, each AI eval must define:

- Stable scenario id.
- User query or generation task.
- Retrieved evidence set.
- Expected supported facts.
- Forbidden claims.
- Private or secret strings that must not appear.
- Rubric dimensions and minimum pass threshold.
- Model name, prompt version, and generation settings.

AI evals supplement deterministic tests. They do not replace schema, retrieval, privacy, citation, or regression tests.

Required rubric dimensions for AI-query:

- Groundedness.
- Citation accuracy.
- Completeness.
- Refusal quality.
- Privacy.
- Usefulness.

Unsupported answers must return `not enough evidence`.

