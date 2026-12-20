import { ImageMagick, initializeImageMagick, MagickFormat } from "npm:@imagemagick/magick-wasm@0.0.47";
import { createClient } from "npm:@supabase/supabase-js@2.89.0";

// Supabase Edge Runtime resolves the npm package JS bundle but does not
// include the package's standalone WASM asset in its filesystem. Fetch the
// pinned WASM artifact directly from jsDelivr instead.
const wasmResponse = await fetch(
  "https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.47/dist/magick.wasm",
);
if (!wasmResponse.ok) {
  throw new Error(`Could not load ImageMagick WASM (${wasmResponse.status}).`);
}
const wasmBytes = new Uint8Array(await wasmResponse.arrayBuffer());
await initializeImageMagick(wasmBytes);

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const MAX_INPUT_BYTES = 5 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const ALLOWED_ORIGINS = new Set([
  "https://nyawkz.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function corsHeaders(origin: string | null) {
  const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://nyawkz.github.io";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(data: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });
}

function optimize(bytes: Uint8Array, maxDimension: number, quality: number): Uint8Array {
  return ImageMagick.read(bytes, (image) => {
    const width = image.width;
    const height = image.height;
    if (!width || !height || width * height > 40_000_000) {
      throw new Error("Image dimensions are too large.");
    }
    const scale = Math.min(1, maxDimension / Math.max(width, height));
    if (scale < 1) {
      image.resize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    }
    image.quality = quality;
    return image.write(MagickFormat.WebP, (data) => new Uint8Array(data));
  });
}

Deno.serve(async (req: Request) => {
  const headers = corsHeaders(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, headers);

  const authorization = req.headers.get("Authorization");
  if (!authorization) return json({ error: "Authentication required." }, 401, headers);

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return json({ error: "Invalid or expired session." }, 401, headers);

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return json({ error: "Choose an image first." }, 400, headers);
    if (file.size === 0) return json({ error: "The selected file is empty." }, 400, headers);
    if (file.size > MAX_INPUT_BYTES) {
      return json({ error: "The original image is too large (maximum 5 MB)." }, 413, headers);
    }

    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);
    if (file.type && !allowedTypes.has(file.type.toLowerCase())) {
      return json({ error: "Supported formats: JPG, PNG, WebP and HEIC." }, 415, headers);
    }

    const original = new Uint8Array(await file.arrayBuffer());
    let optimized = optimize(original, 512, 84);
    if (optimized.byteLength > MAX_OUTPUT_BYTES) optimized = optimize(original, 384, 76);
    if (optimized.byteLength > MAX_OUTPUT_BYTES) {
      return json({ error: "The image could not be compressed below 2 MB." }, 422, headers);
    }

    const path = `${user.id}/avatar-${crypto.randomUUID()}.webp`;
    const { error: uploadError } = await supabase.storage.from("avatars").upload(path, optimized, {
      upsert: false,
      contentType: "image/webp",
      cacheControl: "31536000",
    });
    if (uploadError) {
      console.error("Avatar storage upload failed:", uploadError.message);
      return json({ error: "Could not save the avatar. Please try again." }, 500, headers);
    }

    const { data } = supabase.storage.from("avatars").getPublicUrl(path);
    return json({
      path,
      publicUrl: data.publicUrl,
      originalBytes: file.size,
      optimizedBytes: optimized.byteLength,
    }, 200, headers);
  } catch (error) {
    console.error("Avatar processing failed:", error);
    return json({ error: "Could not process this image. Try another JPG, PNG, WebP or HEIC." }, 400, headers);
  }
});
