export * from "@t3tools/shared/advertisedEndpoint";

import { normalizeMountedBasePath } from "@t3tools/shared/advertisedEndpoint";

export const environmentEndpointUrl = (httpBaseUrl: string, pathname: string): string => {
  const url = new URL(httpBaseUrl);
  const mounted = normalizeMountedBasePath(url.pathname);
  const normalizedTarget = pathname.startsWith("/") ? pathname : `/${pathname}`;
  url.pathname = mounted === "/" ? normalizedTarget : `${mounted}${normalizedTarget}`;
  url.search = "";
  url.hash = "";
  return url.toString();
};
