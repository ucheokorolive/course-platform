import { readFileSync, existsSync } from "node:fs";
import { z } from "zod";

const ConfigSchema = z.object({
  handle: z.string().min(1).transform((h) => h.replace(/^@/, "")),
  niche: z.string().min(1),
  searchQueries: z.array(z.string().min(1)).min(1),
  minMultiple: z.number().min(1).default(10),
  minAuthorFollowers: z.number().min(0).default(500),
  maxAuthorsToBaseline: z.number().int().min(1).default(40),
  myIdeas: z.array(z.string()).default([]),
  myVoice: z.string().default(""),
  samplePosts: z.array(z.string()).default([]),
  wellPerformingMultiple: z.number().min(1).default(2),
});

export type Config = z.infer<typeof ConfigSchema>;

export function loadConfig(path = "config.json"): Config {
  if (!existsSync(path)) {
    throw new Error(`No ${path} found. Copy config.example.json to config.json and fill it in.`);
  }
  return ConfigSchema.parse(JSON.parse(readFileSync(path, "utf8")));
}
