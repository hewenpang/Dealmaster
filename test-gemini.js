/**
 * 简单测试脚本：用 .env 中的 GEMINI_API_KEY 请求 Gemini API，查看是否可达
 * 运行：node test-gemini.js
 */
require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('未找到 GEMINI_API_KEY，请在 .env 中配置。');
  process.exit(1);
}

async function test() {
  console.log('使用 API Key 前几位:', apiKey.slice(0, 10) + '...');
  console.log('正在请求 Gemini API...\n');

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-3-pro-preview' });
    const result = await model.generateContent('用一句话用中文回复：你好，请说“连接成功”。');
    const text = result.response?.text?.() ?? '(无文本)';
    console.log('--- 请求成功 ---');
    console.log('返回内容:', text);
    console.log('\n说明：Gemini 已能正常访问，若网页里仍失败，请检查浏览器是否和本机共用同一网络/VPN。');
  } catch (err) {
    console.error('--- 请求失败 ---');
    console.error('错误信息:', err.message);
    if (err.message && err.message.includes('fetch failed')) {
      console.error('\n可能原因：本机无法访问 Google（VPN 未生效、代理未设置等）。请确认 VPN 已开启并允许终端/Node 走代理。');
    }
    process.exit(1);
  }
}

test();
