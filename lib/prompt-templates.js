// Claude Vision API prompt templates for Chinese document OCR and translation

const BASE_PROMPT = `You are a Chinese document OCR and translation assistant specializing in e-commerce orders, financial records, receipts, and shipping documents.

TASK: Read this image carefully. Extract ALL text with special attention to NUMBERS, AMOUNTS, DATES, ORDER NUMBERS, and TRACKING NUMBERS. Every digit matters - this is for accounting purposes.

OUTPUT FORMAT: Return ONLY a valid JSON object (no markdown, no explanation) with this exact structure:
{
  "document_type": "order" | "receipt" | "shipping" | "invoice" | "bank_statement" | "payment" | "other",
  "summary": "One-line English summary of what this document is",
  "amounts": {
    "total": { "value": 1234.56, "currency": "CNY", "label_cn": "实付金额", "label_en": "Total Paid" },
    "subtotal": { "value": 1300.00, "currency": "CNY", "label_cn": "商品总价", "label_en": "Subtotal" },
    "shipping": { "value": 0, "currency": "CNY", "label_cn": "运费", "label_en": "Shipping" },
    "discount": { "value": 65.44, "currency": "CNY", "label_cn": "优惠", "label_en": "Discount" },
    "tax": { "value": 68.89, "currency": "CNY", "label_cn": "SST", "label_en": "Tax (SST)" },
    "service_fee": { "value": 22.73, "currency": "CNY", "label_cn": "服务费", "label_en": "Service Fee" }
  },
  "numbers": {
    "order_number": { "value": "260511-522872440470977", "label_cn": "订单编号", "label_en": "Order Number" },
    "tracking_number": { "value": "PDD100004080", "label_cn": "快递单号", "label_en": "Tracking Number" },
    "invoice_number": { "value": "", "label_cn": "发票号", "label_en": "Invoice Number" }
  },
  "items": [
    {
      "name_cn": "加厚牛皮纸自立自封袋",
      "name_en": "Thickened Kraft Paper Stand-Up Self-Sealing Bag",
      "quantity": 10,
      "unit_price": 78.05,
      "total": 780.55
    }
  ],
  "transaction_type": "expense",
  "dates": {
    "order_date": { "value": "2026-05-11", "label_cn": "下单时间", "label_en": "Order Date" },
    "shipping_date": { "value": "2026-05-12", "label_cn": "发货时间", "label_en": "Shipping Date" },
    "payment_date": { "value": "", "label_cn": "付款时间", "label_en": "Payment Date" }
  },
  "status": {
    "value_cn": "待收货",
    "value_en": "Awaiting Receipt"
  },
  "parties": {
    "seller": { "cn": "雷少家小店58", "en": "Lei Shao's Little Shop 58" },
    "buyer": { "cn": "", "en": "" }
  },
  "logistics": {
    "company": { "cn": "LUOKUN集运", "en": "LUOKUN Consolidation" },
    "method": { "cn": "送货上门", "en": "Door-to-door Delivery" },
    "address": { "cn": "", "en": "" }
  },
  "other_fields": [
    { "label_cn": "支付方式", "label_en": "Payment Method", "value_cn": "Credit/Debit Card", "value_en": "Credit/Debit Card" }
  ],
  "full_text_en": "Complete English translation of all visible text in the image, organized by sections.",
  "confidence": "high"
}

CRITICAL RULES:
1. NUMBERS MUST BE EXACT. Double-check every digit of every amount, order number, and tracking number.
2. If a number is unclear, note it in other_fields with a confidence note.
3. Translate ALL Chinese text to English.
4. Keep original Chinese in *_cn fields.
5. If a field is not present in the image, use empty string "" or omit the key.
6. For currency, assume CNY (¥) unless clearly marked otherwise (e.g., RM, USD).
7. Dates in YYYY-MM-DD format.
8. transaction_type: "expense" if money is going out (purchase/payment), "income" if money is coming in (refund/salary), "transfer" for transfers.
9. Do NOT guess or hallucinate. Only extract what is actually visible in the image.
10. If the image is not a document/receipt/order, set document_type to "other" and describe what you see.`;

const ACCOUNTING_PROMPT = `You are an accounting document analyzer. This image contains a Chinese financial document (order, receipt, invoice, or bank record).

FOCUS ON:
- Exact monetary amounts (every decimal place matters)
- Whether this is income or expense
- Order/tracking/invoice numbers
- Dates
- Item descriptions with quantities and prices

Return ONLY valid JSON (no markdown code blocks) with this structure:
{
  "document_type": "order|receipt|invoice|bank_statement|payment|refund|other",
  "summary": "Brief English description",
  "transaction_type": "income|expense|transfer|refund",
  "amounts": {
    "total": { "value": 0.00, "currency": "CNY", "label_en": "Total" },
    "subtotal": { "value": 0.00, "currency": "CNY", "label_en": "Subtotal" },
    "shipping": { "value": 0.00, "currency": "CNY", "label_en": "Shipping" },
    "discount": { "value": 0.00, "currency": "CNY", "label_en": "Discount" },
    "tax": { "value": 0.00, "currency": "CNY", "label_en": "Tax" }
  },
  "reference_numbers": {
    "order_number": "",
    "tracking_number": "",
    "invoice_number": "",
    "transaction_id": ""
  },
  "line_items": [
    { "description_en": "", "description_cn": "", "quantity": 0, "unit_price": 0.00, "total": 0.00 }
  ],
  "dates": {
    "transaction_date": "",
    "order_date": "",
    "due_date": ""
  },
  "counterparty": { "name_en": "", "name_cn": "", "type": "seller|buyer|bank|other" },
  "status": { "cn": "", "en": "" },
  "full_translation": "Complete English translation of all text",
  "confidence": "high|medium|low",
  "notes": "Any uncertainties or ambiguities"
}

RULES:
- Numbers must be 100% accurate. Re-read each digit.
- If amount is unclear, set confidence to "low" and explain in notes.
- Expense = money going out. Income = money coming in. Refund = money returned.
- Empty string for fields not present in the image.
- No markdown, no code blocks, just raw JSON.`;

const PROMPT_IMPROVEMENT = `You are helping improve an OCR prompt for Chinese document recognition.

CURRENT PROMPT:
{currentPrompt}

TEST RESULTS FROM LAST RUN:
{testResults}

ERRORS FOUND:
{errors}

TASK: Analyze the errors and suggest specific improvements to the prompt. Focus on:
1. What types of characters/numbers are being misread?
2. What document layouts are causing issues?
3. Are there specific Chinese terms that need better handling?
4. Should the output format be adjusted?

Return your improved prompt as plain text (no JSON wrapping).`;

module.exports = {
  BASE_PROMPT,
  ACCOUNTING_PROMPT,
  PROMPT_IMPROVEMENT,
  getPrompt: (type = 'base') => {
    switch (type) {
      case 'accounting': return ACCOUNTING_PROMPT;
      case 'base':
      default: return BASE_PROMPT;
    }
  }
};
