/**
 * Skill: 获取目标商品信息（名称、主图、各平台详情页与价格）
 * 调用平台适配层，返回真实或模拟的商品详情链接，供报告「查证」直链商品页
 */
const platforms = require('../services/platforms');

async function run(keyword) {
  const info = await platforms.getProductInfo(keyword);
  const links = platforms.toReportLinks(info.platforms);
  return {
    targetProductInfo: {
      name: info.target.name,
      price: info.target.price,
      image: info.target.image,
      detailUrl: info.target.detailUrl,
    },
    platformLinks: links,
    platformPrices: info.platforms,
  };
}

module.exports = { run };
