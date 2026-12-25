# Google Gemini API Setup Guide (FREE!)

## ✅ Why Gemini?

- 🆓 **Completely FREE** - 1,500 requests per day
- 💳 **No credit card required**
- 🚀 **High quality** - Similar to GPT-3.5
- ⚡ **Fast** - Quick response times
- 🔒 **Reliable** - From Google

---

## 📝 Step-by-Step Setup

### Step 1: Get Your Free API Key

1. **Go to Google AI Studio:**
   👉 https://makersuite.google.com/app/apikey

2. **Sign in with your Google account**
   - Use any Google/Gmail account
   - No payment info needed

3. **Click "Create API Key"**
   - Choose "Create API key in new project" (recommended)
   - Or select an existing Google Cloud project

4. **Copy the API key**
   - It will look like: `AIzaSyD...` (39 characters)
   - Keep it safe and don't share it publicly

---

### Step 2: Add API Key to Your Backend

1. **Open your `.env.development` file**

2. **Find this line:**
   ```env
   GEMINI_API_KEY=
   ```

3. **Paste your API key:**
   ```env
   GEMINI_API_KEY=AIzaSyD-your-actual-key-here
   ```

4. **Save the file**

---

### Step 3: Restart Your Backend

```bash
npm run dev
```

That's it! 🎉

---

## 🧪 Test It

### Option 1: Using cURL
```bash
curl -X POST http://localhost:5000/api/ai/professionalize \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "X-Workspace-Id: YOUR_WORKSPACE_ID" \
  -d '{"text": "gonna call client tmrw about the deal"}'
```

### Option 2: Using Your Frontend
1. Open your CRM
2. Go to Notes or any text field
3. Type some casual text: "gonna call client tmrw"
4. Click "Make it professional" ✨
5. Watch the magic happen!

---

## 📊 Free Tier Limits

| Feature | Free Tier |
|---------|-----------|
| **Requests per day** | 1,500 |
| **Requests per minute** | 60 |
| **Cost** | $0 (FREE!) |
| **Credit card required** | ❌ No |
| **Quality** | Excellent |

**1,500 requests/day** is more than enough for most businesses!

**Example usage:**
- 50 users × 30 requests/day each = still within limit!

---

## 🔐 Security Best Practices

### ✅ DO:
- Keep your API key in `.env` file
- Add `.env` to `.gitignore`
- Use environment variables only
- Rotate keys periodically

### ❌ DON'T:
- Commit API keys to git
- Share keys publicly
- Hardcode keys in source code
- Use the same key for multiple projects

---

## 🆚 Gemini vs OpenAI

| Feature | Gemini (Free) | OpenAI (Paid) |
|---------|---------------|---------------|
| **Cost** | FREE | ~$0.002/1K tokens |
| **Daily limit** | 1,500 requests | Depends on plan |
| **Credit card** | Not required | Required |
| **Quality** | Excellent | Excellent |
| **Speed** | Fast | Fast |
| **Our choice** | ✅ Gemini | ❌ Too expensive |

---

## 🔧 Troubleshooting

### Error: "API key not valid"

**Solution:**
1. Check that you copied the entire key (39 characters)
2. Make sure there are no spaces before/after the key
3. Regenerate a new key from Google AI Studio

---

### Error: "Quota exceeded"

**Solution:**
1. Wait 24 hours (quota resets daily)
2. Consider creating multiple API keys for different projects
3. Implement caching to reduce API calls

**Current usage:** Check at https://makersuite.google.com/app/apikey

---

### Error: "Failed to professionalize text"

**Possible causes:**
1. API key not set in `.env.development`
2. Backend not restarted after adding key
3. Network/firewall blocking Google API
4. Rate limit exceeded (60 requests/minute)

**Solution:**
1. Verify `GEMINI_API_KEY` is set correctly
2. Restart backend: `npm run dev`
3. Check server logs for detailed error
4. Wait 1 minute if rate limited

---

## 📈 Monitoring Usage

### Check Your Usage:
1. Go to: https://makersuite.google.com/app/apikey
2. Click on your API key
3. View usage statistics

### Track in Your App:
- Each successful request = 1 API call
- Monitor your logs: `console.log('AI request count:', count)`
- Consider adding a counter in your database

---

## 🚀 API Response Examples

### Input:
```
"gonna call client tmrw about the deal"
```

### Gemini Output:
```
"I will contact the client tomorrow to discuss the business proposal."
```

### Input:
```
"client dont want meeting today he say next week better"
```

### Gemini Output:
```
"The client does not wish to meet today and has indicated that next week would be more suitable."
```

### Input:
```
"sent quote 2 client, waiting 4 response"
```

### Gemini Output:
```
"I have sent the quote to the client and am awaiting their response."
```

---

## 🎯 Best Practices

### 1. **Cache Common Results**
```javascript
// Before calling Gemini, check cache
const cached = cache.get(text);
if (cached) return cached;

// Call Gemini only if not cached
const result = await gemini.generate(text);
cache.set(text, result);
```

### 2. **Add Rate Limiting**
```javascript
// Limit to 50 requests per user per day
if (userRequestCount > 50) {
  return error('Daily limit reached');
}
```

### 3. **Batch Similar Requests**
- Process multiple texts in one request when possible
- Reduces API call count

### 4. **Provide Fallback**
```javascript
try {
  return await gemini.professionalize(text);
} catch (error) {
  // Fallback: return original text with warning
  return text + ' (AI unavailable)';
}
```

---

## 🆘 Support

### Official Documentation:
- https://ai.google.dev/docs

### Get Help:
- Google AI Studio: https://makersuite.google.com/
- API Issues: https://github.com/google/generative-ai-js/issues
- Stack Overflow: Tag `google-gemini`

### Our Implementation:
- File: `controllers/ai.controller.js`
- Route: `POST /api/ai/professionalize`
- Config: `config/index.js` → `geminiApiKey`

---

## 📋 Summary Checklist

- [ ] Go to https://makersuite.google.com/app/apikey
- [ ] Create a free API key
- [ ] Copy the key (starts with `AIzaSy`)
- [ ] Open `.env.development`
- [ ] Paste key into `GEMINI_API_KEY=`
- [ ] Save the file
- [ ] Restart backend: `npm run dev`
- [ ] Test with cURL or frontend
- [ ] ✅ Enjoy free AI text professionalization!

---

## 🎉 You're All Set!

Your backend now uses **Google Gemini** for text professionalization:
- ✅ **FREE** - 1,500 requests per day
- ✅ **No credit card** required
- ✅ **High quality** results
- ✅ **Fast** response times

**Ready to use!** Just add your API key and restart the server! 🚀

---

**Last Updated:** December 22, 2026  
**Version:** 1.0  
**AI Provider:** Google Gemini (gemini-pro model)
