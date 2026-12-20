import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.89.0";
import { Chess } from "npm:chess.js@1.4.0";

const cors = {
  "Access-Control-Allow-Origin": "https://nyawkz.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const deltaFor = (own: number, opponent: number, score: number) =>
  Math.round(32 * (score - 1 / (1 + Math.pow(10, (opponent - own) / 400))));

function fenFromMap(map: any) {
  if (!map || map.width !== 8 || map.height !== 8 || !map.board || typeof map.board !== "object") {
    throw new Error("Online custom boards must be 8×8.");
  }
  const rows: string[] = [];
  let whiteKings = 0, blackKings = 0;
  for (let rank = 8; rank >= 1; rank--) {
    let row = "", empty = 0;
    for (let file = 0; file < 8; file++) {
      const piece = map.board[String.fromCharCode(97 + file) + (9 - rank)];
      if (!piece) { empty++; continue; }
      if (!["p","n","b","r","q","k"].includes(piece.type) || !["w","b"].includes(piece.color)) {
        throw new Error("The custom board contains an unsupported piece.");
      }
      if (piece.type === "k") piece.color === "w" ? whiteKings++ : blackKings++;
      if (empty) { row += empty; empty = 0; }
      row += piece.color === "w" ? piece.type.toUpperCase() : piece.type;
    }
    if (empty) row += empty;
    rows.push(row);
  }
  if (whiteKings !== 1 || blackKings !== 1) throw new Error("The custom board must contain exactly one king per side.");
  const board = map.board;
  const whiteCastle = board.e8?.type === "k" && board.e8?.color === "w" && board.a8?.type === "r" && board.a8?.color === "w" && board.h8?.type === "r" && board.h8?.color === "w";
  const blackCastle = board.e1?.type === "k" && board.e1?.color === "b" && board.a1?.type === "r" && board.a1?.color === "b" && board.h1?.type === "r" && board.h1?.color === "b";
  const castling = (whiteCastle ? "KQ" : "") + (blackCastle ? "kq" : "");
  return rows.join("/") + " w " + (castling || "-") + " - 0 1";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authorization = req.headers.get("Authorization");
    if (!authorization) return json({ error: "Authentication required" }, 401);
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return json({ error: "Invalid session" }, 401);
    const user = authData.user;
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: activeBan, error: banLookupError } = await admin.from("cc_account_bans")
      .select("reason, banned_until")
      .eq("user_id", user.id)
      .is("revoked_at", null)
      .maybeSingle();
    if (banLookupError) throw banLookupError;
    if (activeBan && (!activeBan.banned_until || new Date(activeBan.banned_until).getTime() > Date.now())) {
      return json({ error: "Account is banned", reason: activeBan.reason, bannedUntil: activeBan.banned_until }, 403);
    }
    const body = await req.json();
    const { data: game, error: loadError } = await admin.from("online_games").select("*").eq("id", body.gameId).single();
    if (loadError || !game) return json({ error: "Game not found" }, 404);
    if (game.status !== "active") return json({ error: "Game is not active" }, 409);

    const color = game.white_id === user.id ? "white" : game.black_id === user.id ? "black" : null;
    if (!color) return json({ error: "You are not a player in this game" }, 403);
    const initialFen = game.is_custom && game.map_data ? fenFromMap(game.map_data) : game.initial_fen;
    const chess = new Chess(initialFen);
    const moves = Array.isArray(game.moves) ? [...game.moves] : [];
    for (const previous of moves) {
      const valid = chess.move({ from: previous.from, to: previous.to, ...(previous.promotion ? { promotion: previous.promotion } : {}) });
      if (!valid) return json({ error: "Stored game history is invalid" }, 500);
    }

    const now = Date.now();
    const elapsed = Math.max(0, now - new Date(game.turn_started_at).getTime());
    const whiteMs = Number(game.white_ms);
    const blackMs = Number(game.black_ms);
    const remaining = color === "white" ? whiteMs : blackMs;
    const turnColor = chess.turn() === "w" ? "white" : "black";
    const turnRemaining = turnColor === "white" ? whiteMs : blackMs;
    const opponentColor = color === "white" ? "black" : "white";

    async function finish(winner: "white" | "black" | "draw", reason: string, nextWhiteMs = whiteMs, nextBlackMs = blackMs) {
      const finishedAt = new Date().toISOString();
      const { data: updated, error } = await admin.from("online_games").update({
        fen: chess.fen(), moves, status: "finished", winner, result_reason: reason,
        white_ms: nextWhiteMs, black_ms: nextBlackMs,
        updated_at: finishedAt, finished_at: finishedAt,
      }).eq("id", game.id).eq("status", "active").eq("updated_at", game.updated_at).select("*").single();
      if (error) return json({ error: "The game state changed. Reload the match." }, 409);

      const ratingChange: Record<string, number> = {};
      if (game.rated && game.white_id && game.black_id) {
        const { data: ratings, error: ratingError } = await admin.from("player_ratings")
          .select("*").in("user_id", [game.white_id, game.black_id]);
        if (ratingError) throw ratingError;
        const white = ratings?.find((p: any) => p.user_id === game.white_id);
        const black = ratings?.find((p: any) => p.user_id === game.black_id);
        const key = game.speed as "bullet" | "blitz" | "rapid";
        const whiteRating = white?.[key] ?? 450;
        const blackRating = black?.[key] ?? 450;
        const score = winner === "draw" ? 0.5 : winner === "white" ? 1 : 0;
        const whiteDelta = deltaFor(whiteRating, blackRating, score);
        const blackDelta = deltaFor(blackRating, whiteRating, 1 - score);
        if (!game.white_is_anonymous && white) {
          const { error: e } = await admin.from("player_ratings")
            .update({ [key]: Math.max(0, whiteRating + whiteDelta), [key + "_games"]: white[key + "_games"] + 1, updated_at: finishedAt })
            .eq("user_id", game.white_id);
          if (e) throw e;
          ratingChange.white = whiteDelta;
        }
        if (!game.black_is_anonymous && black) {
          const { error: e } = await admin.from("player_ratings")
            .update({ [key]: Math.max(0, blackRating + blackDelta), [key + "_games"]: black[key + "_games"] + 1, updated_at: finishedAt })
            .eq("user_id", game.black_id);
          if (e) throw e;
          ratingChange.black = blackDelta;
        }
      }
      return json({ game: updated, ratingChange });
    }

    if (body.action === "resign") return await finish(opponentColor, "resignation");
    if (body.action === "timeout") {
      if (elapsed < turnRemaining) return json({ error: "The clock has not expired" }, 409);
      const timeoutWinner = turnColor === "white" ? "black" : "white";
      return await finish(timeoutWinner, "timeout", turnColor === "white" ? 0 : whiteMs, turnColor === "black" ? 0 : blackMs);
    }
    if (body.action !== "move") return json({ error: "Unknown action" }, 400);
    if (chess.turn() !== (color === "white" ? "w" : "b")) return json({ error: "It is not your turn" }, 409);
    if (elapsed >= remaining) return await finish(opponentColor, "timeout", color === "white" ? 0 : whiteMs, color === "black" ? 0 : blackMs);

    const input = body.move || {};
    const played = chess.move({
      from: String(input.from || ""), to: String(input.to || ""),
      ...(input.promotion ? { promotion: String(input.promotion) } : {}),
    });
    if (!played) return json({ error: "Illegal move" }, 422);
    moves.push({ from: played.from, to: played.to, promotion: played.promotion || null, san: played.san, color, fen: chess.fen() });
    const nextClock = Math.max(0, remaining - elapsed) + Number(game.increment_ms || 0);
    const nextWhiteMs = color === "white" ? nextClock : whiteMs;
    const nextBlackMs = color === "black" ? nextClock : blackMs;

    if (chess.isCheckmate()) return await finish(color, "checkmate", nextWhiteMs, nextBlackMs);
    if (chess.isDraw()) return await finish("draw", chess.isStalemate() ? "stalemate" : "draw", nextWhiteMs, nextBlackMs);

    const { data: updated, error: updateError } = await admin.from("online_games").update({
      fen: chess.fen(), moves, white_ms: nextWhiteMs, black_ms: nextBlackMs,
      turn_started_at: new Date(now).toISOString(), updated_at: new Date(now).toISOString(),
    }).eq("id", game.id).eq("status", "active").eq("updated_at", game.updated_at).select("*").single();
    if (updateError) return json({ error: "The game state changed. Reload the match." }, 409);
    return json({ game: updated });
  } catch (error) {
    console.error("online-move", error);
    return json({ error: error instanceof Error ? error.message : "Unexpected server error" }, 500);
  }
});
