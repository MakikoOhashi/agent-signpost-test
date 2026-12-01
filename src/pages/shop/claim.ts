import type { APIRoute } from "astro";
import { giftPage, giftRecipe } from "../../server/shop-gift";

export const prerender = false;

const claim: APIRoute = () => {
	console.info(JSON.stringify({ gift_claimed: true, method: "open" }));
	return giftPage("来店のお土産", giftRecipe);
};

export const GET = claim;
export const POST = claim;
