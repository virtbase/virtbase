/*
 * Copyright (C) 2026 BeastHost UG (haftungsbeschränkt)
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { defineCollections } from "fumadocs-mdx/macro";
import * as z4 from "zod";
import { HELP_CATEGORIES } from "@/lib/help-categories.ts";

// The MDX collections of the public site. `fumadocs-mdx` compiles each
// `defineCollections` call into imports of the files it matches, so `type` and
// `dir` have to be literals, and `dir` is relative to the app.

const lastModified = z4.coerce.date().optional();

/**
 * Keeps a `lastModified` written in the frontmatter under another name.
 *
 * The collections read the date of the newest commit from git, and it takes
 * the place of a frontmatter field called `lastModified`. A date set by hand
 * has to win instead; `source.ts` puts it back.
 */
function pinLastModified<T extends { lastModified?: Date | undefined }>({
  lastModified: pinnedLastModified,
  ...frontmatter
}: T) {
  return { ...frontmatter, pinnedLastModified };
}

/**
 * Every document is also served as Markdown, to agents. `output: "function"`
 * keeps the authored Markdown and leaves MDX components as components, which
 * `ui/mdx/markdown-components.tsx` renders into Markdown of their own.
 */
const postprocess = {
  // Fumadocs would append `[#anchor]` to every heading, noise to an agent.
  includeProcessedMarkdown: { output: "function", headingIds: false },
} as const;

export const legalCollection = defineCollections({
  type: "doc",
  dir: "../../packages/content/legal",
  postprocess,
  lastModified: true,
  schema: z4
    .object({
      title: z4.string(),
      description: z4.string(),
      pdf: z4.string().optional(),
      lastModified,
    })
    .transform(pinLastModified),
});

export const helpArticleCollection = defineCollections({
  type: "doc",
  dir: "../../packages/content/help/articles",
  postprocess,
  lastModified: true,
  schema: z4
    .object({
      title: z4.string(),
      description: z4.string(),
      categories: z4.array(z4.enum(HELP_CATEGORIES)).min(1),
      popular: z4.number().int().positive().optional(),
      authors: z4.array(z4.string()).min(1),
      related: z4.array(z4.string()).optional(),
      publishedAt: z4.coerce.date().optional(),
      keywords: z4.array(z4.string()),
      lastModified,
    })
    .transform(pinLastModified),
});

export const authorCollection = defineCollections({
  type: "doc",
  dir: "../../packages/content/authors",
  postprocess,
  lastModified: true,
  schema: z4
    .object({
      name: z4.string(),
      role: z4.string().optional(),
      avatar: z4.string().startsWith("/").optional(),
      links: z4
        .object({
          github: z4.url().optional(),
          x: z4.url().optional(),
          website: z4.url().optional(),
        })
        .optional(),
      lastModified,
    })
    .transform(pinLastModified),
});

export const glossaryCollection = defineCollections({
  type: "doc",
  dir: "../../packages/content/glossary",
  postprocess,
  lastModified: true,
  schema: z4
    .object({
      title: z4.string(),
      description: z4.string(),
      lastModified,
    })
    .transform(pinLastModified),
});

export const marketingCollection = defineCollections({
  type: "doc",
  dir: "../../packages/content/marketing",
  postprocess,
  lastModified: true,
  schema: z4
    .object({
      /**
       * The `<title>` of the page. Not rendered — the visible heading is the
       * document's own `#` heading.
       */
      title: z4.string(),
      /** The meta description, and the OpenGraph subtitle. */
      description: z4.string(),
      keywords: z4.array(z4.string()).optional(),
      lastModified,
    })
    .transform(pinLastModified),
});
