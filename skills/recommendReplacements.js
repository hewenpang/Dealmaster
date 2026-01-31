/**
 * Skill: 根据目标商品，推荐同品类可替换商品（品牌、价格、理由、主图）
 * 单次较小 prompt，只输出 replaceableProducts 数组
 */
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || '';
const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';

async function callModel(messages, maxTokens = 1024) {
  if (!DEEPSEEK_API_KEY) return null;
  const resp = await fetch(DEEPSEEK_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages,
      max_tokens: maxTokens,
    }),
  });
  const data = await resp.json();
  if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
  return data.choices?.[0]?.message?.content?.trim() || '';
}

async function run(product) {
  const prompt = `你是「省钱官」AI。仅根据目标商品，推荐 2～3 个同品类、不同品牌的可替换商品。只返回一个合法 JSON 数组，不要 markdown。

目标商品：${product}

输出格式：
[
  { "brand": "品牌", "product": "商品名", "price": "￥XX", "reason": "功效、品牌力、价格、用途 精简 1～2 句。", "image": "主图 URL（可留空）", "detailUrl": "商品详情页 URL（可留空）" }
]`;

  const text = await callModel([{ role: 'user', content: prompt }]);
  if (!text) return [];
  const jsonStr = text.replace(/```json?\s*/g, '').replace(/```\s*/g, '').trim();
  return JSON.parse(jsonStr);
}

module.exports = { run };
