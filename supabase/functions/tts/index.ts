/**
 * tts/index.ts — Edge TTS proxy
 *
 * Proxies Microsoft Edge TTS WebSocket server-side (no Origin restrictions on Deno).
 * Returns raw MP3 bytes so the browser just plays an <audio> blob.
 *
 * POST  { text, voice, rate, pitch, lang }
 * Response: audio/mpeg binary
 */

// @ts-ignore Deno global
const serve = (await import("https://deno.land/std@0.168.0/http/server.ts")).serve;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const EDGE_TTS_WS =
  "wss://speech.platform.bing.com/consumer/speech/synthesize/readeraloud/edge/v1" +
  "?TrustedClientToken=6A5AA1D4EAFF4E9FB37E23D68491D6F4";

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
  return (
    `X-RequestId:${reqId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${ts}\r\nPath:ssml\r\n\r\n${ssml}`
  );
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
    // @ts-ignore Deno WebSocket
    const ws = new WebSocket(url, []);

    const chunks: Uint8Array[] = [];
    let resolved = false;

    const finish = () => {
      if (resolved) return;
      resolved = true;
      if (chunks.length === 0) { reject(new Error("No audio data received")); return; }
      const total = chunks.reduce((n, c) => n + c.byteLength, 0);
      const out = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) { out.set(c, off); off += c.byteLength; }
      resolve(out);
    };

    ws.onopen = () => {
      ws.send(buildConfig());
      ws.send(buildSSML(text, voice, lang, rate, pitch));
    };

    ws.onmessage = (ev: MessageEvent) => {
      if (typeof ev.data === "string") {
        if (ev.data.includes("Path:turn.end")) {
          ws.close();
          finish();
        }
      } else {
        // Binary frame: 2-byte header length + header + audio payload
        const buf: ArrayBuffer =
          ev.data instanceof ArrayBuffer
            ? ev.data
            : (ev.data as Blob).arrayBuffer
              ? null! // handled below
              : ev.data;

        if (buf) {
          const view = new DataView(buf);
          const hLen = view.getUint16(0);
          const hdr = new TextDecoder().decode(new Uint8Array(buf, 2, hLen));
          if (hdr.includes("Path:audio")) {
            chunks.push(new Uint8Array(buf, 2 + hLen));
          }
        } else {
          // Blob (older Deno versions)
          (ev.data as Blob).arrayBuffer().then((ab: ArrayBuffer) => {
            const view = new DataView(ab);
            const hLen = view.getUint16(0);
            const hdr = new TextDecoder().decode(new Uint8Array(ab, 2, hLen));
            if (hdr.includes("Path:audio")) {
              chunks.push(new Uint8Array(ab, 2 + hLen));
            }
          });
        }
      }
    };

    ws.onerror = (_e: Event) => {
      if (!resolved) reject(new Error("Edge TTS WebSocket error"));
    };

    ws.onclose = (_e: CloseEvent) => {
      finish();
    };
  });
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

  try {
    const { text, voice, lang, rate, pitch } = await req.json();

    if (!text || !voice) {
      return new Response(JSON.stringify({ error: "text and voice are required" }), {
        status: 400,
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    }

    const audio = await fetchAudio(
      text,
      voice,
      lang   ?? "en-GB",
      rate   ?? "-5%",
      pitch  ?? "-3%"
    );

    return new Response(audio.buffer as ArrayBuffer, {
      status: 200,
      headers: {
        ...CORS,
        "Content-Type": "audio/mpeg",
        "Content-Length": String(audio.byteLength),
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "TTS failed";
    console.error("TTS error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});
