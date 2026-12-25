# How to Get a Valid Google Gemini API Key

## Current Issue
Your API key format appears incorrect. Google Gemini API keys should:
- Start with `AIza`
- Be approximately 39 characters long
- Look like: `AIzaSyD1234567890abcdefghijklmnopqrstuv`

Your current key: `AQ.Ab8RN6L8Zg0v1BTQiCqn_9tEKWKZ2qzj8j5NpLn33BEiO3ulxQ`
This format is NOT a valid Google AI Studio API key.

## Steps to Get a Valid API Key

### Option 1: Google AI Studio (Recommended - FREE)
1. Go to: https://aistudio.google.com/app/apikey
2. Sign in with your Google account
3. Click "Create API Key" button
4. Select "Create API key in new project" (or choose an existing project)
5. Copy the API key (it will start with `AIza`)
6. Paste it into your `.env.development` file

### Option 2: Google Cloud Console
1. Go to: https://console.cloud.google.com/
2. Create a new project or select an existing one
3. Enable the "Generative Language API"
4. Go to "APIs & Services" > "Credentials"
5. Click "Create Credentials" > "API Key"
6. Copy the generated key
7. Paste it into your `.env.development` file

## Update Your .env File

Replace this line in `.env.development`:
```
GEMINI_API_KEY=AQ.Ab8RN6L8Zg0v1BTQiCqn_9tEKWKZ2qzj8j5NpLn33BEiO3ulxQ
```

With (use your actual key):
```
GEMINI_API_KEY=AIzaSyD1234567890abcdefghijklmnopqrstuv
```

## Restart Backend
After updating the API key, restart your backend server:
```bash
npm start
```

## Free Tier Limits
- **1,500 requests per day** (FREE)
- No credit card required
- Perfect for your use case

## Testing
Once you have a valid API key:
1. Update `.env.development` with the new key
2. Restart backend
3. Click "Make it professional" button in your CRM
4. Should work immediately!
