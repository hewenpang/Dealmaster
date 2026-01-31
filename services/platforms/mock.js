/**
 * 平台商品/价格/优惠 模拟适配器
 *
 * 重要：市面上没有通用接口可获取各平台实时满减规则，真实、全面、实时需：
 * - 商品与价格：接入 京东联盟 / 淘宝开放平台 / 拼多多联盟 等 API，返回真实 skuId/itemId 后再拼详情页直链
 * - 满减规则：需自行爬取或人工维护规则库，无法通过单一通用 API 获取
 *
 * 当前 mock 仅提供「搜索页」链接，避免假 skuId 导致 404/售罄；真实详情页直链需接入上述联盟 API
 */

function encodeKeyword(keyword) {
  return encodeURIComponent(String(keyword).slice(0, 40) || '日用品');
}

/**
 * 获取目标商品在各平台的信息（mock 仅返回搜索页链接，避免假详情页 404）
 * 真实接入：调用各平台联盟/开放平台 API，用返回的 skuId/itemId 拼出真实详情页 URL
 */
async function getProductInfo(keyword) {
  const q = encodeKeyword(keyword);
  const searchJd = `https://search.jd.com/Search?enc=utf-8&keyword=${q}`;
  const searchTb = `https://s.taobao.com/search?q=${q}`;
  const searchPdd = `https://mobile.yangkeduo.com/search_result.html?search_key=${q}`;
  return {
    target: {
      name: keyword,
      price: '￥98',
      image: `https://via.placeholder.com/200x200?text=${encodeURIComponent(keyword.slice(0, 8))}`,
      detailUrl: searchJd,
    },
    platforms: {
      jd: { label: '京东搜索', url: searchJd, detailUrl: searchJd, price: '￥98' },
      taobao: { label: '淘宝搜索', url: searchTb, detailUrl: searchTb, price: '￥95' },
      pdd: { label: '拼多多搜索', url: searchPdd, detailUrl: searchPdd, price: '￥92' },
    },
  };
}

/**
 * 将平台信息转为报告用的 links 数组（label + url 直链详情页）
 */
function toReportLinks(platforms) {
  if (!platforms) return [];
  return Object.entries(platforms)
    .filter(([, v]) => v && (v.detailUrl || v.url))
    .map(([k, v]) => ({
      label: v.label || k,
      url: v.detailUrl || v.url,
      detailUrl: v.detailUrl || v.url,
    }));
}

module.exports = { getProductInfo, toReportLinks, encodeKeyword };
