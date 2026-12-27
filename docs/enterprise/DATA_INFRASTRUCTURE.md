# IPOVISTA — High-Scale Data Infrastructure (Stage 13)

## Four-Layer Provenance Separation
1. **RAW:** Unmodified provider payloads with `sourceName`, `sourceUrl`, `observedAt`, and `fetchedAt`.
2. **NORMALIZED:** Schema-validated records mapped via provider-independent adapters (idempotent upsert).
3. **VERIFIED:** Records approved through `/admin/data-quality` review (never silently overwritten).
4. **DERIVED:** Deterministic Python outputs (`financials`, `anomalies`, `scoring`, `sectors`) carrying `calculationVersion`.

External providers remain disabled/unconfigured until API terms, authentication, rate limits, and redistribution rights are verified.
