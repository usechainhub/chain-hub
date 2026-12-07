import type { Hono } from "hono";

import {
  connectEditors,
  getDashboardOverview,
  getGuidedSetup,
  getHubHealth,
  getHubIssues,
  getIntegrationStatus,
  retryHubEditorSync,
  validateChainHub
} from "@chain-hub/domain";

import type { RouteOptions } from "./options.js";

export function registerHubRoutes(app: Hono, options: RouteOptions): void {
  app.get("/api/overview", async (context) => {
    const overview = await getDashboardOverview(options.chainHome);
    return context.json(overview);
  });

  app.get("/api/integrations", async (context) => {
    const integrations = await getIntegrationStatus(options.chainHome);
    return context.json(integrations);
  });

  app.get("/api/issues", async (context) => {
    const issues = await getHubIssues(options.chainHome);
    return context.json(issues);
  });

  app.get("/api/health", async (context) => {
    const health = await getHubHealth(options.chainHome);
    return context.json(health);
  });

  app.get("/api/validate", async (context) => {
    const validation = await validateChainHub(options.chainHome);
    return context.json(validation);
  });

  app.post("/api/integrations/setup", async (context) => {
    const integrations = await connectEditors(options.chainHome);
    return context.json(integrations);
  });

  app.post("/api/integrations/retry-sync", async (context) => {
    const result = await retryHubEditorSync(options.chainHome);
    return context.json(result);
  });

  app.get("/api/setup", async (context) => {
    const guide = await getGuidedSetup(options.chainHome);
    return context.json(guide);
  });
}
