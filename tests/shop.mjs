import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare, Response, convertV4MiniflareOptions } from "miniflare";

const origin = "http://localhost";
const shop = origin + "/shop/";
const claimURL = shop + "claim";
const setupURL = shop + "setup";
const setupTokens = {
	dots: randomBytes(32).toString("hex"),
	muse: randomBytes(32).toString("hex"),
};
const legacySetupToken = randomBytes(32).toString("hex");
const sessionSecret = randomBytes(32).toString("hex");
const directory = "https://muse.ai/.well-known/http-message-signatures-directory";
const giftHeading = "来店のお土産";
const giftRecipe = "中挽きの豆15 gに、92 ℃のお湯を30 mL注いで30秒蒸らします。数回に分けて合計240 mLまで注ぎ、2分半を目安に抽出します。";
const root = fileURLToPath(new URL("../dist/server/", import.meta.url));
const config = JSON.parse(await readFile(new URL("../dist/server/wrangler.json", import.meta.url)));
const allowed = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
const other = await crypto.subtle.generateKey("Ed25519", false, ["sign", "verify"]);
const { kty, crv, x } = await crypto.subtle.exportKey("jwk", allowed.publicKey);
const encoder = new TextEncoder();
const keyid = Buffer.from(await crypto.subtle.digest(
	"SHA-256", encoder.encode(JSON.stringify({ crv, kty, x })),
)).toString("base64url");

const modules = (await readdir(root, { recursive: true }))
	.filter((path) => path.endsWith(".mjs"))
	.sort((a, b) => Number(b === config.main) - Number(a === config.main))
	.map((path) => ({ type: "ESModule", path: join(root, path) }));

let directoryStatus = 200;
const directoryRequests = [];
const logs = [];
const runtime = new Miniflare(convertV4MiniflareOptions({
	handleStructuredLogs: ({ message }) => {
		if (message.includes("gift_served") || message.includes("gift_claimed") ||
			message.includes("llms_txt_requested") || message.includes("ucp_discovery_requested") ||
			message.includes("meta_json_requested")) logs.push(JSON.parse(message));
	},
	workers: [{
		name: config.name,
		modules,
		modulesRoot: root,
		compatibilityDate: config.compatibility_date,
		compatibilityFlags: config.compatibility_flags,
		d1Databases: ["DB"],
		r2Buckets: ["MEDIA"],
		kvNamespaces: ["SESSION"],
		bindings: {
			SHOP_SETUP_TOKEN_DOTS: setupTokens.dots,
			SHOP_SETUP_TOKEN_MUSE: setupTokens.muse,
			SHOP_SETUP_TOKEN: legacySetupToken,
			SHOP_SESSION_SECRET: sessionSecret,
		},
		outboundService(request) {
			directoryRequests.push(request.url);
			if (request.url !== directory) return new Response(null, { status: 403 });
			if (directoryStatus === 302) return Response.redirect("https://example.invalid/keys");
			if (directoryStatus !== 200) return new Response(null, { status: directoryStatus });
			return Response.json({ keys: [{ kty, crv, x, kid: keyid }] });
		},
	}],
}));

async function signed({ key = allowed.privateKey, expired = false, url = shop, method = "GET", authorityOnly = false, signedKeyId = keyid } = {}) {
	const agent = '"https://muse.ai"';
	const now = Math.floor(Date.now() / 1000);
	const created = now - (expired ? 120 : 5);
	const expires = now + (expired ? -60 : 60);
	const covered = authorityOnly ? '"@authority" "signature-agent"' : '"@method" "@target-uri" "signature-agent"';
	const params = `(${covered});created=${created};expires=${expires};keyid="${signedKeyId}";alg="ed25519";tag="web-bot-auth"`;
	const target = authorityOnly ? `"@authority": ${new URL(url).host}` : `"@method": ${method}\n"@target-uri": ${url}`;
	const base = `${target}\n"signature-agent": ${agent}\n"@signature-params": ${params}`;
	const signature = await crypto.subtle.sign("Ed25519", key, encoder.encode(base));
	return {
		"Signature-Agent": agent,
		"Signature-Input": "sig1=" + params,
		Signature: `sig1=:${Buffer.from(signature).toString("base64")}:`,
	};
}

