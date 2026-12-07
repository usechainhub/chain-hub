import type { Hono } from "hono";

import { updateHubSettingsInputSchema } from "@chain-hub/contracts";
import { getHubSettings, updateHubSettings } from "@chain-hub/domain";

import type { RouteOptions } from "./options.js";

export function registerSettingsRoutes(app: Hono, options: RouteOptions): void {
  app.get("/api/settings/hub", async (context) => {
    const settings = await getHubSettings(options.chainHome);
    return context.json(settings);
  });

  app.put("/api/settings/hub", async (context) => {
    const payload = updateHubSettingsInputSchema.parse(await context.req.json());
    const settings = await updateHubSettings(options.chainHome, payload);
    return context.json(settings);
  });
}
