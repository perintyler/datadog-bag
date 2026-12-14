import { z } from "zod";
import { Activity, ActivityFailure } from "@barry-rocks/sdk/workflows";

export const TelemetryFetchOutcomeSchema = z.object({
  ok: z.boolean(),
  query: z.string(),
  timeframe: z.string(),
  data: z.unknown().optional(),
  error: z.string().optional(),
});

export const TriageIncidentOutputSchema = z.object({
  severity: z.enum(["sev1", "sev2", "sev3", "sev4"]),
  root_cause_hypothesis: z.string(),
  affected_services: z.array(z.string()),
  recommended_actions: z.array(z.string()),
  summary: z.string(),
});

export const fetchLogs = Activity({
  name: "fetch-logs",
  description: "Deterministically fetch Datadog logs via datadog:search_logs.",
  input: z.object({
    query: z.string().optional().describe('Datadog log search query (default: "status:error")'),
    service: z.string().optional().describe("Filter logs to a specific service name"),
    timeframe: z.string().optional().describe('Time window, e.g. "15m", "1h", "6h" (default: "1h")'),
    limit: z.number().int().min(1).max(1000).optional().describe("Maximum logs to return (default: 50)"),
  }),
  output: TelemetryFetchOutcomeSchema,
  effect: "repeatable",
  timeout: "2m",
  requires: { tools: ["datadog:search_logs"] },
  run: async ({ query, service, timeframe, limit }, context) => {
    const searchLogs = context.tools.datadog?.search_logs;
    if (typeof searchLogs !== "function") {
      throw new ActivityFailure("Tool datadog:search_logs is not permitted", "ToolNotPermitted");
    }
    const effectiveQuery = query ?? "status:error";
    const effectiveTimeframe = timeframe ?? "1h";
    try {
      const data = await searchLogs({
        query: effectiveQuery,
        ...(service !== undefined ? { service } : {}),
        timeframe: effectiveTimeframe,
        limit: limit ?? 50,
      });
      return { ok: true, query: effectiveQuery, timeframe: effectiveTimeframe, data };
    } catch (err) {
      return {
        ok: false,
        query: effectiveQuery,
        timeframe: effectiveTimeframe,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  },
});

export const fetchTraces = Activity({
  name: "fetch-traces",
  description: "Deterministically fetch Datadog APM traces/spans via datadog:search_traces.",
  input: z.object({
    query: z.string().optional().describe("Span search query using Datadog syntax"),
    service: z.string().optional().describe("Filter to a specific service"),
    operation: z.string().optional().describe("Filter to a specific operation name"),
    timeframe: z.string().optional().describe('Time window (default: "1h")'),
    min_duration: z.number().optional().describe("Minimum span duration in milliseconds"),
    status: z.enum(["ok", "error"]).optional().describe('Filter by span status (default: "error")'),
    limit: z.number().int().min(1).max(1000).optional().describe("Maximum spans to return (default: 50)"),
  }),
  output: TelemetryFetchOutcomeSchema,
  effect: "repeatable",
  timeout: "2m",
  requires: { tools: ["datadog:search_traces"] },
  run: async ({ query, service, operation, timeframe, min_duration, status, limit }, context) => {
    const searchTraces = context.tools.datadog?.search_traces;
    if (typeof searchTraces !== "function") {
      throw new ActivityFailure("Tool datadog:search_traces is not permitted", "ToolNotPermitted");
    }
    const effectiveTimeframe = timeframe ?? "1h";
    const effectiveStatus = status ?? "error";
    const queryLabel = [
      query ?? "*",
      service ? `service:${service}` : "",
      `status:${effectiveStatus}`,
    ]
      .filter(Boolean)
      .join(" ");
    try {
      const data = await searchTraces({
        ...(query !== undefined ? { query } : {}),
        ...(service !== undefined ? { service } : {}),
        ...(operation !== undefined ? { operation } : {}),
        timeframe: effectiveTimeframe,
        ...(min_duration !== undefined ? { min_duration } : {}),
        status: effectiveStatus,
        limit: limit ?? 50,
      });
      return { ok: true, query: queryLabel, timeframe: effectiveTimeframe, data };
    } catch (err) {
      return {
        ok: false,
        query: queryLabel,
        timeframe: effectiveTimeframe,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  },
});

export const fetchMetrics = Activity({
  name: "fetch-metrics",
  description: "Deterministically fetch Datadog time-series metrics via datadog:query_metrics.",
  input: z.object({
    query: z.string().describe("Datadog metrics query"),
    timeframe: z.string().optional().describe('Time window (default: "1h")'),
  }),
  output: TelemetryFetchOutcomeSchema,
  effect: "repeatable",
  timeout: "2m",
  requires: { tools: ["datadog:query_metrics"] },
  run: async ({ query, timeframe }, context) => {
    const queryMetrics = context.tools.datadog?.query_metrics;
    if (typeof queryMetrics !== "function") {
      throw new ActivityFailure("Tool datadog:query_metrics is not permitted", "ToolNotPermitted");
    }
    const effectiveTimeframe = timeframe ?? "1h";
    try {
      const data = await queryMetrics({
        query,
        timeframe: effectiveTimeframe,
      });
      return { ok: true, query, timeframe: effectiveTimeframe, data };
    } catch (err) {
      return {
        ok: false,
        query,
        timeframe: effectiveTimeframe,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  },
});

export const triageIncident = Activity({
  name: "triage-incident",
  description:
    "Analyze fetched Datadog logs, traces, and metrics to produce a structured incident triage report.",
  input: z.object({
    service: z.string().optional(),
    timeframe: z.string(),
    symptom: z.string().optional(),
    logs: TelemetryFetchOutcomeSchema,
    traces: TelemetryFetchOutcomeSchema,
    metrics: TelemetryFetchOutcomeSchema,
  }),
  output: TriageIncidentOutputSchema,
  effect: "repeatable",
  timeout: "10m",
  agent: {
    instructions: "./briefs/triage-incident.md",
    context: [],
  },
});
