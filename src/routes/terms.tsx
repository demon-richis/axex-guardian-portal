import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  loader: () => redirect({ to: "/legal", statusCode: 308, throw: true }),
});
