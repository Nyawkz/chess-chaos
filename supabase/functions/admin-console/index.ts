import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.89.0";

const cors = {
  "Access-Control-Allow-Origin": "https://nyawkz.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
    // getUser() validates the bearer token against Supabase Auth. Decode its
    // claims only after that server-side validation; getClaims() can fail for
    // some projects using asymmetric ES256 signing keys.
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) {
      return json({ error: "Invalid session" }, 401);
    }
    const user = userData.user;
    const token = authorization.replace(/^Bearer\\s+/i, "");
    const encodedClaims = token.split(".")[1];
    if (!encodedClaims) return json({ error: "Invalid session" }, 401);
    const normalizedClaims = encodedClaims.replace(/-/g, "+").replace(/_/g, "/");
    const paddedClaims = normalizedClaims.padEnd(Math.ceil(normalizedClaims.length / 4) * 4, "=");
    let claimsData: { claims: Record<string, unknown> };
    try {
      const binaryClaims = atob(paddedClaims);
      const claimBytes = Uint8Array.from(binaryClaims, char => char.charCodeAt(0));
      claimsData = { claims: JSON.parse(new TextDecoder().decode(claimBytes)) };
    } catch {
      return json({ error: "Invalid session" }, 401);
    }
    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: owner, error: ownerError } = await admin
      .from("cc_admin_owners").select("user_id").eq("user_id", user.id).maybeSingle();
    if (ownerError) throw ownerError;
    if (!owner) return json({ error: "Owner access required" }, 403);

    const body = await req.json();
    const action = String(body?.action || "");

    // This is the only pre-MFA action. It reveals no privileged data.
    if (action === "owner_status") return json({ owner: true });

    const claims = claimsData.claims;
    const amr = Array.isArray(claims.amr) ? claims.amr as Array<Record<string, unknown>> : [];
    const latestAuth = amr[0];
    const latestTotp = latestAuth?.method === "totp" ? Number(latestAuth.timestamp) || 0 : 0;
    const ageSeconds = Math.floor(Date.now() / 1000) - latestTotp;
    if (claims.aal !== "aal2" || latestTotp <= 0 || ageSeconds < 0 || ageSeconds > 60) {
      return json({ error: "MFA_REQUIRED", message: "Verify your authenticator code to continue." }, 428);
    }
    if (action === "session_status") {
      return json({ validForSeconds: Math.max(0, 60 - ageSeconds) });
    }

    const targetId = String(body?.userId || "");
    if (["set_title", "remove_title", "ban", "unban"].includes(action) && !UUID.test(targetId)) {
      return json({ error: "A valid target user ID is required." }, 400);
    }

    if (action === "lookup") {
      const query = String(body?.query || "").trim().slice(0, 32);
      if (query.length < 2) return json({ error: "Enter at least 2 characters." }, 400);
      const { data, error } = await admin.from("profiles")
        .select("id, username, avatar, skill_level")
        .ilike("username", `%${query.replace(/[%_]/g, "")}%`)
        .limit(15);
      if (error) throw error;
      return json({ users: data || [] });
    }

    if (action === "set_title") {
      const title = String(body?.title || "");
      if (!["GM", "IM"].includes(title)) return json({ error: "Unsupported title." }, 400);
      const { error } = await admin.from("cc_player_titles").upsert({
        user_id: targetId, title, granted_by: user.id, granted_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
      if (error) throw error;
      await admin.from("cc_admin_audit_log").insert({
        actor_id: user.id, action: "set_title", target_user_id: targetId, details: { title },
      });
      return json({ success: true });
    }

    if (action === "remove_title") {
      const { error } = await admin.from("cc_player_titles").delete().eq("user_id", targetId);
      if (error) throw error;
      await admin.from("cc_admin_audit_log").insert({
        actor_id: user.id, action: "remove_title", target_user_id: targetId, details: {},
      });
      return json({ success: true });
    }

    if (action === "ban") {
      if (targetId === user.id) return json({ error: "The owner account cannot be banned from this panel." }, 409);
      const reason = String(body?.reason || "No reason provided").trim().slice(0, 500);
      const hours = body?.hours == null ? null : Math.max(1, Math.min(876000, Number(body.hours) || 1));
      const bannedUntil = hours === null ? null : new Date(Date.now() + hours * 3600000).toISOString();
      const duration = hours === null ? "876000h" : `${hours}h`;
      const { data: target, error: targetError } = await admin.auth.admin.getUserById(targetId);
      if (targetError || !target?.user) return json({ error: "Account not found." }, 404);
      const { error: authBanError } = await admin.auth.admin.updateUserById(targetId, { ban_duration: duration });
      if (authBanError) throw authBanError;
      const { error } = await admin.from("cc_account_bans").upsert({
        user_id: targetId, reason, banned_until: bannedUntil, created_by: user.id,
        created_at: new Date().toISOString(), revoked_at: null,
      }, { onConflict: "user_id" });
      if (error) throw error;
      await admin.from("cc_admin_audit_log").insert({
        actor_id: user.id, action: "ban", target_user_id: targetId, details: { reason, banned_until: bannedUntil },
      });
      return json({ success: true, bannedUntil });
    }

    if (action === "unban") {
      const { data: target, error: targetError } = await admin.auth.admin.getUserById(targetId);
      if (targetError || !target?.user) return json({ error: "Account not found." }, 404);
      const { error: authUnbanError } = await admin.auth.admin.updateUserById(targetId, { ban_duration: "none" });
      if (authUnbanError) throw authUnbanError;
      const { error } = await admin.from("cc_account_bans")
        .update({ revoked_at: new Date().toISOString() }).eq("user_id", targetId).is("revoked_at", null);
      if (error) throw error;
      await admin.from("cc_admin_audit_log").insert({
        actor_id: user.id, action: "unban", target_user_id: targetId, details: {},
      });
      return json({ success: true });
    }

    if (action === "audit") {
      const { data, error } = await admin.from("cc_admin_audit_log")
        .select("id, action, target_user_id, details, created_at")
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return json({ entries: data || [] });
    }

    return json({ error: "Unknown admin action." }, 400);
  } catch (error) {
    console.error("admin-console", error);
    return json({ error: error instanceof Error ? error.message : "Unexpected server error" }, 500);
  }
});
