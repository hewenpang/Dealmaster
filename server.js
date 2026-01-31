require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const platforms = require('./services/platforms');
const agent = require('./agent');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || '';
const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';
const USE_AGENT = process.env.USE_AGENT === '1' || process.env.USE_AGENT === 'true';
const parseCartFromImage = require('./skills/parseCartFromImage');

function buildVerifyLinks(keyword) {
  const q = encodeURIComponent(String(keyword).slice(0, 40) || '日用品');
  return [
    { label: '京东搜索', url: `https://search.jd.com/Search?enc=utf-8&keyword=${q}`, detailUrl: `https://search.jd.com/Search?enc=utf-8&keyword=${q}` },
    { label: '淘宝搜索', url: `https://s.taobao.com/search?q=${q}`, detailUrl: `https://s.taobao.com/search?q=${q}` },
    { label: '拼多多搜索', url: `https://mobile.yangkeduo.com/search_result.html?search_key=${q}`, detailUrl: `https://mobile.yangkeduo.com/search_result.html?search_key=${q}` },
  ];
}

/** 从请求体中提取纯 base64（兼容各种 data URL 写法） */
function extractBase64(raw) {
  if (typeof raw !== 'string' || !raw.length) return '';
  let s = raw.trim();
  // 去掉 data:xxx;base64, 或 data:base64, 等任意前缀（到第一个逗号为止）
  if (/^data:/i.test(s)) {
    const comma = s.indexOf(',');
    if (comma !== -1) s = s.slice(comma + 1);
  }
  // 去掉所有空白，只保留标准 base64 字符（避免部分环境带换行等导致校验失败）
  s = s.replace(/\s/g, '').replace(/[^A-Za-z0-9+/=]/g, '');
  return s;
}

/** 解析购物车截图（OCR + LLM 解析为商品列表） */
app.post('/api/parse-cart-image', async (req, res) => {
  let imageBuffer = null;
  const raw = req.body?.image;
  if (typeof raw === 'string' && raw.length > 0) {
    const base64 = extractBase64(raw);
    if (!base64.length) {
      return res.status(400).json({ error: '未识别到有效图片数据，请使用 JPG 或 PNG 格式截图重试' });
    }
    try {
      imageBuffer = Buffer.from(base64, 'base64');
    } catch (e) {
      return res.status(400).json({ error: '图片数据无效，请使用 JPG 或 PNG 格式截图重试' });
    }
    if (imageBuffer.length < 50) {
      return res.status(400).json({ error: '图片过小或损坏，请重新选择截图' });
    }
  }
  try {
    const { items } = await parseCartFromImage.run(imageBuffer);
    return res.json({ items: items || [] });
  } catch (e) {
    console.error('parse-cart-image', e.message);
    const msg = e.message || '';
    const friendly = /expected pattern|did not match|pattern/i.test(msg)
      ? '当前图片格式可能不被支持，请使用 JPG 或 PNG 格式截图重试'
      : '解析失败：' + msg;
    return res.status(500).json({ error: friendly });
  }
});

