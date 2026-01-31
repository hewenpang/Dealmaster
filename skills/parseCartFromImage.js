/**
 * Skill: 从购物车截图 OCR 解析出商品列表
 * 流程：截图 -> 百度版式解析 API（layout-parsing）-> LLM 解析为结构化商品列表
 * 未配置百度 API 时使用模拟结果
 */
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || '';
const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';
const BAIDU_LAYOUT_API_URL = process.env.BAIDU_LAYOUT_API_URL || '';
const BAIDU_LAYOUT_TOKEN = process.env.BAIDU_LAYOUT_TOKEN || '';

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

/**
 * 调用百度版式解析 API（layout-parsing）
 * fileType: 0 PDF, 1 图片
 * 返回 result.layoutParsingResults[].markdown.text 拼接的文本
 */
async function baiduLayoutOcr(imageBuffer) {
  if (!BAIDU_LAYOUT_API_URL || !BAIDU_LAYOUT_TOKEN || !imageBuffer || imageBuffer.length < 50) {
    return null;
  }
  // 确保传给百度 API 的是纯 base64，避免 "the string did not match the expected pattern"
  const fileData = imageBuffer.toString('base64').replace(/\s/g, '');
  const payload = {
    file: fileData,
    fileType: 1,
    useDocOrientationClassify: false,
    useDocUnwarping: false,
    useChartRecognition: false,
  };
  const resp = await fetch(BAIDU_LAYOUT_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `token ${BAIDU_LAYOUT_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const err = await resp.text();
    const lower = (err || '').toLowerCase();
    if (lower.includes('expected pattern') || lower.includes('did not match')) {
      throw new Error('图片格式不符合要求，请使用 JPG 或 PNG 格式截图');
    }
    throw new Error('百度版式解析 API 请求失败: ' + (resp.status + ' ' + err));
  }
  const data = await resp.json();
  const result = data.result;
  if (!result || !result.layoutParsingResults || !result.layoutParsingResults.length) {
    return null;
  }
  const texts = result.layoutParsingResults
    .map((r) => r.markdown && r.markdown.text)
    .filter(Boolean);
  return texts.join('\n\n').trim() || null;
}

/**
 * 模拟 OCR 结果（未配置百度 API 或调用失败时使用）
 */
function mockOcrText() {
  return '海飞丝 洗发水 500ml ￥45.00 x1\n舒洁 抽纸 3层130抽 ￥28.00 x2\n特仑苏 纯牛奶 250ml*12 ￥39.00 x1';
}

/**
 * OCR 主入口：优先百度版式解析，失败或未配置则返回模拟文本
 */
async function ocrImage(imageBuffer) {
  if (BAIDU_LAYOUT_API_URL && BAIDU_LAYOUT_TOKEN && imageBuffer && imageBuffer.length >= 50) {
    try {
      const text = await baiduLayoutOcr(imageBuffer);
      if (text && text.length > 0) return text;
    } catch (e) {
      console.warn('parseCartFromImage: 百度 OCR 失败，使用模拟', e.message);
    }
  }
  return mockOcrText();
}

/**
 * @param {Buffer} imageBuffer - 截图二进制
 * @returns {Promise<{ items: { name: string, price?: string, quantity?: number }[] }>}
 */
async function run(imageBuffer) {
  const ocrText = await ocrImage(imageBuffer);
  const prompt = `你是一个购物车解析助手。根据下面「OCR 识别出的购物车/结算页文字」，提取出商品列表。
只返回一个 JSON 数组，不要 markdown 或其它文字。每项格式：{ "name": "品牌-商品名 规格", "price": "￥XX.XX", "quantity": 1 }
若某行没有价格或数量，可省略 price、quantity；name 必填。

OCR 文字：
${ocrText}`;

  const text = await callModel([{ role: 'user', content: prompt }]);
  if (!text) {
    return {
      items: [
        { name: '海飞丝-洗发水 500ml', price: '￥45.00', quantity: 1 },
        { name: '舒洁-抽纸 3层130抽', price: '￥28.00', quantity: 2 },
      ],
    };
  }
  const jsonStr = text.replace(/```json?\s*/g, '').replace(/```\s*/g, '').trim();
  let items = [];
  try {
    items = JSON.parse(jsonStr);
    if (!Array.isArray(items)) items = [items];
  } catch {
    items = [{ name: ocrText.split('\n')[0] || '未知商品', price: '', quantity: 1 }];
  }
  return { items };
}

module.exports = { run, ocrImage, baiduLayoutOcr };
