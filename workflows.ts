import { z } from "zod";
import { Workflow, activitiesFrom, all } from "@barry-rocks/sdk/workflows";
import type * as activities from "./activities.js";

const activity = activitiesFrom<typeof activities>();

export const triageIncident = Workflow({
  name: "triage-incident",
  description:
    "Fetch Datadog logs, APM error traces, and metrics in parallel, then synthesize a structured incident triage report.",
  input: z.object({
    service: z.string().optional().describe("Target service name to investigate"),
    query: z.string().optional().describe('Datadog log search query (default: "status:error")'),
    metric_query: z
      .string()
      .optional()
      .describe("Datadog metrics query (defaults to service error rate or system CPU)"),
    timeframe: z.string().optional().describe('Time window: 15m, 1h, 6h, 24h (default: "1h")'),
    symptom: z.string().optional().describe("Optional symptom or alert description for context"),
    limit: z.number().int().min(1).max(1000).optional().describe("Maximum logs/spans to fetch (default: 50)"),
  }),
  output: z.object({
    severity: z.enum(["sev1", "sev2", "sev3", "sev4"]),
    root_cause_hypothesis: z.string(),
    affected_services: z.array(z.string()),
    recommended_actions: z.array(z.string()),
    summary: z.string(),
  }),
  uses: ["fetch-logs", "fetch-traces", "fetch-metrics", "triage-incident"],
  slashCommand: true,
  *run(input) {
    const timeframe = input.timeframe ?? "1h";
    const metricQuery =
      input.metric_query ??
      (input.service
        ? `sum:trace.http.request.errors{service:${input.service}}.as_rate()`
        : "avg:system.cpu.user{*}");

    const [logs, traces, metrics] = yield* all([
      activity("fetch-logs", {
        ...(input.query !== undefined ? { query: input.query } : {}),
        ...(input.service !== undefined ? { service: input.service } : {}),
        timeframe,
        ...(input.limit !== undefined ? { limit: input.limit } : {}),
      }),
      activity("fetch-traces", {
        ...(input.service !== undefined ? { service: input.service } : {}),
        timeframe,
        status: "error",
        ...(input.limit !== undefined ? { limit: input.limit } : {}),
      }),
      activity("fetch-metrics", {
        query: metricQuery,
        timeframe,
      }),
    ]);

    return yield* activity("triage-incident", {
      ...(input.service !== undefined ? { service: input.service } : {}),
      timeframe,
      ...(input.symptom !== undefined ? { symptom: input.symptom } : {}),
      logs,
      traces,
      metrics,
    });
  },
});
