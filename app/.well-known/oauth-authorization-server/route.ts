import { origin, scopes, enabled } from "../../../lib/mcp";
export function GET() {
  return enabled()
    ? Response.json({
        issuer: origin,
        authorization_response_iss_parameter_supported: true,
        client_id_metadata_document_supported: true,
        authorization_endpoint: origin + "/oauth/authorize",
        token_endpoint: origin + "/oauth/token",
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code"],
        token_endpoint_auth_methods_supported: ["none"],
        code_challenge_methods_supported: ["S256"],
        scopes_supported: scopes,
      })
    : new Response(null, { status: 404 });
}
