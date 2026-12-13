import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  loader: () => redirect({ to: "/legal", statusCode: 308, throw: true }),
});
