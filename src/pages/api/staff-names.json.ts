import { staffNamesJson } from "../../data/staff";

// パターンB/C/E用：氏名データを後読みするためのJSONエンドポイント
// （スマカク方式 /api/staff-names.json の再現）
export const GET = () =>
	new Response(JSON.stringify(staffNamesJson), {
		headers: { "content-type": "application/json; charset=utf-8" },
	});
