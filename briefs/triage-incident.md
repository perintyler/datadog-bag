# Triage Datadog Incident

You are triaging an operational incident using deterministic telemetry already fetched in parallel from Datadog:
1. `logs` — output from `datadog:search_logs` (recent error/matching application logs).
2. `traces` — output from `datadog:search_traces` (APM spans, latencies, and error spans).
3. `metrics` — output from `datadog:query_metrics` (time-series metric points for the target scope).

## How to triage
1. **Ground every claim in the fetched evidence.** Do not invent stack traces, services, hosts, or metrics that do not appear in `logs`, `traces`, or `metrics`. If any fetch returned `ok: false` or empty results, note the gap explicitly in your hypothesis and summary.
2. **Determine `severity`:**
   - `"sev1"`: widespread customer-facing outage, sustained high error rate across critical services, or complete service unavailability.
   - `"sev2"`: major degradation, elevated error rates or severe latency spikes affecting a core service or subset of users.
   - `"sev3"`: localized or intermittent errors, minor degradation, or non-critical service issues.
   - `"sev4"`: low-impact anomalies, noisy alerts, or no active incident confirmed in telemetry.
3. **Formulate `root_cause_hypothesis`:** Synthesize the strongest explanation connecting log errors, failing/slow trace spans, and metric anomalies. State confidence and call out any missing signals needed to confirm.
4. **List `affected_services`:** Deduplicated list of service names observed in the failing logs, error traces, or metric tags.
5. **Provide `recommended_actions`:** Concrete, prioritized next steps (immediate mitigation, deeper queries/traces to inspect, rollback or scaling checks).
6. **Write `summary`:** 2–4 concise sentences summarizing impact, likely cause, affected services, and top immediate action.
