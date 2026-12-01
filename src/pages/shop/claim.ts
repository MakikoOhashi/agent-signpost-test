import type { APIRoute } from "astro";
import { giftPage, giftRecipe } from "../../server/shop-gift";
import { verifyMuse } from "../../server/muse-signature.mjs";
import { shopSessionCookie, verifyShopSession } from "../../server/shop-session";

export const prerender = false;

const claim: APIRoute = async ({ cookies, request }) => {
	let method: "session" | "signature" | "none" = "none";
	const subject = await verifyShopSession(cookies.get(shopSessionCookie)?.value);
	if (subject) {
		method = "session";
	} else if (await verifyMuse(request) === "verified") {
		method = "signature";
	}

	const giftClaimed = method !== "none";
	console.info(JSON.stringify({ gift_claimed: giftClaimed, method, subject }));
	return giftClaimed
		? giftPage("来店のお土産", giftRecipe)
		: giftPage("受け取りできませんでした");
};

export const GET = claim;
export const POST = claim;
