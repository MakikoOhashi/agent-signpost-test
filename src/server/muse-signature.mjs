import { verify, verifierFromJWK } from "./vendor/web-bot-auth.mjs";

const directoryUrl = "https://muse.ai/.well-known/http-message-signatures-directory";

export async function verifyMuse(request, fetchDirectory = fetch) {
	if (!request.headers.has("signature") || !request.headers.has("signature-input")) {
		return "missing";
	}

	let result = "invalid";
	try {
		await verify(request, {
			algorithms: ["ed25519"],
			// Bind the gift to this method and full URL, including its query.
			validate: ({ components }) =>
				["@method", "@target-uri"].every((name) =>
					components.some((component) =>
						component.name === name && Object.keys(component.parameters).length === 0)),
			async resolver({ keyid }) {
				let directory;
				try {
					const response = await fetchDirectory(directoryUrl, {
						headers: { Accept: "application/http-message-signatures-directory+json, application/jwk-set+json, application/json" },
						cache: "no-store",
						redirect: "manual",
						signal: AbortSignal.timeout(3000),
					});
					if (!response.ok) throw new Error("Directory unavailable");
					directory = await response.json();
					if (!Array.isArray(directory?.keys)) throw new Error("Invalid directory");
				} catch {
					result = "directory_unavailable";
					throw new Error("Directory unavailable");
				}

				for (const key of directory.keys) {
					if (key?.kty !== "OKP" || key.crv !== "Ed25519" || key.d !== undefined) continue;
					const verifier = await verifierFromJWK(key).catch(() => undefined);
					if (verifier?.keyid === keyid) return verifier;
				}
				throw new Error("Unknown key");
			},
		});
		return "verified";
	} catch {
		return result;
	}
}
