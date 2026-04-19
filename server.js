require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ── Keyword-based stress detection ──────────────────────────────
function detectStressType(text) {
  const t = text.toLowerCase();
  if (/exam|assignment|grade|study|homework|lecture|project|deadline|marks|semester/.test(t)) return "Academic";
  if (/sad|anxious|lonely|depress|cry|hopeless|worthless|overwhelm|panic/.test(t)) return "Emotional";
  if (/job|career|interview|placement|future|salary|internship|resume/.test(t)) return "Career";
  if (/money|fee|loan|debt|afford|financial|expense|rent|scholarship/.test(t)) return "Financial";
  if (/sleep|headache|tired|sick|pain|health|eat|fatigue|energy|ill/.test(t)) return "Health";
  if (/friend|family|relationship|breakup|fight|social|isolat|bully/.test(t)) return "Social";
  return "General";
}

function detectStressLevel(text) {
  const t = text.toLowerCase();
  if (/extremely|unbearable|cannot cope|breaking down|crisis|suicid|give up|no hope/.test(t)) return "High";
  if (/very stressed|really struggling|overwhelmed|a lot|too much|can't handle/.test(t)) return "Medium";
  return "Low";
}

// ── Prompt builders ──────────────────────────────────────────────
function buildChatPrompt(problem, stressType, stressLevel, extra = "") {
  return `You are a compassionate student wellness coach. A student needs help.

User Problem: ${problem}
Stress Type: ${stressType}
Stress Level: ${stressLevel}
Extra Info: ${extra || "None"}

Respond in this EXACT structured format:

**Understanding Your Situation:**
[1-2 sentences showing you understand their specific situation]

**Immediate Actions (Do This Now):**
1. [Specific action]
2. [Specific action]
3. [Specific action]

**Short-Term Strategy (This Week):**
[2-3 practical steps tailored to their stress type]

**Mindset Shift:**
[One powerful reframe specific to their situation - no generic motivation]

**When to Seek Help:**
[Specific condition when they should talk to a counselor or call a helpline]

Keep the total response under 250 words. Be direct, warm, and practical. No fluff.`;
}

function buildAssessmentPrompt(score, answers) {
  const level = score <= 15 ? "Low" : score <= 30 ? "Medium" : "High";
  return `A student completed a stress assessment. Score: ${score}/50. Stress Level: ${level}.

Their answers: ${JSON.stringify(answers)}

Give a brief, warm 3-paragraph response:
1. What this score means for them specifically
2. Top 3 practical recommendations for their stress level
3. One encouraging closing thought

Under 150 words. No bullet points, just paragraphs.`;
}

// ── Main chat route ──────────────────────────────────────────────
app.post("/api/chat", async (req, res) => {
  const { problem, message, extra, mode } = req.body;

  const inputText = problem || message || "";
  if (!inputText.trim()) {
    return res.status(400).json({ error: "Please provide some input." });
  }

  const stressType = detectStressType(inputText);
  const stressLevel = detectStressLevel(inputText);

  let prompt;
  if (mode === "assessment") {
    prompt = buildAssessmentPrompt(req.body.score, req.body.answers);
  } else {
    prompt = buildChatPrompt(inputText, stressType, stressLevel, extra);
  }

  try {
    const apiRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://stressfree-ai.onrender.com",
        "X-Title": "StressFree AI"
      },
      body: JSON.stringify({
        model: "meta-llama/llama-3-8b-instruct",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 600,
        temperature: 0.7
      })
    });

    if (!apiRes.ok) {
      const err = await apiRes.json().catch(() => ({}));
      return res.status(502).json({ error: err?.error?.message || "AI service error." });
    }

    const data = await apiRes.json();
    let reply = data?.choices?.[0]?.message?.content || "";
    reply = reply.replace(/\*\*/g, "");        // remove bold markdown
    reply = reply.replace(/\n{2,}/g, "\n");   // remove extra blank lines

    return res.json({ success: true, response: reply, stressType, stressLevel });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Server error. Please try again." });
  }
});

// ── Health check ─────────────────────────────────────────────────
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// ── Serve frontend ───────────────────────────────────────────────
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => console.log(`✅ StressFree AI running on http://localhost:${PORT}`));