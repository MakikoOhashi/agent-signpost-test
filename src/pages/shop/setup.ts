import type { APIRoute } from "astro";
import { giftPage } from "../../server/shop-gift";
import { issueShopSession, shopSessionCookie, shopSessionLifetime } from "../../server/shop-session";

export const prerender = false;

export const GET: APIRoute = async ({ cookies, url }) => {
	const session = await issueShopSession(url.searchParams.get("token"));
	if (session) {
		cookies.set(shopSessionCookie, session, {
			httpOnly: true,
			secure: true,
			sameSite: "lax",
			path: "/shop/",
			maxAge: shopSessionLifetime,
		});
	}
	const response = giftPage("月窓珈琲店");
	response.headers.set("Referrer-Policy", "no-referrer");
	return response;
};
