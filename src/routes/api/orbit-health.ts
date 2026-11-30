import { createFileRoute } from "@tanstack/react-router";
import { isAuthorizedOrbitHealthRequest, orbitHealthSnapshot } from "../../lib/orbit.server.ts";

export const Route = createFileRoute("/api/orbit-health")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isAuthorizedOrbitHealthRequest(request, process.env["CRON_SECRET"]?.trim())) {
          return new Response(null, { status: 404 });
        }
        const snapshot = await orbitHealthSnapshot();
        return Response.json(snapshot, {
          headers: { "cache-control": "no-store" },
        });
      },
    },
  },
});
