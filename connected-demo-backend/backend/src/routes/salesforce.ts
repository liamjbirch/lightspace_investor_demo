import { Router, Request, Response } from "express";

const router = Router();

router.post("/salesforce/oauth/callback", async (req: Request, res: Response) => {
  try {
    const { code, clientId, instanceUrl, redirectUri, codeVerifier } = req.body as {
      code?: string;
      clientId?: string;
      instanceUrl?: string;
      redirectUri?: string;
      codeVerifier?: string;
    };

    if (!code || !clientId || !instanceUrl || !redirectUri || !codeVerifier) {
      return res.status(400).json({ ok: false, error: "missing_params" });
    }

    const clientSecret = process.env.SALESFORCE_CLIENT_SECRET;
    if (!clientSecret) {
      return res.status(500).json({ ok: false, error: "missing_client_secret" });
    }

    const cleanInstanceUrl = instanceUrl.replace(/\/+$/, "");
    const tokenUrl = `${cleanInstanceUrl}/services/oauth2/token`;

    const params = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      code,
      code_verifier: codeVerifier,
    });

    const tokenRes = await fetch(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });

    const text = await tokenRes.text();
    let data: any;
    try { data = JSON.parse(text); } catch { data = { raw: text }; }

    if (!tokenRes.ok) {
      return res.status(tokenRes.status).json({ ok: false, error: "token_exchange_failed", details: data });
    }

    // Production-safe response. Token persistence should be handled server-side.
    return res.json({
      ok: true,
      instanceUrl: data.instance_url ?? cleanInstanceUrl,
      apiVersion: "60.0",
      tokenType: data.token_type,
      issuedAt: data.issued_at,
    });

  } catch (err: any) {
    return res.status(500).json({ ok: false, error: "server_error", details: err?.message || String(err) });
  }
});

export default router;
