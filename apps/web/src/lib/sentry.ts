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

import type { ExhaustiveDataCollection } from "@sentry/nextjs";

const identifyingFields = ["forwarded", "-ip", "remote-", "via", "-user"];

export const dataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: {
    request: { deny: identifyingFields },
    response: { deny: identifyingFields },
  },
  httpBodies: [],
  urlQueryParams: { deny: identifyingFields },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  graphQL: { document: false, variables: false },
  stackFrameVariables: false,
  frameContextLines: 5,
} satisfies ExhaustiveDataCollection;

const REFUSED_INTEGRATIONS: ReadonlySet<string> = new Set([
  "BrowserTracing",
  "BrowserSession",
  "ProcessSession",
]);

export function errorsOnly<T extends { name: string }>(integrations: T[]): T[] {
  return integrations.filter(({ name }) => !REFUSED_INTEGRATIONS.has(name));
}
