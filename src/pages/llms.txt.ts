import type { APIRoute } from "astro";
import { shopMarkdown } from "../server/shop-listing";

export const prerender = false;

export const GET: APIRoute = () => {
	console.info(JSON.stringify({ event: "llms_txt_requested", path: "/llms.txt" }));
	return new Response(`# サイト概要

> Web 制作に関する記事と、月窓珈琲店の商品情報を掲載しています。

- [記事一覧](/posts/)
- [月窓珈琲店](/shop/)

${shopMarkdown}`, {
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
};
