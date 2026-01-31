/**
 * Skill: 根据目标商品与各平台价格，生成最优策略 + 执行步骤 + 其余方案
 * 单次较小 prompt，只输出 JSON 报告主体，不含可替换推荐
 */
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || '';
const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';

async function callModel(messages, maxTokens = 2048) {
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

async function run(product, platformPrices, platformLinks, cartItems) {
  const pricesText = platformPrices
    ? Object.entries(platformPrices)
        .map(([k, v]) => `${k}: ${v.price || v}`)
        .join('；')
    : '京东/淘宝/拼多多 常见活动价（请按常识估算）';
  const cartText = Array.isArray(cartItems) && cartItems.length
    ? cartItems.map((name, i) => `- ${name}`).join('\n')
    : product;

  const prompt = `你是「省钱官」省钱策略 Copilot。仅根据目标商品/购物车与各平台价格，生成省钱报告**主体**（不要可替换推荐）。重点放在**平台优惠规则**与**识破营销策略**（满减门槛、先涨后降、凑单诱导、虚假对比价等）。断句清晰，方案标题含最终价。只返回一个合法 JSON，不要 markdown。

目标商品/购物车：\n${cartText}
各平台价格参考：${pricesText}

输出 JSON 结构：
{
  "optimalStrategy": {
    "finalPrice": "￥XX.00",
    "decisionLogic": "2～3 句简短说明。",
    "links": [{"label": "京东商品页", "url": "详情页直链"}, {"label": "淘宝商品页", "url": "详情页直链"}],
    "stepsBrief": ["步骤1", "步骤2"],
    "stepsDetail": "详细比价与计算过程。"
  },
  "executionSteps": { "needSteps": false, "steps": [] },
  "otherOptions": [
    {
      "rank": 1,
      "title": "方案名 ￥XX.00",
      "finalPrice": "￥XX.00",
      "description": "一句话",
      "stepsBrief": [],
      "stepsDetail": "详细过程",
      "keyAmounts": "",
      "competitorPrices": "",
      "links": [{"label": "京东商品页", "url": "详情页直链"}]
    }
  ]
}

注意：links 中的 url 必须是商品详情页直链，不要用搜索页。`;

  const text = await callModel([{ role: 'user', content: prompt }]);
  if (!text) return null;
  const jsonStr = text.replace(/```json?\s*/g, '').replace(/```\s*/g, '').trim();
  const report = JSON.parse(jsonStr);
  report.optimalStrategy = report.optimalStrategy || {};
  report.optimalStrategy.links = platformLinks && platformLinks.length ? platformLinks : report.optimalStrategy.links || [];
  report.otherOptions = report.otherOptions || [];
  report.otherOptions.forEach((opt, i) => {
    opt.links = platformLinks && platformLinks.length ? platformLinks : opt.links || [];
  });
  return report;
}

module.exports = { run };
