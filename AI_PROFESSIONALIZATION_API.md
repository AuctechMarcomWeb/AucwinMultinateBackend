# AI Text Professionalization API

## Overview

This endpoint uses OpenAI's GPT-3.5-turbo to transform casual or unprofessional text into professional business language.

---

## Endpoint

```
POST /api/ai/professionalize
```

**Authentication:** Required (JWT token)

---

## Request

### Headers
```
Content-Type: application/json
Authorization: Bearer <your-jwt-token>
X-Workspace-Id: <workspace-id>
```

### Body
```json
{
  "text": "gonna call client tmrw about the deal"
}
```

### Validation Rules
- `text` is required and must be a string
- Minimum length: 3 characters
- Maximum length: 1000 characters

---

## Response

### Success Response (200)
```json
{
  "status": 200,
  "data": {
    "professional_text": "I will contact the client tomorrow to discuss the business proposal.",
    "original_text": "gonna call client tmrw about the deal"
  },
  "message": null
}
```

### Error Responses

#### 400 - Bad Request (Missing Text)
```json
{
  "status": 400,
  "data": null,
  "message": "Text is required and must be a string"
}
```

#### 400 - Bad Request (Text Too Short)
```json
{
  "status": 400,
  "data": null,
  "message": "Text is too short (minimum 3 characters)"
}
```

#### 400 - Bad Request (Text Too Long)
```json
{
  "status": 400,
  "data": null,
  "message": "Text is too long (maximum 1000 characters)"
}
```

#### 429 - Rate Limit Exceeded
```json
{
  "status": 429,
  "data": null,
  "message": "AI service rate limit exceeded. Please try again in a moment."
}
```

#### 503 - Service Unavailable (Quota Exceeded)
```json
{
  "status": 503,
  "data": null,
  "message": "AI service quota exceeded. Please try again later."
}
```

#### 500 - Internal Server Error
```json
{
  "status": 500,
  "data": null,
  "message": "Failed to professionalize text. Please try again."
}
```

---

## Setup Instructions

### 1. Install Dependencies
```bash
npm install openai
```

### 2. Add OpenAI API Key to .env.development
```env
OPENAI_API_KEY=sk-your-openai-api-key-here
```

**To get an OpenAI API key:**
1. Go to https://platform.openai.com/
2. Sign in or create an account
3. Navigate to API Keys section
4. Create a new secret key
5. Copy and paste it into your `.env.development` file

### 3. Restart the Backend
```bash
npm run dev
```

---

## Testing

### Using cURL
```bash
curl -X POST http://localhost:5000/api/ai/professionalize \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "X-Workspace-Id: YOUR_WORKSPACE_ID" \
  -d '{"text": "gonna call client tmrw about the deal"}'
```

### Using Postman
1. **Method:** POST
2. **URL:** `http://localhost:5000/api/ai/professionalize`
3. **Headers:**
   - `Content-Type: application/json`
   - `Authorization: Bearer YOUR_JWT_TOKEN`
   - `X-Workspace-Id: YOUR_WORKSPACE_ID`
4. **Body (raw JSON):**
```json
{
  "text": "gonna call client tmrw about the deal"
}
```

### Using JavaScript (Frontend)
```javascript
const response = await fetch('/api/ai/professionalize', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
    'X-Workspace-Id': workspaceId
  },
  body: JSON.stringify({
    text: 'gonna call client tmrw about the deal'
  })
});

const data = await response.json();
console.log(data.data.professional_text);
// Output: "I will contact the client tomorrow to discuss the business proposal."
```

---

## Example Transformations

### Example 1: Casual to Professional
**Input:**
```
"gonna call client tmrw about the deal"
```
**Output:**
```
"I will contact the client tomorrow to discuss the business proposal."
```

### Example 2: Poor Grammar
**Input:**
```
"client dont want meeting today he say next week better"
```
**Output:**
```
"The client does not want to meet today. He indicated that next week would be more suitable."
```

### Example 3: Abbreviated Text
**Input:**
```
"sent quote 2 client, waiting 4 response"
```
**Output:**
```
"I have sent the quote to the client and am awaiting their response."
```

### Example 4: Informal Note
**Input:**
```
"talked with john, hes interested but needs more info on pricing"
```
**Output:**
```
"I spoke with John, who expressed interest but requires additional information regarding pricing."
```

---

## AI Model Configuration

### Model: GPT-3.5-turbo
- **Temperature:** 0.7 (balanced between creativity and consistency)
- **Max Tokens:** 300 (sufficient for most business notes)

### System Prompt
```
You are a professional business writing assistant. Rewrite the given text in a professional, clear, and concise manner. Maintain the core meaning but improve grammar, tone, and professionalism. Keep it brief and natural. Only return the rewritten text, nothing else.
```

---

## Cost Estimation

### OpenAI Pricing (as of 2024)
- **GPT-3.5-turbo:** ~$0.002 per 1K tokens
- **Average note:** ~100-200 tokens
- **Cost per request:** ~$0.0002 - $0.0004 (less than a cent)

### Monthly Estimates
- **100 requests/month:** ~$0.02-$0.04
- **1,000 requests/month:** ~$0.20-$0.40
- **10,000 requests/month:** ~$2-$4

**Very affordable for most use cases!**

---

## Security Considerations

1. **API Key Protection:**
   - Never commit `.env` files to git
   - Use `.gitignore` to exclude `.env` files
   - Rotate keys periodically

2. **Rate Limiting:**
   - OpenAI has built-in rate limits
   - Consider adding application-level rate limiting
   - Monitor usage in OpenAI dashboard

3. **Input Validation:**
   - Maximum 1000 characters enforced
   - Type checking on input
   - Sanitization handled by OpenAI API

4. **Error Handling:**
   - Graceful degradation if API is down
   - User-friendly error messages
   - Logging for debugging

---

## Troubleshooting

### Error: "Invalid API Key"
**Solution:** Check that `OPENAI_API_KEY` in `.env.development` is correct and active.

### Error: "Quota Exceeded"
**Solution:** 
1. Check your OpenAI account balance
2. Add payment method if needed
3. Increase quota limits in OpenAI dashboard

### Error: "Rate Limit Exceeded"
**Solution:** Wait a moment and try again. OpenAI rate limits reset quickly.

### Error: "Text is required"
**Solution:** Ensure the request body contains a `text` field with a valid string.

---

## Future Enhancements

### Possible Additions:
1. **Multiple tone options:** Professional, friendly, formal, casual
2. **Language detection:** Auto-detect and preserve original language
3. **Batch processing:** Process multiple texts at once
4. **History/cache:** Store recent transformations to reduce API calls
5. **Custom prompts:** Allow users to customize the AI behavior
6. **Alternative models:** Support for GPT-4, Claude, or Gemini

---

## Files Created/Modified

### New Files:
- `controllers/ai.controller.js` - AI professionalization logic
- `routes/ai.routes.js` - AI route definitions

### Modified Files:
- `config/index.js` - Added `openaiApiKey` config
- `.env.development` - Added `OPENAI_API_KEY` placeholder
- `index.js` - Registered AI routes

---

## Support

For issues or questions:
- Check OpenAI API status: https://status.openai.com/
- Review OpenAI documentation: https://platform.openai.com/docs
- Check application logs for detailed error messages

---

**Last Updated:** December 22, 2026  
**API Version:** 1.0  
**Author:** Kiro AI Assistant
