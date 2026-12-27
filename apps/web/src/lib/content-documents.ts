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

import type { ContentDocuments } from "@/lib/middleware/utils/missing-content.ts";

/** Keys a glob's result by path within its directory: `en/terms.mdx`. */
function byPath(modules: Record<string, unknown>) {
  return Object.fromEntries(
    Object.keys(modules).map((path) => [path.replace(/^\.\//, ""), true]),
  );
}

/**
 * The documents that exist, by file, for the proxy to answer a missing page
 * with a real 404.
 *
 * [!] Only the keys are used, and nothing here is ever loaded. Reading the same
 * list from `source.ts` would evaluate and validate the frontmatter of every
 * document in the proxy, on every cold start. `only=frontmatter` keeps the
 * documents' bodies out of the proxy's bundle. The arguments of
 * `import.meta.glob` have to be literals.
 */
export const contentDocuments: ContentDocuments = {
  marketing: byPath(
    import.meta.glob("./**/*.mdx", {
      base: "../../../../packages/content/marketing",
      query: "?only=frontmatter",
    }),
  ),
  legal: byPath(
    import.meta.glob("./**/*.mdx", {
      base: "../../../../packages/content/legal",
      query: "?only=frontmatter",
    }),
  ),
  help: byPath(
    import.meta.glob("./**/*.mdx", {
      base: "../../../../packages/content/help/articles",
      query: "?only=frontmatter",
    }),
  ),
  authors: byPath(
    import.meta.glob("./**/*.mdx", {
      base: "../../../../packages/content/authors",
      query: "?only=frontmatter",
    }),
  ),
};
