import { convexAuthNextjsProxy, nextjsProxyRedirect } from "@/lib/convexAuth";
import type { NextRequest } from "next/server";

const APP_ROUTES = [
  "/dashboard",
  "/emergencies",
  "/hospitals",
  "/ambulances",
  "/routing",
  "/pre-alerts",
  "/case-tracking",
  "/analytics",
  "/administration",
  "/crew",
];

export default convexAuthNextjsProxy(
  async (request: NextRequest, { isAuthenticated }) => {
    const path = request.nextUrl.pathname;
    const isAppRoute = APP_ROUTES.some(
      (route) => path === route || path.startsWith(`${route}/`),
    );
    const authed = await isAuthenticated();

    if (!authed && isAppRoute) {
      return nextjsProxyRedirect(request, "/login");
    }
    if (authed && path === "/login") {
      // Resolve the user's role home on the server instead of assuming dispatch.
      return nextjsProxyRedirect(request, "/auth/continue");
    }
  },
);

export const config = {
  matcher: [
    "/((?!auth(?:/|$)|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4|woff2?)$).*)",
  ],
};
