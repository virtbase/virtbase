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

import type { I18nConfig } from "fumadocs-core/i18n";
import { defineI18n } from "fumadocs-core/i18n";
import type { MetaData, PageData, StaticSource } from "fumadocs-core/source";
import { loader, update } from "fumadocs-core/source";
import type { Locale } from "next-intl";

import { defaultLocale, locales } from "@/i18n/config.ts";
import {
  authorCollection,
  glossaryCollection,
  helpArticleCollection,
  legalCollection,
  marketingCollection,
} from "@/lib/collections.ts";

const i18nConfig: I18nConfig = {
  languages: [...locales],
  defaultLanguage: defaultLocale,
  // Locales are directories (`en/terms.mdx`), not filename suffixes.
  parser: "dir",
};

/**
 * Rendering config. A document with no file for the requested locale falls back
 * to the source locale, so a missing translation serves English rather than a
 * 404.
 */
const i18n = defineI18n(i18nConfig);

/**
 * Enumeration config. Disabling the fallback makes `getPages()` report only the
 * documents that really exist on disk, which is what `hreflang` and the sitemap
 * need — advertising a locale that silently serves English is worse than
 * advertising nothing.
 */
const translatedI18n = defineI18n({ ...i18nConfig, fallbackLanguage: null });

type DatedPage = PageData & {
  lastModified?: Date | undefined;
  pinnedLastModified?: Date | undefined;
};

/**
 * A collection as a loader source, dated by its frontmatter where a document
 * sets `lastModified` itself and by its newest commit everywhere else.
 */
function toSource<Page extends DatedPage>(collection: {
  toFumadocsSource: () => StaticSource<{ pageData: Page; metaData: MetaData }>;
}) {
  return update(collection.toFumadocsSource())
    .page((page) => ({
      ...page,
      data: {
        ...page.data,
        lastModified: page.data.pinnedLastModified ?? page.data.lastModified,
      },
    }))
    .build();
}

const sources = {
  legal: toSource(legalCollection),
  marketing: toSource(marketingCollection),
  helpArticles: toSource(helpArticleCollection),
  authors: toSource(authorCollection),
  glossary: toSource(glossaryCollection),
};

export const legal = loader({
  baseUrl: "/legal",
  source: sources.legal,
  i18n,
});

/**
 * Landing and company pages. `marketing/<locale>/index.mdx` is the home page;
 * every other document is served at `/<locale>/<slug>`.
 */
export const marketing = loader({
  baseUrl: "/",
  source: sources.marketing,
  i18n,
});

export const helpArticles = loader({
  baseUrl: "/help/article",
  source: sources.helpArticles,
  i18n,
});

export const authors = loader({
  baseUrl: "/authors",
  source: sources.authors,
  i18n,
});

/**
 * Glossary terms. They have no pages of their own: every term is a section of
 * `/<locale>/help/glossary`, anchored by its slug.
 */
export const glossary = loader({
  baseUrl: "/help/glossary",
  source: sources.glossary,
  i18n,
});

/**
 * The same collections without the locale fallback. Used only to answer "which
 * languages does this document actually have?" — never to render.
 */
const translated = {
  legal: loader({
    baseUrl: "/legal",
    source: sources.legal,
    i18n: translatedI18n,
  }),
  marketing: loader({
    baseUrl: "/",
    source: sources.marketing,
    i18n: translatedI18n,
  }),
  helpArticles: loader({
    baseUrl: "/help/article",
    source: sources.helpArticles,
    i18n: translatedI18n,
  }),
  authors: loader({
    baseUrl: "/authors",
    source: sources.authors,
    i18n: translatedI18n,
  }),
  glossary: loader({
    baseUrl: "/help/glossary",
    source: sources.glossary,
    i18n: translatedI18n,
  }),
};

export type ContentCollection = keyof typeof translated;

/**
 * The locales a document has an MDX file for, in the order locales are
 * declared.
 *
 * Translated documents are not guaranteed to be complete, so `hreflang` and the
 * sitemap must only advertise the languages that actually resolve.
 */
/**
 * The documents that really exist on disk for a collection.
 *
 * `marketing.getPages()` and friends also report the locales a document falls
 * back into, which is right for rendering but wrong for the sitemap — listing a
 * URL that serves another language's content invites a duplicate-content
 * penalty.
 */
export function getTranslatedPages(
  collection: ContentCollection,
): TranslatedPage[] {
  return translated[collection].getPages();
}

/**
 * A document narrowed to the fields every collection shares. The collections
 * have different frontmatter schemas, so their loaders are not one type.
 */
export type TranslatedPage = {
  url: string;
  slugs: string[];
  locale?: string | undefined;
  data: { lastModified?: Date | undefined };
};

export function getDocumentLocales(
  collection: ContentCollection,
  slugs: readonly string[] = [],
): Locale[] {
  const slug = slugs.join("/");

  const documentLocales = new Set(
    translated[collection]
      .getPages()
      .filter((page) => page.slugs.join("/") === slug)
      .map((page) => page.locale),
  );

  return locales.filter((locale) => documentLocales.has(locale));
}
