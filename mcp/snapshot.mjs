import * as z from "zod/v4";

export const MAX_BUNDLE_BYTES = 12 * 1024 * 1024;

export const bundleSchema = z.object({
  version: z.literal(1),
  project: z.object({
    id: z.uuid(), revision: z.number().int().positive(), title: z.string().min(1).max(120),
    goal: z.string().max(1000).optional(), constraints: z.string().max(2000).optional(),
    decisions: z.string().max(6000), nextStep: z.string().max(1000),
  }),
  items: z.array(z.object({
    id: z.uuid(), kind: z.enum(["chat", "file"]), title: z.string().max(2000),
    text: z.string().max(MAX_BUNDLE_BYTES).optional(), savedAt: z.string().max(40),
  })).max(20000),
});
