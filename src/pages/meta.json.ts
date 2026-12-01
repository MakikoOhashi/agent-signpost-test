import type { APIRoute } from "astro";
import { shopDiscovery } from "../server/shop-discovery";

export const prerender = false;

export const GET: APIRoute = ({ url }) => {
	console.info(JSON.stringify({ event: "meta_json_requested", path: "/meta.json" }));
	return Response.json(shopDiscovery(url), { headers: { "Cache-Control": "no-store" } });
};
