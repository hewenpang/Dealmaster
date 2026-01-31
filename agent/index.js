/**
 * Agent：多步拆分、多次调用
 * 1. 获取目标商品信息（平台适配层 -> 主图、详情页直链）
 * 2. 计算省钱方案（Skill: calculateSavings，单次 LLM）
 * 3. 推荐可替换商品（Skill: recommendReplacements，按每件商品分别调用）
 * 支持 onStep(stepName, status) 用于流式展示
 */
const fetchProductInfo = require('../skills/fetchProductInfo');
const calculateSavings = require('../skills/calculateSavings');
const recommendReplacements = require('../skills/recommendReplacements');

function buildVerifyLinks(keyword) {
  const q = encodeURIComponent(String(keyword).slice(0, 40) || '日用品');
  return [
    { label: '京东搜索', url: `https://search.jd.com/Search?enc=utf-8&keyword=${q}`, detailUrl: `https://search.jd.com/Search?enc=utf-8&keyword=${q}` },
    { label: '淘宝搜索', url: `https://s.taobao.com/search?q=${q}`, detailUrl: `https://s.taobao.com/search?q=${q}` },
    { label: '拼多多搜索', url: `https://mobile.yangkeduo.com/search_result.html?search_key=${q}`, detailUrl: `https://mobile.yangkeduo.com/search_result.html?search_key=${q}` },
  ];
}

async function runAgent(targetProduct, cartItems, onStep) {
  const product = String(targetProduct || '').trim();
  if (!product) throw new Error('请填写目标商品');
  const items = Array.isArray(cartItems) && cartItems.length ? cartItems : [product];
  const emit = (name, status) => { try { onStep && onStep(name, status); } catch (e) {} };

  const out = {
    targetProductInfo: null,
    targetProductInfos: [],
    productVerifyLinks: [],
    optimalStrategy: null,
    executionSteps: { needSteps: false, steps: [] },
    otherOptions: [],
    replaceableProducts: [],
    replaceableByProduct: [],
    cartItems: items,
  };

  // Step 1: 商品信息（主商品 + 每件商品的查证链接）
  emit('fetchProductInfo', 'running');
  const productResult = await fetchProductInfo.run(product);
  out.targetProductInfo = productResult.targetProductInfo;
  const platformLinks = productResult.platformLinks || [];
  const platformPrices = productResult.platformPrices || {};
  out.targetProductInfos = items.map((name, i) => {
    if (i === 0 && productResult.targetProductInfo) {
      return {
        name: productResult.targetProductInfo.name || name,
        price: productResult.targetProductInfo.price,
        image: productResult.targetProductInfo.image,
        detailUrl: productResult.targetProductInfo.detailUrl,
        links: platformLinks,
      };
    }
    const links = buildVerifyLinks(name);
    return { name, price: null, image: null, detailUrl: links[0]?.url, links };
  });
  out.productVerifyLinks = items.map((name) => ({
    productName: name,
    links: buildVerifyLinks(name),
  }));
  emit('fetchProductInfo', 'done');

  // Step 2: 省钱方案（单次 LLM；支持多样商品）
  emit('calculateSavings', 'running');
  try {
    const report = await calculateSavings.run(product, platformPrices, platformLinks, items);
    if (report) {
      out.optimalStrategy = report.optimalStrategy;
      out.executionSteps = report.executionSteps || out.executionSteps;
      out.otherOptions = report.otherOptions || [];
    }
  } catch (e) {
    console.warn('calculateSavings error', e.message);
  }
  emit('calculateSavings', 'done');

  // Step 3: 可替换推荐（按每件商品分别调用）
  emit('recommendReplacements', 'running');
  const replaceableByProduct = [];
  for (let i = 0; i < items.length; i++) {
    const name = items[i];
    try {
      const list = await recommendReplacements.run(name);
      replaceableByProduct.push({ productName: name, items: Array.isArray(list) ? list : [] });
    } catch (e) {
      console.warn('recommendReplacements error', name, e.message);
      replaceableByProduct.push({ productName: name, items: [] });
    }
  }
  out.replaceableByProduct = replaceableByProduct;
  out.replaceableProducts = replaceableByProduct[0]?.items || [];
  emit('recommendReplacements', 'done');

  return out;
}

module.exports = { runAgent };
