export default async (request) => {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  };

  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Use POST for chat requests." }), {
      status: 405, headers
    });
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;
  const model = process.env.CLOUDFLARE_MODEL || "@cf/meta/llama-3.1-8b-instruct";

  if (!accountId || !apiToken) {
    return new Response(JSON.stringify({
      error: "AI is not configured. Check the Cloudflare environment variables in Netlify, then redeploy."
    }), { status: 503, headers });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "The message was not valid JSON." }), {
      status: 400, headers
    });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) {
    return new Response(JSON.stringify({ error: "Please enter a question." }), {
      status: 400, headers
    });
  }
  if (prompt.length > 6000) {
    return new Response(JSON.stringify({ error: "Please keep your message under 6,000 characters." }), {
      status: 413, headers
    });
  }

  try {
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${encodeURIComponent(model)}`;
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: [
          {
            role: "system",
            content: "You are DeepSearch.ai, a helpful, clear, accurate assistant. Answer in a useful and understandable way. If you are unsure, say so."
          },
          { role: "user", content: prompt }
        ],
        max_tokens: 900
      })
    });

    const result = await upstream.json();
    if (!upstream.ok || result.success === false) {
      const detail = result?.errors?.[0]?.message || "The AI provider rejected the request.";
      return new Response(JSON.stringify({ error: detail }), {
        status: 502, headers
      });
    }

    const reply = result?.result?.response;
    if (typeof reply !== "string" || !reply.trim()) {
      return new Response(JSON.stringify({ error: "The AI provider returned an empty response." }), {
        status: 502, headers
      });
    }

    return new Response(JSON.stringify({ reply }), { status: 200, headers });
  } catch {
    return new Response(JSON.stringify({ error: "Could not reach the AI service. Please try again." }), {
      status: 502, headers
    });
  }
};
