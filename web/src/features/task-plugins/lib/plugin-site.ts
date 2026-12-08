/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { usePluginSiteStore } from '@/stores/plugin-site-store'

// No plugin host is proxied between sites any more: the official index and all
// plugin files are served from this project's own repository. The site choice
// is kept for compatibility with stored preferences but no longer rewrites
// any address.
const AI_ORIGIN = ''
const PRO_ORIGIN = ''

/** Whether an address is on the plugin site, so the site choice applies to it. */
export function followsPluginSite(address: string): boolean {
  if (!AI_ORIGIN) return false
  try {
    return new URL(address).origin === AI_ORIGIN
  } catch {
    return false
  }
}

/**
 * `fetch` for plugin lists, plugin files and logos. Addresses are fetched
 * unchanged; every file is still checked against its sha256.
 */
export function fetchFromPluginSite(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  if (
    usePluginSiteStore.getState().site !== 'pro' ||
    input instanceof Request
  ) {
    return globalThis.fetch(input, init)
  }
  let url: URL
  try {
    url = new URL(String(input))
  } catch {
    return globalThis.fetch(input, init)
  }
  if (url.origin !== AI_ORIGIN) return globalThis.fetch(input, init)
  return globalThis.fetch(PRO_ORIGIN + url.pathname + url.search, init)
}
