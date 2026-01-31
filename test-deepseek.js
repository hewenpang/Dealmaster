/**
 * 简单测试脚本：用 .env 中的 DEEPSEEK_API_KEY 请求 DeepSeek API，查看是否可达
 * 运行：node test-deepseek.js
 */
require('dotenv').config();

const apiKey = process.env.DEEPSEEK_API_KEY;
if (!apiKey) {
  console.error('未找到 DEEPSEEK_API_KEY，请在 .env 中配置。');
  process.exit(1);
}

async function test() {
  console.log('使用 API Key 前几位:', apiKey.slice(0, 10) + '...');
  console.log('正在请求 DeepSeek API...\n');

  try {
    const resp = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: '用一句话用中文回复：你好，请说“连接成功”。' }],
        max_tokens: 100,
      }),
    });

    const data = await resp.json();
    if (data.error) {
      console.error('--- 请求失败 ---');
      console.error('错误信息:', data.error.message || JSON.stringify(data.error));
      process.exit(1);
    }

    const text = data.choices?.[0]?.message?.content?.trim() ?? '(无文本)';
    console.log('--- 请求成功 ---');
    console.log('返回内容:', text);
    console.log('\n说明：DeepSeek 已能正常访问，网页里「获取省钱方案」将使用 DeepSeek 生成报告。');
  } catch (err) {
    console.error('--- 请求失败 ---');
    console.error('错误信息:', err.message);
    if (err.message && err.message.includes('fetch failed')) {
      console.error('\n可能原因：本机无法访问 api.deepseek.com（网络或代理问题）。');
    }
    process.exit(1);
  }
}

test();