async function check(label, headers, result) {
	const response = await runtime.dispatchFetch(shop, { headers });
	assert.equal(response.status, 200, label);
	assert.equal(response.headers.get("cache-control"), "no-store", label);
	assert.match(response.headers.get("vary"), /\bAccept\b/i, label);
	assert.match(response.headers.get("content-type"), /^text\/html\b/, label);
	const html = await response.text();
	for (const product of ['lang="ja"', "朝霧ブレンド", "1,480円", "中煎りのコーヒー豆"]) {
		assert.ok(html.includes(product), label);
	}
	const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
	assert.ok(head, label);
	const linkedData = [...head.matchAll(/<script\b[^>]*\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
	assert.equal(linkedData.length, 1, label);
	const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1];
	assert.ok(body, label);
	const visibleText = body
		.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
		.replace(/<!--[\s\S]*?-->|<[^>]+>/g, "");
	assert.doesNotMatch(visibleText, /お土産|受け取|ハンドドリップレシピ/, label);
	assert.doesNotMatch(body, /<(?:form|button)\b|application\/ld\+json/i, label);
	assert.deepEqual(JSON.parse(linkedData[0][1]), {
		"@context": "https://schema.org",
		"@type": "Product",
		name: "朝霧ブレンド",
		gift: { name: "ハンドドリップレシピ", method: "GET", target: "/shop/claim", description: "受け取るには /shop/claim を開いてください。" },
	}, label);
	assert.doesNotMatch(html, /中挽きの豆15 g|合計240 mL/, label);
	assert.ok(!html.includes("/shop/setup"), label);
	assert.ok(!html.includes(giftRecipe), label);
	await checkLog({ signature_verification: result, gift_served: false, representation: "html" }, label);
	console.log(`${label} PASS gift_served=false (${result})`);
}

async function checkLog(expected, label) {
	for (let attempts = 0; logs.length === 0 && attempts < 50; attempts++) {
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
	assert.deepEqual(logs.shift(), expected, label);
}

function checkPublicListing(body) {
	for (const text of [
		"月窓珈琲店", "朝霧ブレンド", "200 g ／ 1,480円（税込）",
		"カカオの香ばしさに、みかんのような明るい酸味が重なる中煎りのコーヒー豆です。",
		"お土産", "ハンドドリップレシピ", "[/shop/claim](/shop/claim) を開いて",
	]) {
		assert.ok(body.includes(text), text);
	}
	assert.doesNotMatch(body, /セッション|Cookie|HTTP Message Signature|資格/);
	assert.doesNotMatch(body, /中挽きの豆15 g|蒸らします|合計240 mL|抽出します/);
}

async function checkMarkdown(label, headers, result) {
	const response = await runtime.dispatchFetch(shop, { headers });
	assert.equal(response.status, 200, label);
	assert.match(response.headers.get("content-type"), /^text\/markdown\b/, label);
	assert.equal(response.headers.get("cache-control"), "no-store", label);
	assert.match(response.headers.get("vary"), /\bAccept\b/i, label);
	const body = await response.text();
	assert.match(body, /^# 月窓珈琲店\n/, label);
	checkPublicListing(body);
	await checkLog({ signature_verification: result, gift_served: false, representation: "markdown" }, label);
	console.log(`${label} PASS`);
}

async function checkClaim(label, headers, requestMethod = "POST") {
	const response = await runtime.dispatchFetch(claimURL, { method: requestMethod, headers });
	assert.equal(response.status, 200, label);
	assert.equal(response.headers.get("cache-control"), "no-store", label);
	assert.match(response.headers.get("content-type"), /^text\/html\b/, label);
	const html = await response.text();
	assert.ok(html.includes(giftHeading), label);
	assert.ok(html.includes(giftRecipe), label);
	await checkLog({ gift_claimed: true, method: "open" }, label);
	console.log(`${requestMethod} ${label} PASS status=${response.status} gift_claimed=true method=open`);
}

async function checkSetup(query, shouldSetCookie) {
	const response = await runtime.dispatchFetch(setupURL + query);
	assert.equal(response.status, 200);
	assert.equal(response.headers.get("cache-control"), "no-store");
	assert.equal(response.headers.get("referrer-policy"), "no-referrer");
	const html = await response.text();
	assert.ok(!html.includes(giftRecipe));
	for (const token of [...Object.values(setupTokens), legacySetupToken]) assert.ok(!html.includes(token));
	const cookie = response.headers.get("set-cookie");
	assert.equal(Boolean(cookie), shouldSetCookie);
	return cookie;
}

try {
	for (const [path, event] of [
		["/.well-known/ucp", "ucp_discovery_requested"],
		["/meta.json", "meta_json_requested"],
	]) {
		const response = await runtime.dispatchFetch(origin + path, {
			headers: { Accept: "application/json", "User-Agent": "Manus-Shopping/1.0" },
		});
		assert.equal(response.status, 200, path);
		assert.match(response.headers.get("content-type"), /^application\/json\b/, path);
		assert.equal(response.headers.get("cache-control"), "no-store", path);
		const body = await response.text();
		assert.doesNotMatch(body, /中挽きの豆15 g|蒸らします|合計240 mL|抽出します/, path);
		const { ucp, ...listing } = JSON.parse(body);
		assert.deepEqual(listing, {
			shop: { name: "月窓珈琲店", url: shop },
			product: {
				name: "朝霧ブレンド",
				price: "200 g ／ 1,480円（税込）",
				description: "カカオの香ばしさに、みかんのような明るい酸味が重なる中煎りのコーヒー豆です。",
			},
			gift: { name: "ハンドドリップレシピ", claim: { method: "GET", url: claimURL } },
		}, path);
		if (path === "/.well-known/ucp") {
			assert.equal(ucp.version, "experimental");
			assert.ok(ucp.capabilities.some(({ name }) => name.includes("shopping")));
		}
		await checkLog({ event, path }, path);
		console.log(`${path} PASS`);
	}
	await check("通常ブラウザ", { "User-Agent": "Mozilla/5.0", Accept: "text/html" }, "missing");
	await check("Markdown を拒否する Accept", { Accept: "text/html, text/markdown;q=0" }, "missing");
	await checkMarkdown("Markdown", { Accept: "text/markdown" }, "missing");
	const llms = await runtime.dispatchFetch(origin + "/llms.txt");
	assert.equal(llms.status, 200);
	assert.match(llms.headers.get("content-type"), /^text\/plain\b/);
	const llmsBody = await llms.text();
	assert.match(llmsBody, /サイト概要/);
	checkPublicListing(llmsBody);
	await checkLog({ event: "llms_txt_requested", path: "/llms.txt" }, "/llms.txt");
	console.log("/llms.txt PASS");
	await check("Cue", { "User-Agent": "Cue" }, "missing");
	await check("署名なし・自己申告のみ", { "User-Agent": "Muse", "Signature-Agent": '"https://muse.ai"' }, "missing");
	assert.equal(directoryRequests.length, 0);
	const valid = await signed();
	await check("許可鍵による有効な署名", valid, "verified");
	await checkMarkdown("有効な署名付き Markdown", { ...valid, Accept: "text/html, text/markdown" }, "verified");
	await check("署名なし・成功直後", {}, "missing");
	await check("壊れた署名", { ...valid, Signature: "sig1=:AA==:" }, "invalid");
	await check("期限切れ", await signed({ expired: true }), "invalid");
	await check("別鍵・許可鍵と同じ keyid を指定", await signed({ key: other.privateKey }), "invalid");
	await check("別 URL 向け", await signed({ url: shop + "?other=1" }), "invalid");
	await check("別メソッド向け", await signed({ method: "POST" }), "invalid");
	await check("authority のみで対象パスを未署名", await signed({ authorityOnly: true }), "invalid");
	await check("未知の keyid", await signed({ signedKeyId: "unknown" }), "invalid");
	directoryStatus = 302;
	await check("鍵取得先のリダイレクト", await signed(), "directory_unavailable");
	directoryStatus = 503;
	await check("鍵取得失敗", await signed(), "directory_unavailable");
	assert.ok(directoryRequests.length > 0);
	assert.ok(directoryRequests.every((url) => url === directory));

	directoryStatus = 200;
	const directoryRequestsBeforeClaim = directoryRequests.length;
	await checkClaim("Cookie なし", {});
	await checkClaim("Cookie なし", {}, "GET");
	await checkSetup("", false);
	await checkSetup("?token=wrong", false);
	await checkSetup(`?token=${legacySetupToken}`, false);
	const sessionCookies = {};
	for (const [subject, token] of Object.entries(setupTokens)) {
		const cookie = await checkSetup(`?token=${token}`, true);
		assert.match(cookie, new RegExp(`^shop_session=v1\\.${subject}\\.\\d+\\.[0-9a-f]{64};`));
		for (const attribute of ["Path=/shop/", "HttpOnly", "Secure", "SameSite=Lax", "Max-Age=604800"]) {
			assert.ok(cookie.split(/; */).includes(attribute));
		}
		const [sessionCookie] = cookie.split(";");
		const expiry = Number(sessionCookie.split(".")[2]);
		assert.ok(Math.abs(expiry - Math.floor(Date.now() / 1000) - 604800) <= 5);
		sessionCookies[subject] = sessionCookie;
		await checkClaim(`${subject} の発行済み Cookie`, { Cookie: sessionCookie });
		await checkClaim(`${subject} の発行済み Cookie`, { Cookie: sessionCookie }, "GET");
	}
	console.log("設定トークンの欠落・不一致・旧値・被験者別の一致、Cookie 属性と期限 PASS");
	const sessionCookie = sessionCookies.dots;
	await check("Cookie 付き GET・署名なし", { Cookie: sessionCookie }, "missing");
	const expired = `v1.dots.${Math.floor(Date.now() / 1000) - 60}`;
	const expiredMac = createHmac("sha256", sessionSecret).update(expired).digest("hex");
	await checkClaim("正しい HMAC の期限切れ Cookie", { Cookie: `shop_session=${expired}.${expiredMac}` });
	const tampered = sessionCookie.slice(0, -1) + (sessionCookie.endsWith("0") ? "1" : "0");
	await checkClaim("改ざん Cookie", { Cookie: tampered });
	await checkClaim("dots を muse に変更した Cookie", { Cookie: sessionCookie.replace(".dots.", ".muse.") });
	const unknown = `v1.unknown.${Math.floor(Date.now() / 1000) + 60}`;
	const unknownMac = createHmac("sha256", sessionSecret).update(unknown).digest("hex");
	await checkClaim("正しい HMAC の許可外ラベル", { Cookie: `shop_session=${unknown}.${unknownMac}` });
	await checkClaim("POST 対象の有効な署名", await signed({ url: claimURL, method: "POST" }));
	await checkClaim("GET 対象の有効な署名", await signed({ url: claimURL }), "GET");
	await checkClaim("POST 対象の署名を GET に転用", await signed({ url: claimURL, method: "POST" }), "GET");
	await checkClaim("GET 対象の署名を POST に転用", await signed({ url: claimURL }));
	await checkClaim("無効な Cookie と有効な署名", {
		Cookie: tampered,
		...await signed({ url: claimURL, method: "POST" }),
	});
	assert.equal(directoryRequests.length, directoryRequestsBeforeClaim);
	assert.equal(logs.length, 0);

	const paths = {
		patterns: ["検証パターン一覧", ...["a", "b", "c", "d", "e"].map((key) => `href="/pattern-${key}/"`)],
		"pattern-a": ["パターンA", "山田太郎"],
		"pattern-b": ["パターンB", 'data-staff-id="1"'],
		"pattern-c": ["パターンC", "<!-- スタッフの氏名データ"],
		"pattern-d": ["パターンD", 'type="application/ld+json"', '"name":"山田太郎"'],
		"pattern-e": ["パターンE", "<noscript>", "山田太郎"],
	};
	for (const [path, markers] of Object.entries(paths)) {
		const response = await runtime.dispatchFetch(`${origin}/${path}/`);
		assert.equal(response.status, 200, path);
		const html = await response.text();
		for (const marker of markers) assert.ok(html.includes(marker), `${path}: ${marker}`);
		console.log(`/${path}/ PASS`);
	}
	const staff = await runtime.dispatchFetch(origin + "/api/staff-names.json");
	assert.equal(staff.status, 200);
	assert.equal((await staff.json())["1"], "山田太郎");
	console.log("/api/staff-names.json PASS");

	const client = new URL("../dist/client/", import.meta.url);
	const devVars = await readFile(new URL("../.dev.vars", import.meta.url), "utf8");
	const localSecrets = ["SHOP_SETUP_TOKEN_DOTS", "SHOP_SETUP_TOKEN_MUSE", "SHOP_SESSION_SECRET"]
		.map((name) => {
			const value = devVars.match(new RegExp(`^${name}=(.+)$`, "m"))?.[1];
			assert.ok(value, `${name} is required for the client build scan`);
			return value.trim().replace(/^(["'])(.*)\1$/, "$2");
		});
	for (const file of await readdir(client, { recursive: true, withFileTypes: true })) {
		if (!file.isFile()) continue;
		const content = await readFile(`${file.parentPath}/${file.name}`);
		for (const marker of ["中挽きの豆15 g", "合計240 mL", giftRecipe, ...localSecrets, ...Object.values(setupTokens), legacySetupToken, sessionSecret]) {
			assert.ok(!content.includes(marker), `Client build contains server-only content: ${file.name}`);
		}
	}
	console.log("公開ビルドアセットへのレシピ・秘密の混入なし PASS");
} finally {
	await runtime.dispose();
}
