// Groq Vision API wrapper for high-accuracy Chinese OCR and translation
// Uses Llama 4 Scout Vision (FREE, no credit card required)
const fs = require('fs');
const path = require('path');

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = 'meta-llama/llama-4-scout-17b-16e-instruct';

function getApiKey() {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || apiKey === 'YOUR_GROQ_API_KEY_HERE') {
    throw new Error('GROQ_API_KEY not configured. Copy .env.example to .env and add your free Groq API key from https://console.groq.com/keys');
  }
  return apiKey;
}

/**
 * Analyze an image using Groq Vision API (Llama 4 Scout)
 * @param {string|Buffer} imageInput - Base64 string, file path, or Buffer
 * @param {string} mediaType - MIME type (e.g., 'image/png', 'image/jpeg')
 * @param {string} promptType - 'base' or 'accounting'
 * @returns {Promise<object>} Parsed JSON result
 */
async function analyzeImage(imageInput, mediaType = 'image/png', promptType = 'base') {
  const apiKey = getApiKey();

  // Load prompt
  const { getPrompt } = require('./prompt-templates');
  const prompt = getPrompt(promptType);

  // Convert input to base64
  let base64Data;
  if (Buffer.isBuffer(imageInput)) {
    base64Data = imageInput.toString('base64');
  } else if (typeof imageInput === 'string' && fs.existsSync(imageInput)) {
    const fileBuffer = fs.readFileSync(imageInput);
    const ext = path.extname(imageInput).toLowerCase();
    if (ext === '.jpg' || ext === '.jpeg') mediaType = 'image/jpeg';
    else if (ext === '.png') mediaType = 'image/png';
    else if (ext === '.webp') mediaType = 'image/webp';
    else if (ext === '.gif') mediaType = 'image/gif';
    base64Data = fileBuffer.toString('base64');
  } else {
    base64Data = imageInput;
  }

  const maxRetries = 3;
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`[Groq Vision] Attempt ${attempt}/${maxRetries}...`);

      const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image_url',
                  image_url: {
                    url: `data:${mediaType};base64,${base64Data}`
                  }
                },
                {
                  type: 'text',
                  text: prompt
                }
              ]
            }
          ],
          temperature: 0.1,
          max_tokens: 8192
        })
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`Groq API error ${response.status}: ${errorBody}`);
      }

      const data = await response.json();
      let resultText = data.choices[0].message.content.trim();

      // Strip markdown code blocks if present
      if (resultText.startsWith('```json')) {
        resultText = resultText.slice(7);
      } else if (resultText.startsWith('```')) {
        resultText = resultText.slice(3);
      }
      if (resultText.endsWith('```')) {
        resultText = resultText.slice(0, -3);
      }
      resultText = resultText.trim();

      const parsed = JSON.parse(resultText);

      // Add metadata
      parsed._meta = {
        model: GROQ_MODEL,
        provider: 'groq',
        attempt,
        promptTokens: data.usage?.prompt_tokens || 0,
        completionTokens: data.usage?.completion_tokens || 0,
        totalTokens: data.usage?.total_tokens || 0
      };

      console.log(`[Groq Vision] Success on attempt ${attempt}. Tokens: ${parsed._meta.promptTokens} in, ${parsed._meta.completionTokens} out`);
      return parsed;

    } catch (error) {
      lastError = error;
      console.error(`[Groq Vision] Attempt ${attempt} failed:`, error.message);

      if (attempt < maxRetries) {
        const delay = attempt * 2000;
        console.log(`[Groq Vision] Retrying in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  throw new Error(`Groq Vision API failed after ${maxRetries} attempts: ${lastError.message}`);
}

/**
 * Analyze multiple images in batch
 */
async function analyzeBatch(images, promptType = 'base', onProgress = null) {
  const results = [];
  const total = images.length;

  for (let i = 0; i < total; i++) {
    const img = images[i];
    try {
      if (onProgress) onProgress({ current: i + 1, total, status: 'processing', file: img.path });

      const result = await analyzeImage(img.path, img.mediaType || 'image/png', promptType);
      result._file = typeof img.path === 'string' ? path.basename(img.path) : `image_${i}`;
      result._success = true;
      results.push(result);

      if (onProgress) onProgress({ current: i + 1, total, status: 'done', file: img.path });

      // Rate limit (Groq free tier: 30 RPM for vision)
      if (i < total - 1) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }

    } catch (error) {
      console.error(`[Batch] Failed on ${img.path}:`, error.message);
      results.push({
        _file: typeof img.path === 'string' ? path.basename(img.path) : `image_${i}`,
        _success: false,
        _error: error.message,
        confidence: 'low',
        summary: `Error: ${error.message}`
      });
      if (onProgress) onProgress({ current: i + 1, total, status: 'error', file: img.path, error: error.message });
    }
  }

  return results;
}

/**
 * Check if the API is configured
 */
async function healthCheck() {
  try {
    getApiKey();
    return { status: 'ok', configured: true, provider: 'groq', model: GROQ_MODEL };
  } catch (error) {
    return { status: 'error', configured: false, message: error.message, provider: 'groq' };
  }
}

module.exports = {
  analyzeImage,
  analyzeBatch,
  healthCheck
};
