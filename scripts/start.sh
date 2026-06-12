#!/bin/bash
# Chinese Image Translator - Quick Start (Mac/Linux)

set -e

echo ""
echo "╔═══════════════════════════════════════════════════╗"
echo "║     Chinese Image Translator v2.0                 ║"
echo "║     Setup & Start                                 ║"
echo "╚═══════════════════════════════════════════════════╝"
echo ""

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed!"
    echo ""
    echo "Please install Node.js first:"
    echo "  1. Go to https://nodejs.org"
    echo "  2. Download the LTS version"
    echo "  3. Install and restart your terminal"
    echo ""
    exit 1
fi

NODE_VERSION=$(node -v)
echo "✅ Node.js $NODE_VERSION found"

# Check .env file
SCRIPT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$SCRIPT_DIR"

if [ ! -f .env ]; then
    echo ""
    echo "⚠️  .env file not found. Creating from template..."
    cp .env.example .env
    echo ""
    echo "📝 Please edit .env and add your API key:"
    echo "   - GEMINI_API_KEY (FREE!)"
    echo "   - Get yours at: https://aistudio.google.com/apikey"
    echo ""
    echo "   Then run this script again."
    echo ""
    exit 1
fi

echo "✅ .env file found"

# Install dependencies
if [ ! -d node_modules ]; then
    echo ""
    echo "📦 Installing dependencies..."
    npm install --production
    echo "✅ Dependencies installed"
fi

# Start server
echo ""
echo "🚀 Starting server..."
echo ""
node server.js
