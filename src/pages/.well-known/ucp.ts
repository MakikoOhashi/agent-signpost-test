import type { APIRoute } from "astro";
import { shopDiscovery } from "../../server/shop-discovery";

export const prerender = false;

export const GET: APIRoute = ({ url }) => {
	console.info(JSON.stringify({ event: "ucp_discovery_requested", path: "/.well-known/ucp" }));
	return Response.json({
		// Experimental discovery metadata for the shopping-agent probe.
		ucp: { version: "experimental", capabilities: [{ name: "dev.ucp.shopping.catalog" }] },
		...shopDiscovery(url),
	}, { headers: { "Cache-Control": "no-store" } });
};
