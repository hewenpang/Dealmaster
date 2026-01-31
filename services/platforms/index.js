/**
 * 平台适配层入口
 * 当前使用 mock；接入真实 API 时在此切换或按环境变量选择实现
 * 真实接口需申请：京东联盟、淘宝开放平台、拼多多联盟 等，获取 app_key/app_secret 后实现 jd.js / taobao.js / pdd.js
 */
const mock = require('./mock');

async function getProductInfo(keyword) {
  return mock.getProductInfo(keyword);
}

function toReportLinks(platforms) {
  return mock.toReportLinks(platforms);
}

module.exports = { getProductInfo, toReportLinks };
