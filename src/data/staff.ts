// 検証用の架空データ（実在の人物・会社ではありません）
export interface StaffMember {
	id: string;
	name: string;
	role: string;
	initial: string;
	photo: string;
}

export const companyName = "架空商事株式会社";

export const staff: StaffMember[] = [
	{ id: "1", name: "山田太郎", role: "代表取締役", initial: "山", photo: "/assets/members/member-01.svg" },
	{ id: "2", name: "佐藤花子", role: "開発スタッフ", initial: "佐", photo: "/assets/members/member-02.svg" },
	{ id: "3", name: "鈴木一郎", role: "開発スタッフ", initial: "鈴", photo: "/assets/members/member-03.svg" },
	{ id: "4", name: "高橋美咲", role: "デザイナー", initial: "高", photo: "/assets/members/member-04.svg" },
];

export const staffNamesJson: Record<string, string> = Object.fromEntries(
	staff.map((s) => [s.id, s.name]),
);
