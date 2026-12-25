# Setup FREE AI for Text Professionalization

## ⚡ Quick Setup (2 Minutes)

Your "Make it Professional" button needs a valid AI API key to work.

### Option 1: Groq (Recommended - Fastest Setup)

1. **Go to**: https://console.groq.com/keys
2. **Sign up** with Google/GitHub (or email)
   - ✅ No credit card required
   - ✅ Completely free
   - ✅ Instant access
3. **Click** "Create API Key"
4. **Copy** the key (looks like `gsk_abcd1234...`)
5. **Paste** into `.env.development`:
   ```
   GROQ_API_KEY=gsk_your_actual_key_here
   ```
6. **Restart** backend server
7. **Test** - Click "Make it professional" button

**Groq Features:**
- 🚀 Very fast responses (< 1 second)
- 💯 100% free
- 🎯 High quality (Llama 3.3 70B model)
- 📊 14,400 requests/day free tier

---

### Option 2: Google Gemini (Alternative)

1. **Go to**: https://aistudio.google.com/app/apikey
2. **Sign in** with Google account
3. **Click** "Create API Key"
4. **Copy** the key (looks like `AIzaSyD1234...`)
5. **Update** `.env.development`:
   ```
   AI_PROVIDER=gemini
   AI_MODEL=gemini-1.5-flash
   GEMINI_API_KEY=AIzaSy_your_actual_key_here
   ```
6. **Restart** backend server
7. **Test** the button

**Gemini Features:**
- ✅ Free tier: 1,500 requests/day
- 🎯 High quality responses
- 📝 Good for professional writing

---

## After Getting Your API Key

1. **Open** `.env.development`
2. **Replace** `YOUR_GROQ_API_KEY_HERE` with your actual key
3. **Restart** your backend:
   ```bash
   # Stop current backend (Ctrl+C)
   # Then start again:
   npm start
   ```
4. **Test** in your CRM:
   - Open any lead
   - Type some text in a note
   - Click "Make it professional" ✍️
   - Should work instantly!

---

## Troubleshooting

**"Invalid API Key" error?**
- Make sure you copied the full key
- Key should start with `gsk_` (Groq) or `AIza` (Gemini)
- No extra spaces before/after the key
- Restart backend after changing `.env`

**Still not working?**
- Check backend console for error messages
- Verify `.env.development` has the correct key
- Try the alternative provider (switch between Groq/Gemini)

---

## Current Configuration

Your backend is set to use:
- **Provider**: Groq (can switch to Gemini)
- **Model**: llama-3.3-70b-versatile
- **Endpoint**: `/api/ai/professionalize`

Both providers are FREE and work great! Choose whichever is easier for you to sign up for.
