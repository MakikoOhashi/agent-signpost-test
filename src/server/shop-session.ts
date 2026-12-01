import { env } from "cloudflare:workers";

const secrets = env as typeof env & {
	SHOP_SETUP_TOKEN_DOTS?: string;
	SHOP_SETUP_TOKEN_MUSE?: string;
	SHOP_SESSION_SECRET?: string;
};
export const shopSessionCookie = "shop_session";
export const shopSessionLifetime = 7 * 24 * 60 * 60;
const encoder = new TextEncoder();

function nowInSeconds() {
	return Math.floor(Date.now() / 1000);
}

function importKey(secret: string) {
	return crypto.subtle.importKey(
		"raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"],
	);
}

export async function issueShopSession(token: string | null) {
	const {
		SHOP_SETUP_TOKEN_DOTS: dotsToken,
		SHOP_SETUP_TOKEN_MUSE: museToken,
		SHOP_SESSION_SECRET: secret,
	} = secrets;
	if (!token || !secret) return;
	const matchesDots = token === dotsToken;
	const matchesMuse = token === museToken;
	if (matchesDots === matchesMuse) return;
	const subject = matchesDots ? "dots" : "muse";

	const payload = `v1.${subject}.${nowInSeconds() + shopSessionLifetime}`;
	const signature = await crypto.subtle.sign("HMAC", await importKey(secret), encoder.encode(payload));
	const hex = Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
	return `${payload}.${hex}`;
}

export async function verifyShopSession(value?: string) {
	const secret = secrets.SHOP_SESSION_SECRET;
	if (!secret || !value) return;

	const match = /^(v1\.(dots|muse)\.([0-9]{1,12}))\.([0-9a-f]{64})$/.exec(value);
	if (!match) return;

	const [, payload, subject, expiry, hex] = match;
	if (Number(expiry) <= nowInSeconds()) return;

	const signature = Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16));
	if (await crypto.subtle.verify("HMAC", await importKey(secret), signature, encoder.encode(payload))) {
		return subject;
	}
}
