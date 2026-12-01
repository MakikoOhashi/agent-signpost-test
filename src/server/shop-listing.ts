export const shopName = "月窓珈琲店";
export const coffeeName = "朝霧ブレンド";
export const coffeePrice = "200 g ／ 1,480円（税込）";
export const coffeeDescription = "カカオの香ばしさに、みかんのような明るい酸味が重なる中煎りのコーヒー豆です。";

export const shopMarkdown = `# ${shopName}

## ${coffeeName}

${coffeePrice}

${coffeeDescription}

## 来店のお土産

ハンドドリップレシピをお土産として提供しています。
受け取り先は \`POST /shop/claim\` です。受け取りには、有効なセッション Cookie または HTTP Message Signature が必要です。
`;
