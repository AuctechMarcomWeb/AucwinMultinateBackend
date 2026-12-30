import { asyncHandler } from "../utils/asyncHandler.js";
import { apiResponse } from "../utils/apiResponse.js";
import config from "../config/index.js";

/**
 * Simple text professionalization without AI (fallback)
 */
function professionalizeLocally(text) {
  let result = text.trim().replace(/\s+/g, " ");

  result = result.charAt(0).toUpperCase() + result.slice(1);
  result = result.replace(
    /([.!?]\s+)([a-z])/g,
    (_, p, l) => p + l.toUpperCase(),
  );

  const replacements = {
    " u ": " you ",
    " ur ": " your ",
    " r ": " are ",
    gonna: "going to",
    wanna: "want to",
    gotta: "have to",
    hlo: "hello",
    tmrw: "tomorrow",
    pls: "please",
    abt: "about",
    govt: "government",
    info: "information",
    asap: "as soon as possible",
    msg: "message",
    "won't": "will not",
    "can't": "cannot",
    "don't": "do not",
    "isn't": "is not",
    "doesn't": "does not",
    "didn't": "did not",
  };

  for (const [casual, formal] of Object.entries(replacements)) {
    result = result.replace(new RegExp(casual, "gi"), formal);
  }

  if (!result.match(/[.!?]$/)) result += ".";
  return result;
}

/**
 * Call Groq API using plain fetch — no npm package needed
 */
async function callGroq(prompt) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.groqApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.aiModel || "llama3-70b-8192",
      messages: [
        {
          role: "system",
          content:
            "You are a professional immigration consulting note writer. You rewrite rough notes into polished, formal business text. Return only the rewritten text.",
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.5,
      max_tokens: 1024,
    }),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`Groq API error ${res.status}: ${err}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim();
}

/**
 * Call Gemini API using plain fetch — no npm package needed
 */
async function callGemini(prompt) {
  const model = config.aiModel || "gemini-2.0-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${config.geminiApiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: {
        parts: [
          {
            text: "You are a professional immigration consulting note writer. You rewrite rough notes into polished, formal business text. Return only the rewritten text.",
          },
        ],
      },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.5, maxOutputTokens: 1024 },
    }),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`Gemini API error ${res.status}: ${err}`);
  }

  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
}

/**
 * Professionalize text using AI
 * POST /api/ai/professionalize
 */
export const professionalizeText = asyncHandler(async (req, res) => {
  const { text } = req.body;

  if (!text || typeof text !== "string") {
    return res.status(400).json(new apiResponse(400, null, "Text is required"));
  }

  const trimmedText = text.trim();
  if (trimmedText.length < 3) {
    return res
      .status(400)
      .json(
        new apiResponse(400, null, "Text is too short (minimum 3 characters)"),
      );
  }
  if (trimmedText.length > 2000) {
    return res
      .status(400)
      .json(
        new apiResponse(
          400,
          null,
          "Text is too long (maximum 2000 characters)",
        ),
      );
  }

  const prompt = `You are an expert immigration consulting professional writing internal CRM notes. Transform the following rough note into polished, professional text.

Rules:
- Fix all grammar, spelling, and punctuation errors
- Use formal business English with clear, concise sentences
- Expand abbreviations and shorthand into proper words
- Keep the original meaning and all key details intact
- Structure longer notes with proper paragraphs
- Use immigration/legal terminology where appropriate (e.g., "applicant", "case", "petition", "filing", "counsel")
- Make it sound like a senior immigration consultant wrote it
- Do NOT add any extra information that wasn't in the original
- Do NOT add greetings, sign-offs, or commentary
- Return ONLY the rewritten text, nothing else

Original note:
${trimmedText}`;

  try {
    let professionalText = "";

    const provider = config.aiProvider || "groq";
    console.log(
      `AI Provider: ${provider}, Groq Key exists: ${!!config.groqApiKey}, Gemini Key exists: ${!!config.geminiApiKey}`,
    );

    // Use configured provider, fallback chain: groq → gemini → local
    if ((provider === "groq" || !provider) && config.groqApiKey) {
      console.log("Using Groq AI...");
      professionalText = await callGroq(prompt);
    } else if (
      (provider === "gemini" || provider === "google") &&
      config.geminiApiKey
    ) {
      console.log("Using Gemini AI...");
      professionalText = await callGemini(prompt);
    } else if (config.groqApiKey) {
      console.log("Provider not matched, trying Groq as fallback...");
      professionalText = await callGroq(prompt);
    } else if (config.geminiApiKey) {
      console.log("Provider not matched, trying Gemini as fallback...");
      professionalText = await callGemini(prompt);
    } else {
      console.log("No AI keys found, using local fallback...");
      professionalText = professionalizeLocally(trimmedText);
    }

    if (!professionalText) {
      throw new Error("Empty response from AI");
    }

    return res.json(
      new apiResponse(200, {
        professional_text: professionalText,
        original_text: trimmedText,
      }),
    );
  } catch (error) {
    console.error("AI professionalize error:", error.message);

    // Fallback to local if AI fails
    const fallbackText = professionalizeLocally(trimmedText);
    return res.json(
      new apiResponse(200, {
        professional_text: fallbackText,
        original_text: trimmedText,
        fallback: true,
      }),
    );
  }
});
