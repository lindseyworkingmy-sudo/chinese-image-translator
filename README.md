# Chinese Image Translator v2.0

High-accuracy Chinese document OCR and translation tool powered by **Groq Vision API (FREE, no credit card required)**.

Designed for accounting use cases — accurately reads order screenshots, receipts, invoices, and bank records with special focus on **numbers, amounts, and transaction types**.

## Features

- 🎯 **High Accuracy** — Google Gemini Vision reads every Chinese character precisely
- 💰 **Accounting Focus** — Highlights amounts, income vs expense, order numbers
- 🌐 **Full English UI** — Large fonts, high contrast, easy to use
- 📦 **Batch Mode** — Process multiple images at once
- 📥 **Export** — Download results as CSV
- 🆓 **100% Free** — Groq API free tier: 6000 requests/day, no credit card needed
- 🧪 **Test Plugin** — Batch test accuracy with self-improvement loop

## Quick Start

### 1. Get a FREE Groq API Key

Go to [console.groq.com/keys](https://console.groq.com/keys) and create a free API key (no credit card required).

### 2. Configure

```bash
# Copy the template
cp .env.example .env

# Edit .env and add your API key
# GROQ_API_KEY=gsk_...
```

### 3. Install & Run

**Mac/Linux:**
```bash
chmod +x scripts/start.sh
./scripts/start.sh
```

**Windows:**
```
scripts\start.bat
```

**Manual:**
```bash
npm install
npm start
```

### 4. Open in Browser

Go to **http://localhost:3000**

Upload a Chinese order screenshot, receipt, or any document. Get instant English translation with structured data.

## Testing

Place test images in `test-plugin/test-images/` folder, then run:

```bash
npm test
```

With options:
```bash
# Run 5 iterations with auto-improvement
node test-plugin/test-runner.js -n 5 --auto-improve

# Download from Google Drive first
node test-plugin/test-runner.js -d YOUR_FOLDER_ID
```

## Project Structure

```
chinese-image-translator/
├── server.js                 # Express backend
├── lib/
│   ├── groq-vision.js        # Groq Vision API wrapper (Llama 3.2 90B)
│   ├── prompt-templates.js   # OCR prompt engineering
│   └── google-drive.js       # Google Drive integration
├── public/
│   ├── index.html            # Main UI
│   ├── style.css             # Large-font accessible styles
│   └── app.js                # Frontend logic
├── test-plugin/
│   ├── test-runner.js        # Batch test orchestrator
│   ├── accuracy-metrics.js   # Accuracy computation
│   └── test-images/          # Test images go here
└── scripts/
    ├── start.sh              # Mac/Linux launcher
    └── start.bat             # Windows launcher
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Check server and API status |
| POST | `/api/translate-image` | Upload single image (form-data) |
| POST | `/api/translate-batch` | Upload multiple images |
| POST | `/api/translate-base64` | Send base64 image (JSON) |

## Requirements

- Node.js 18+
- Groq API key (FREE — [get yours here](https://console.groq.com/keys))
- Google Drive API key (optional, for test downloads)

## Groq API Free Tier Limits

- 6,000 requests per day
- 30 requests per minute (vision models)
- No credit card required
- More than enough for daily accounting work

## License

Private — for internal use only.
