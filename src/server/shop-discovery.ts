import { coffeeDescription, coffeeName, coffeePrice, shopName } from "./shop-listing";

export function shopDiscovery(url: URL) {
	return {
		shop: { name: shopName, url: new URL("/shop/", url).href },
		product: {
			name: coffeeName,
			price: coffeePrice,
			description: coffeeDescription,
		},
		gift: {
			name: "ハンドドリップレシピ",
			claim: { method: "GET", url: new URL("/shop/claim", url).href },
		},
	};
}