/** 接受目标商品（单个或多样）：targetProduct 字符串 或 targetProducts 字符串数组 */
app.post('/api/savings-report', async (req, res) => {
  const { targetProduct, targetProducts } = req.body;
  const list = Array.isArray(targetProducts) && targetProducts.length
    ? targetProducts.map((s) => String(s).trim()).filter(Boolean)
    : targetProduct
      ? [String(targetProduct).trim()].filter(Boolean)
      : [];
  if (!list.length) {
    return res.status(400).json({ error: '请填写至少一个目标商品，例如：海飞丝-洗发水 500ml；支持多行/多样商品' });
  }
  const product = list[0];
  const cartLabel = list.length === 1 ? product : `共 ${list.length} 件：${list.slice(0, 3).join('、')}${list.length > 3 ? '...' : ''}`;
  const cartText = list.map((name, i) => `- ${name}`).join('\n');

  let targetProductInfo = null;
  let platformLinks = buildVerifyLinks(product);
  try {
    const info = await platforms.getProductInfo(product);
    targetProductInfo = info.target;
    const linksFromPlatform = platforms.toReportLinks(info.platforms);
    if (linksFromPlatform && linksFromPlatform.length) {
      platformLinks = linksFromPlatform;
    }
  } catch (e) {
    console.warn('platform getProductInfo', e.message);
  }

  const productVerifyLinks = list.map((name) => ({ productName: name, links: buildVerifyLinks(name) }));
  const targetProductInfos = list.map((name, i) => {
    if (i === 0 && targetProductInfo) {
      return {
        name: targetProductInfo.name || name,
        price: targetProductInfo.price,
        image: targetProductInfo.image,
        detailUrl: targetProductInfo.detailUrl,
        links: platformLinks,
      };
    }
    const links = buildVerifyLinks(name);
    return { name, price: null, image: null, detailUrl: links[0]?.url, links };
  });

  if (USE_AGENT && DEEPSEEK_API_KEY) {
    try {
      const report = await agent.runAgent(product, list);
      report.targetProductInfo = report.targetProductInfo || targetProductInfo;
      report.cartItems = list;
      report.productVerifyLinks = report.productVerifyLinks || productVerifyLinks;
      report.targetProductInfos = report.targetProductInfos || targetProductInfos;
      if (platformLinks.length) {
        if (report.optimalStrategy) report.optimalStrategy.links = platformLinks;
        (report.otherOptions || []).forEach(opt => { opt.links = platformLinks; });
      }
      return res.json({ demo: false, report });
    } catch (e) {
      console.error('agent error', e.message);
      return res.json({
        demo: true,
        report: getMockReport(product, platformLinks, targetProductInfo, list, productVerifyLinks, targetProductInfos),
        apiError: 'Agent 执行失败：' + (e.message || ''),
      });
    }
  }

  if (!DEEPSEEK_API_KEY) {
    return res.json({
      demo: true,
      report: getMockReport(product, platformLinks, targetProductInfo, list, productVerifyLinks, targetProductInfos),
    });
  }

  const prompt = `你是「省钱官」省钱策略 Copilot。用户输入了**目标商品/购物车**（可能多样），请按以下流程生成报告。重点放在**平台优惠与营销套路**，帮用户识破满减陷阱、虚假折扣、凑单套路等。

【流程说明】
1. 目标商品/购物车：\n${cartText}\n（已确定，共 ${list.length} 件）
2. 各平台价格与优惠：根据常识给出京东/淘宝/拼多多的合理预估价，并**重点分析各平台当前券、满减、支付优惠、营销话术**（如「限时」「秒杀」「满X减Y」的真实门槛）。
3. 反营销计算：在「不创造额外需求」前提下，针对整单计算最优实付；识破**凑单诱导、先涨后降、虚假对比价**等套路，给出凑单/领券/换平台等备选方案及各自真实节省额。
4. 可替换推荐：针对主要品类，推荐 2～3 个同品类不同品牌替代商品，并简要说明为何可替换（功效、品牌力、价格、用途等）。

【输出要求】
- 决策思路要突出**平台优惠规则**和**识破营销策略**，断句清晰，每句话简短。
- 其余方案中，**每个方案的标题必须包含该方案的最终实付价格**，例如：「凑单再减 ￥89.00」。
- 每个方案需提供：**简略步骤**（stepsBrief，3 条以内）和**详细方案与比价计算过程**（stepsDetail，说明用了哪些券/满减、如何识破营销话术）。

请**仅**返回一个合法 JSON，不要 markdown 代码块或其它文字：

{
  "optimalStrategy": {
    "finalPrice": "￥XX.00",
    "decisionLogic": "2～3 句简短说明，断句清晰。说明为何这是最优、依据哪些券/活动/比价。",
    "links": [
      { "label": "京东比价", "url": "https://search.jd.com/Search?enc=utf-8&keyword=关键词" },
      { "label": "淘宝比价", "url": "https://s.taobao.com/search?q=关键词" }
    ],
    "stepsBrief": ["步骤1", "步骤2"],
    "stepsDetail": "详细比价与计算过程：原价、各平台价、适用券、最终实付计算。"
  },
  "executionSteps": {
    "needSteps": false,
    "steps": []
  },
  "otherOptions": [
    {
      "rank": 1,
      "title": "方案名称 ￥XX.00",
      "finalPrice": "￥XX.00",
      "description": "一句话描述。",
      "stepsBrief": ["简略步骤1", "简略步骤2"],
      "stepsDetail": "详细方案与比价计算过程（用户可展开查看）。",
      "keyAmounts": "关键金额说明",
      "competitorPrices": "各平台价格说明",
      "links": [{ "label": "查证", "url": "https://..." }]
    }
  ],
  "replaceableProducts": [
    {
      "brand": "品牌名",
      "product": "商品名",
      "price": "￥XX",
      "reason": "从功效、品牌力、价格、用途等方面精简 1～2 句说明为何可替换。"
    }
  ]
}`;

  try {
    const resp = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 4096,
      }),
    });

    const data = await resp.json();
    if (data.error) {
      const msg = data.error.message || JSON.stringify(data.error);
      console.error('DeepSeek API 错误:', msg);
      return res.json({
        demo: true,
        report: getMockReport(product, platformLinks, targetProductInfo, list, productVerifyLinks, targetProductInfos),
        apiError: 'DeepSeek 调用失败：' + (msg.includes('api_key') || resp.status === 401 ? 'API Key 无效或未开通。' : msg),
      });
    }

    const text = data.choices?.[0]?.message?.content?.trim() || '';
    if (!text || text.length < 10) {
      return res.json({
        demo: true,
        report: getMockReport(product, platformLinks, targetProductInfo, list, productVerifyLinks, targetProductInfos),
        apiError: 'DeepSeek 返回为空，已改用模拟数据。',
      });
    }

    let report;
    try {
      const jsonStr = text.replace(/```json?\s*/g, '').replace(/```\s*/g, '').trim();
      report = JSON.parse(jsonStr);
      report = normalizeReport(report, product, platformLinks);
      report.targetProductInfo = targetProductInfo;
      report.cartItems = list;
      report.productVerifyLinks = productVerifyLinks;
      report.targetProductInfos = targetProductInfos;
    } catch (parseErr) {
      console.warn('DeepSeek 返回非合法 JSON', parseErr.message);
      return res.json({
        demo: true,
        report: getMockReport(product, platformLinks, targetProductInfo, list, productVerifyLinks, targetProductInfos),
        apiError: '返回格式异常，已改用模拟数据。' + (parseErr.message ? ' ' + parseErr.message : ''),
      });
    }
    return res.json({ demo: false, report });
  } catch (err) {
    console.error('DeepSeek 请求错误:', err.message);
    return res.json({
      demo: true,
      report: getMockReport(product, platformLinks, targetProductInfo, list, productVerifyLinks, targetProductInfos),
      apiError: 'DeepSeek 调用失败：' + (err.message || '网络请求失败').replace(/^.*?fetch failed.*$/i, '网络请求失败，请检查网络或代理。'),
    });
  }
});

