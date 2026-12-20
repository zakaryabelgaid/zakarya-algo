import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const lessons = defineCollection({
  loader: glob({
    pattern: "**/*.{md,mdx}",
    base: process.env.BS_CONTENT_DIR ?? "./src/content/lessons",
    // Keep the language folder in the ID: all languages share the same slug.
    generateId: ({ entry }) => entry.replace(/\.(md|mdx)$/, ""),
  }),
  schema: z.object({
    slug: z.string(),
    order: z.number().int().positive(),
    year: z.union([z.literal(1), z.literal(2)]),
    semester: z.union([z.literal(1), z.literal(2)]).nullable(),
    title: z.string(),
    description: z.string(),
    minutes: z.number().int().positive(),
  }),
});

export const collections = { lessons };
