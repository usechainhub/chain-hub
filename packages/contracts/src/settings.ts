import { z } from "zod";

/**
 * Hub-level feature switches, persisted in system/meta.json. Hubs created
 * before the toggle existed carry no flag and keep learnings enabled; hubs
 * initialized afterwards start with it disabled (opt-in).
 */
export const hubSettingsSchema = z.object({
  /** Master switch for the learnings module: capture, resolve and fold writes are blocked while off. */
  learningsEnabled: z.boolean()
});

export const updateHubSettingsInputSchema = z.object({
  learningsEnabled: z.boolean()
});

export type HubSettings = z.infer<typeof hubSettingsSchema>;
export type UpdateHubSettingsInput = z.infer<typeof updateHubSettingsInputSchema>;
