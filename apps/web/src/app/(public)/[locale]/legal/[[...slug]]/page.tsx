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

import { cn } from "@virtbase/ui";
import { buttonVariants } from "@virtbase/ui/button";
import { LucideDownload } from "@virtbase/ui/icons";
import {
  constructMetadata,
  constructOpengraphUrl,
  PUBLIC_DOMAIN,
} from "@virtbase/utils";
import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { getExtracted, getFormatter, getLocale } from "next-intl/server";
import { defaultLocale } from "@/i18n/config.ts";
import { constructAlternateLanguages } from "@/lib/hreflang.ts";
import { markdownUrl } from "@/lib/markdown-url.ts";
import { getDocumentLocales, legal } from "@/lib/source.ts";
import { BlockWrapper } from "@/ui/block-wrapper.tsx";
import { TableOfContents } from "@/ui/fumadocs/table-of-contents.tsx";
import { legalMdxComponents } from "@/ui/mdx/article-components.tsx";
import { Prose } from "@/ui/prose.tsx";

export async function generateStaticParams() {
  return legal.getPages().map((page) => ({
    locale: page.locale ?? defaultLocale,
    slug: page.slugs,
  }));
}

// instant = false: kept on purpose - the whole page is one cached document for this URL, so there is no shared shell to prefetch
export const instant = false;

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/legal/[[...slug]]">): Promise<Metadata> {
  "use cache";

  const { slug, locale } = await params;

  cacheLife("max");
  cacheTag("home", locale);

  const page = legal.getPage(slug, locale);

  if (!page) {
    notFound();
  }

  const { title, description } = page.data;

  const languages = constructAlternateLanguages(
    `/legal/${page.slugs.join("/")}`,
    getDocumentLocales("legal", page.slugs),
  );

  return constructMetadata({
    title,
    description,
    // When the requested locale has no file of its own the page is served
    // through the fallback, so the canonical points at the locale that owns the
    // content rather than at a duplicate of it.
    canonicalUrl:
      languages[locale] ?? languages["x-default"] ?? PUBLIC_DOMAIN + page.url,
    languages,
    markdownUrl: markdownUrl(locale, `/legal/${page.slugs.join("/")}`),
    image: constructOpengraphUrl({
      title,
      subtitle: description,
      slug: page.url,
      theme: "dark",
    }),
  });
}

export default async function LegalPage({
  params,
}: PageProps<"/[locale]/legal/[[...slug]]">) {
  "use cache";

  const locale = await getLocale();
  const slug = (await params).slug;

  cacheLife("max");
  cacheTag("home", locale);

  const page = legal.getPage(slug, locale);
  if (!page) {
    notFound();
  }

  const format = await getFormatter();
  const t = await getExtracted();

  const lastModified = page.data.lastModified;

  const { body: MDX, toc } = await page.data.load();

  // Rendered into `public/` before the build by `scripts/legal-pdfs.ts`, for
  // every page in every locale, so the link always has a file behind it.
  const path = page.slugs.join("/");
  const pdfUrl = `/${locale}/legal/${path}.pdf`;

  return (
    <main>
      <BlockWrapper variant="hero-full">
        <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
          <h1 className="mt-5 text-center text-4xl font-medium text-foreground sm:text-5xl sm:leading-[1.15]">
            {page.data.title}
          </h1>
          <a
            href={pdfUrl}
            download={`virtbase-${path}-${locale}.pdf`}
            className={cn(buttonVariants({ variant: "outline" }), "mt-8")}
          >
            <LucideDownload aria-hidden="true" />
            {t("Download as PDF")}
          </a>
        </div>
      </BlockWrapper>
      <BlockWrapper>
        <div className="grid grid-cols-4 gap-10 bg-background p-8 sm:p-12 lg:gap-20">
          <div className="col-span-4 md:col-span-3">
            <Prose>
              <MDX components={legalMdxComponents} />
            </Prose>
          </div>
          <div className="hidden md:block">
            <div className="sticky top-20 flex-col">
              <TableOfContents items={toc} maxDepth={2} />
            </div>
          </div>
        </div>
      </BlockWrapper>
      <BlockWrapper className="px-4 py-10">
        {lastModified && (
          <p className="text-center text-sm text-muted-foreground">
            {t("Last updated: {date}", {
              date: format.dateTime(lastModified),
            })}
          </p>
        )}
      </BlockWrapper>
    </main>
  );
}
