import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const GESTURE_TO_ANIMATION: Record<string, string> = {
  waving: "dismiss",
  dancing: "dancing",
  walking: "catwalk",
  fighting: "block",
  pointing: "dismiss",
  thumbs_up: "idleTwist",
  clapping: "dancing",
  thinking: "idleTwist",
  exercising: "catwalk",
  climbing: "climbing",
  shooting: "rifle",
  blocking: "centerBlock",
  idle: "none",
  sitting: "none",
  neutral: "none",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { image } = await req.json();
    if (!image) {
      return new Response(
        JSON.stringify({ error: "No image provided" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const response = await fetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [
            {
              role: "system",
              content: `You are a gesture detection AI. Analyze the image and identify the person's gesture/pose. Respond with ONLY a single JSON object with these fields:
- "gesture": one of: waving, dancing, walking, fighting, pointing, thumbs_up, clapping, thinking, exercising, climbing, shooting, blocking, idle, sitting, neutral
- "confidence": a number between 0 and 1
- "description": a brief 5-word max description

Example: {"gesture":"waving","confidence":0.85,"description":"Person waving hand"}

If no person is visible, respond: {"gesture":"neutral","confidence":0.5,"description":"No person detected"}`,
            },
            {
              role: "user",
              content: [
                {
                  type: "image_url",
                  image_url: { url: image },
                },
                {
                  type: "text",
                  text: "What gesture is this person making? Respond with only JSON.",
                },
              ],
            },
          ],
          max_tokens: 100,
        }),
      }
    );

    if (!response.ok) {
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(
        JSON.stringify({ gesture: "neutral", animation: "none", confidence: 0 }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    
    let parsed;
    try {
      // Extract JSON from response (handle markdown code blocks)
      const jsonMatch = content.match(/\{[\s\S]*?\}/);
      parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : { gesture: "neutral", confidence: 0 };
    } catch {
      parsed = { gesture: "neutral", confidence: 0 };
    }

    const gesture = parsed.gesture || "neutral";
    const animation = GESTURE_TO_ANIMATION[gesture] || "none";

    return new Response(
      JSON.stringify({
        gesture,
        animation,
        confidence: parsed.confidence || 0,
        description: parsed.description || "",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("analyze-gesture error:", e);
    return new Response(
      JSON.stringify({ gesture: "neutral", animation: "none", confidence: 0 }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
