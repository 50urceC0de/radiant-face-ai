/**
 * tts/index.ts — Edge TTS proxy (Deno-compatible)
 *
 * Proxies Microsoft Edge TTS via WebSocket.
 * Returns raw MP3 bytes.
 *
 * POST  { text, voice, rate, pitch, lang }
 * Response: audio/mpeg binary
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const TRUSTED_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const EDGE_TTS_WS =
  `wss://speech.platform.bing.com/consumer/speech/synthesize/readeraloud/edge/v1?TrustedClientToken=${TRUSTED_TOKEN}`;

function xmlEscape(t: string): string {
  return t
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildConfig(): string {
  return (
    "Content-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n" +
    JSON.stringify({
      context: {
        synthesis: {
          audio: {
            metadataoptions: {
              sentenceBoundaryEnabled: "false",
              wordBoundaryEnabled: "false",
            },
            outputFormat: "audio-24khz-48kbitrate-mono-mp3",
          },
        },
      },
    })
  );
}

function buildSSML(
  text: string,
  voice: string,
  lang: string,
  rate: string,
  pitch: string
): string {
  const reqId = crypto.randomUUID().replace(/-/g, "");
  const ts = new Date().toISOString();
  const ssml =
    `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${lang}'>` +
    `<voice name='${voice}'>` +
    `<prosody rate='${rate}' pitch='${pitch}'>${xmlEscape(text)}</prosody>` +
    `</voice></speak>`;
  return `X-RequestId:${reqId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${ts}\r\nPath:ssml\r\n\r\n${ssml}`;
}

function fetchAudio(
  text: string,
  voice: string,
  lang: string,
  rate: string,
  pitch: string
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const connId = crypto.randomUUID().replace(/-/g, "");
    const url = `${EDGE_TTS_WS}&ConnectionId=${connId}`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch (err) {
      console.error("WebSocket creation failed:", err);
      reject(new Error("Failed to create WebSocket connection"));
      return;
    }

    const chunks: Uint8Array[] = [];
    let resolved = false;

    // Timeout after 30 seconds
    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        console.error("TTS WebSocket timed out after 30s");
        try { ws.close(); } catch (_) { /* ignore */ }
        reject(new Error("TTS request timed out"));
      }
    }, 30000);

    const finish = () => {
      clearTimeout(timeout);
      if (resolved) return;
      resolved = true;
      if (chunks.length === 0) {
        reject(new Error("No audio data received"));
        return;
      }
      const total = chunks.reduce((n, c) => n + c.byteLength, 0);
      const out = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) {
        out.set(c, off);
        off += c.byteLength;
      }
      resolve(out);
    };

    ws.onopen = () => {
      console.log("TTS WebSocket connected");
      try {
        ws.send(buildConfig());
        ws.send(buildSSML(text, voice, lang, rate, pitch));
      } catch (err) {
        console.error("Failed to send SSML:", err);
        clearTimeout(timeout);
        if (!resolved) {
          resolved = true;
          reject(new Error("Failed to send TTS request"));
        }
      }
    };

    ws.onmessage = async (ev: MessageEvent) => {
      try {
        if (typeof ev.data === "string") {
          if (ev.data.includes("Path:turn.end")) {
            try { ws.close(); } catch (_) { /* ignore */ }
            finish();
          }
        } else {
          // Handle binary data — could be ArrayBuffer or Blob
          let buf: ArrayBuffer;
          if (ev.data instanceof ArrayBuffer) {
            buf = ev.data;
          } else if (ev.data instanceof Blob) {
            buf = await ev.data.arrayBuffer();
          } else if (ev.data instanceof Uint8Array) {
            buf = ev.data.buffer.slice(
              ev.data.byteOffset,
              ev.data.byteOffset + ev.data.byteLength
            );
          } else {
            console.warn("Unknown binary type:", typeof ev.data);
            return;
          }

          if (buf.byteLength < 2) return;

          const view = new DataView(buf);
          const hLen = view.getUint16(0);
          if (2 + hLen > buf.byteLength) return;

          const hdr = new TextDecoder().decode(new Uint8Array(buf, 2, hLen));
          if (hdr.includes("Path:audio")) {
            chunks.push(new Uint8Array(buf, 2 + hLen));
          }
        }
      } catch (err) {
        console.error("Error processing TTS message:", err);
      }
    };

    ws.onerror = (e: Event) => {
      clearTimeout(timeout);
      console.error("TTS WebSocket error event:", e);
      if (!resolved) {
        resolved = true;
        reject(new Error("Edge TTS WebSocket error"));
      }
    };

    ws.onclose = (e: CloseEvent) => {
      console.log("TTS WebSocket closed:", e.code, e.reason);
      clearTimeout(timeout);
      finish();
    };
  });
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { text, voice, lang, rate, pitch } = body;

    if (!text || !voice) {
      return new Response(
        JSON.stringify({ error: "text and voice are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`TTS request: voice=${voice}, lang=${lang || "en-GB"}, text length=${text.length}`);

    const audio = await fetchAudio(
      text,
      voice,
      lang ?? "en-GB",
      rate ?? "-5%",
      pitch ?? "-3%"
    );

    console.log(`TTS success: ${audio.byteLength} bytes`);

    return new Response(audio.buffer as ArrayBuffer, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "audio/mpeg",
        "Content-Length": String(audio.byteLength),
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "TTS failed";
    console.error("TTS error:", msg);
    return new Response(
      JSON.stringify({ error: msg }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
