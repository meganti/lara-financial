import { origin, resource, scopes, enabled } from "../../../lib/mcp";
export function GET() {
  return enabled()
    ? Response.json({
        resource,
        authorization_servers: [origin],
        scopes_supported: scopes,
        bearer_methods_supported: ["header"],
      })
    : new Response(null, { status: 404 });
}