/** 流式报告：通过 SSE 推送每个 Skill 步骤，前端可动态展示 */
const STREAM_STEPS = [
  { key: 'fetchProductInfo', label: '获取商品信息' },
  { key: 'calculateSavings', label: '计算省钱方案' },
  { key: 'recommendReplacements', label: '生成同品类推荐' },
];
function writeSSE(res, obj) {
  res.write('data: ' + JSON.stringify(obj) + '\n\n');
}

app.post('/api/savings-report-stream', async (req, res) => {
  const { targetProduct, targetProducts } = req.body;
  const list = Array.isArray(targetProducts) && targetProducts.length
    ? targetProducts.map((s) => String(s).trim()).filter(Boolean)
    : targetProduct
      ? [String(targetProduct).trim()].filter(Boolean)
      : [];
  if (!list.length) {
    return res.status(400).json({ error: '请填写至少一个目标商品' });
  }
  const product = list[0];
  const cartText = list.map((name, i) => `- ${name}`).join('\n');

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders && res.flushHeaders();

  try {
    if (USE_AGENT && DEEPSEEK_API_KEY) {
      const report = await agent.runAgent(product, list, (step, status) => {
        writeSSE(res, { step, status });
      });
      let platformLinks = (report.targetProductInfos && report.targetProductInfos[0] && report.targetProductInfos[0].links) || buildVerifyLinks(product);
      try {
        const info = await platforms.getProductInfo(product);
        const linksFromPlatform = platforms.toReportLinks(info.platforms);
        if (linksFromPlatform && linksFromPlatform.length) platformLinks = linksFromPlatform;
      } catch (e) {}
      if (platformLinks.length) {
        if (report.optimalStrategy) report.optimalStrategy.links = platformLinks;
        (report.otherOptions || []).forEach(opt => { opt.links = platformLinks; });
      }
      writeSSE(res, { step: 'report', report: { demo: false, report } });
    } else {
      writeSSE(res, { step: 'fetchProductInfo', status: 'done' });
      let targetProductInfo = null;
      let platformLinks = buildVerifyLinks(product);
      try {
        const info = await platforms.getProductInfo(product);
        targetProductInfo = info.target;
        const linksFromPlatform = platforms.toReportLinks(info.platforms);
        if (linksFromPlatform && linksFromPlatform.length) platformLinks = linksFromPlatform;
      } catch (e) {}
      const productVerifyLinks = list.map((name) => ({ productName: name, links: buildVerifyLinks(name) }));
      const targetProductInfos = list.map((name, i) => {
        if (i === 0 && targetProductInfo) {
          return { name: targetProductInfo.name || name, price: targetProductInfo.price, image: targetProductInfo.image, detailUrl: targetProductInfo.detailUrl, links: platformLinks };
        }
        const links = buildVerifyLinks(name);
        return { name, price: null, image: null, detailUrl: links[0]?.url, links };
      });
      writeSSE(res, { step: 'calculateSavings', status: 'running' });
      if (!DEEPSEEK_API_KEY) {
        writeSSE(res, { step: 'calculateSavings', status: 'done' });
        writeSSE(res, { step: 'recommendReplacements', status: 'done' });
        writeSSE(res, { step: 'report', report: { demo: true, report: getMockReport(product, platformLinks, targetProductInfo, list, productVerifyLinks, targetProductInfos) } });
      } else {
        const prompt = `你是「省钱官」省钱策略 Copilot。用户输入了**目标商品/购物车**（可能多样），请按以下流程生成报告。重点放在**平台优惠与营销套路**，帮用户识破满减陷阱、虚假折扣、凑单套路等。只返回一个合法 JSON，不要 markdown。

目标商品/购物车：\n${cartText}\n（共 ${list.length} 件）

输出 JSON 结构：{"optimalStrategy":{"finalPrice":"￥XX.00","decisionLogic":"2～3句，突出平台券与识破营销","links":[],"stepsBrief":[],"stepsDetail":""},"executionSteps":{"needSteps":false,"steps":[]},"otherOptions":[{"rank":1,"title":"方案名 ￥XX.00","finalPrice":"￥XX.00","description":"","stepsBrief":[],"stepsDetail":"","keyAmounts":"","links":[]}],"replaceableProducts":[{"brand":"","product":"","price":"","reason":""}]}`;
        const resp = await fetch(DEEPSEEK_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${DEEPSEEK_API_KEY}` },
          body: JSON.stringify({ model: 'deepseek-chat', messages: [{ role: 'user', content: prompt }], max_tokens: 4096 }),
        });
        const data = await resp.json();
        let report = getMockReport(product, platformLinks, targetProductInfo, list, productVerifyLinks, targetProductInfos);
        if (!data.error && data.choices?.[0]?.message?.content) {
          const text = data.choices[0].message.content.trim().replace(/```json?\s*/g, '').replace(/```\s*/g, '').trim();
          try {
            report = JSON.parse(text);
            report = normalizeReport(report, product, platformLinks);
            report.targetProductInfo = targetProductInfo;
            report.cartItems = list;
            report.productVerifyLinks = productVerifyLinks;
            report.targetProductInfos = targetProductInfos;
          } catch (e) {}
        }
        writeSSE(res, { step: 'calculateSavings', status: 'done' });
        writeSSE(res, { step: 'recommendReplacements', status: 'done' });
        writeSSE(res, { step: 'report', report: { demo: !!data.error, report } });
      }
    }
  } catch (e) {
    console.error('savings-report-stream', e.message);
    writeSSE(res, { step: 'error', error: e.message });
  }
  res.end();
});

function normalizeReport(report, product, links) {
  const safeLinks = (links || []).map(l => ({ label: l.label, url: l.url || l.detailUrl, detailUrl: l.detailUrl || l.url }));
  if (!report.optimalStrategy?.links?.length) {
    report.optimalStrategy = report.optimalStrategy || {};
    report.optimalStrategy.links = safeLinks;
  }
  if (!Array.isArray(report.otherOptions)) report.otherOptions = [];
  report.otherOptions.forEach((opt, i) => {
    opt.rank = opt.rank ?? i + 1;
    if (!opt.links?.length) opt.links = safeLinks.map(l => ({ ...l }));
    if (!opt.title && opt.finalPrice) opt.title = `方案${i + 1} ${opt.finalPrice}`;
    if (!opt.title) opt.title = `方案${i + 1}`;
  });
  if (!report.executionSteps) report.executionSteps = { needSteps: false, steps: [] };
  if (!Array.isArray(report.replaceableProducts)) report.replaceableProducts = [];
  if (!Array.isArray(report.replaceableByProduct)) report.replaceableByProduct = [];
  if (!Array.isArray(report.productVerifyLinks)) report.productVerifyLinks = [];
  if (!Array.isArray(report.targetProductInfos)) report.targetProductInfos = [];
  return report;
}

function getMockReport(product, links, targetProductInfo, cartItems, productVerifyLinks, targetProductInfos) {
  const safeLinks = (links || []).map(l => ({ label: l.label, url: l.url || l.detailUrl, detailUrl: l.detailUrl || l.url }));
  const items = cartItems && cartItems.length ? cartItems : [product];
  const verifyLinks = productVerifyLinks && productVerifyLinks.length
    ? productVerifyLinks
    : items.map((name) => ({ productName: name, links: buildVerifyLinks(name) }));
  const infos = targetProductInfos && targetProductInfos.length
    ? targetProductInfos
    : items.map((name, i) => (i === 0 && targetProductInfo
      ? { name: targetProductInfo.name || name, price: targetProductInfo.price, image: targetProductInfo.image, detailUrl: targetProductInfo.detailUrl, links: safeLinks }
      : { name, price: null, image: null, detailUrl: safeLinks[0]?.url, links: buildVerifyLinks(name) }));
  return {
    cartItems: items,
    targetProductInfo: targetProductInfo || {
      name: product,
      price: '￥98',
      image: `https://via.placeholder.com/200x200?text=${encodeURIComponent(String(product).slice(0, 8))}`,
      detailUrl: safeLinks[0]?.url || `https://search.jd.com/Search?enc=utf-8&keyword=${encodeURIComponent(product)}`,
    },
    optimalStrategy: {
      finalPrice: '￥98.00',
      decisionLogic: '以当前目标商品在京东、淘宝的常见活动价为参考，优先使用店铺券与支付满减。在不凑单的前提下，本方案为最优实付。',
      links: safeLinks,
      stepsBrief: ['在结算页领取店铺券', '支付时选择参与满减的银行卡'],
      stepsDetail: '原价 ￥119；京东店铺券 -￥10；支付满减 -￥11；最终实付 ￥98。',
    },
    executionSteps: { needSteps: false, steps: [] },
    otherOptions: [
      {
        rank: 1,
        title: '凑单再减 ￥89.00',
        finalPrice: '￥89.00',
        description: '加购一件约 ￥19 的日用消耗品可触发满减，总价再降约 ￥9。',
        stepsBrief: ['加购指定凑单品', '领满减券', '结算时勾选券'],
        stepsDetail: '原价 ￥119 + 凑单 ￥19 = ￥138；满 129 减 30 后 ￥108；再叠加店铺券 -￥10、支付减 -￥9；最终实付 ￥89。',
        keyAmounts: '满 129 减 30，再叠加券与支付减',
        competitorPrices: '京东/淘宝同款活动价约 ￥99～109',
        links: safeLinks,
      },
      {
        rank: 2,
        title: '换平台下单 ￥92.00',
        finalPrice: '￥92.00',
        description: '拼多多百亿补贴同款约 ￥92，可节省约 ￥6。',
        stepsBrief: ['在拼多多搜索同款', '进入百亿补贴页下单'],
        stepsDetail: '京东/淘宝当前约 ￥98；拼多多百亿补贴同款 ￥92，价差 ￥6。需自行对比保质期与发货速度。',
        keyAmounts: '百亿补贴价 ￥92',
        competitorPrices: '拼多多百亿补贴 ￥92',
        links: safeLinks,
      },
    ],
    productVerifyLinks: verifyLinks,
    targetProductInfos: infos,
    replaceableProducts: [
      { brand: '清扬', product: '洗发水 500ml', price: '￥45', reason: '功效相近、去屑定位相同；品牌力相当；单价更低，适合预算敏感。', image: 'https://via.placeholder.com/120x120?text=清扬' },
      { brand: '飘柔', product: '洗发水 500ml', price: '￥32', reason: '基础清洁够用、品牌认知度高；价格优势明显；适合日常消耗。', image: 'https://via.placeholder.com/120x120?text=飘柔' },
    ],
    replaceableByProduct: items.map((name) => ({
      productName: name,
      items: [
        { brand: '清扬', product: '洗发水 500ml', price: '￥45', reason: '功效相近、去屑定位相同。', image: 'https://via.placeholder.com/120x120?text=清扬' },
        { brand: '飘柔', product: '洗发水 500ml', price: '￥32', reason: '基础清洁够用、价格优势明显。', image: 'https://via.placeholder.com/120x120?text=飘柔' },
      ],
    })),
  };
}

const PORT = Number(process.env.PORT) || 3000;

function startServer(port) {
  const server = app.listen(port, () => {
    console.log(`DealMaster 演示服务: http://localhost:${server.address().port}`);
    if (!process.env.DEEPSEEK_API_KEY) {
      console.log('未设置 DEEPSEEK_API_KEY，将使用模拟报告。');
    } else {
      console.log('已检测到 DEEPSEEK_API_KEY，将调用 DeepSeek API。');
    }
  });
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      const next = port === 3000 ? 3001 : port + 1;
      console.warn(`端口 ${port} 已被占用，尝试使用 ${next} ...`);
      startServer(next);
    } else {
      throw err;
    }
  });
}

startServer(PORT);
