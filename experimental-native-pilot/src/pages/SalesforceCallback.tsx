import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getApiBaseUrl } from "../utils/env";
import { saveIntegration } from "../services/integrationsService";
import Swal from "sweetalert2";

const API_BASE_URL = getApiBaseUrl();

const showAlert = (message: string, icon: 'success' | 'error' | 'warning' | 'info' | 'question' = 'info') => {
  void Swal.fire({
    text: message,
    icon,
    confirmButtonText: 'OK',
  });
};

const cleanup = () => {
  sessionStorage.removeItem("sf_instanceUrl");
  sessionStorage.removeItem("sf_clientId");
  sessionStorage.removeItem("sf_clientSecret"); // ✅
  sessionStorage.removeItem("sf_redirectUri");
  sessionStorage.removeItem("sf_state");
  sessionStorage.removeItem("sf_codeVerifier");
  sessionStorage.removeItem("sf_oauth_in_progress"); // ✅ recomendado
  sessionStorage.removeItem("sf_oauth_started_at");  // ✅ recomendado
  sessionStorage.removeItem("sf_providerId");
  sessionStorage.removeItem("sf_providerName");
};

export default function SalesforceCallback() {
  const location = useLocation();
  const navigate = useNavigate();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const params = new URLSearchParams(location.search);
    const code = params.get("code");
    const returnedState = params.get("state");
    const error = params.get("error");
    const errorDesc = params.get("error_description");

    if (error) {
      showAlert(`Salesforce error: ${error}${errorDesc ? " - " + errorDesc : ""}`);
      cleanup();
      navigate("/");
      return;
    }

    if (!returnedState) {
      showAlert("Missing state parameter. Please reconnect to Salesforce.", 'error');
      cleanup();
      navigate("/");
      return;
    }

    const instanceUrl = (sessionStorage.getItem("sf_instanceUrl") || "").replace(/\/+$/, "");
    const clientId = sessionStorage.getItem("sf_clientId");
    const clientSecret = sessionStorage.getItem("sf_clientSecret"); // ✅
    const redirectUri =
      sessionStorage.getItem("sf_redirectUri") || `${window.location.origin}/salesforce/callback`;
    const expectedState = sessionStorage.getItem("sf_state");
    const codeVerifier = sessionStorage.getItem("sf_codeVerifier");

    // ✅ si tu backend requiere secret, valídalo aquí también
    if (!code || !instanceUrl || !clientId || !clientSecret || !codeVerifier || !expectedState) {
      showAlert("Missing parameters to complete Salesforce connection.", 'error');
      cleanup();
      navigate("/");
      return;
    }

    if (returnedState !== expectedState) {
      showAlert("Invalid state. Please reconnect to Salesforce.", 'error');
      cleanup();
      navigate("/");
      return;
    }

    (async () => {
      try {
        const accessToken = localStorage.getItem('accessToken');
        const authHeaders: HeadersInit = {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        };

        const res = await fetch(`${API_BASE_URL}/integrations/salesforce/oauth/callback`, {
          method: "POST",
          headers: authHeaders,
          credentials: 'include',
          body: JSON.stringify({
            code,
            clientId,
            clientSecret, // ✅
            instanceUrl,
            redirectUri,
            codeVerifier
          }),
        });

        const data = await res.json();

        if (res.ok && data.ok) {
        const accessToken = data.accessToken || data.access_token;
        const refreshToken = data.refreshToken || data.refresh_token;
        const liveInstanceUrl = data.instanceUrl || data.instance_url;
        const providerId = sessionStorage.getItem("sf_providerId") || undefined;
        const providerName = sessionStorage.getItem("sf_providerName") || "Salesforce";
        const userIdentifier = localStorage.getItem("userEmail") || localStorage.getItem("userId") || undefined;

        if (!accessToken || !liveInstanceUrl) {
            showAlert("Connected, but backend did not return accessToken/instanceUrl.", 'error');
        } else {
            localStorage.setItem("sf_accessToken", accessToken);
            localStorage.setItem("sf_liveInstanceUrl", liveInstanceUrl);
            localStorage.setItem("sf_apiVersion", data.apiVersion || "60.0");
            const saveResult = await saveIntegration({
              name: providerName,
              provider_id: providerId || null,
              url: liveInstanceUrl,
              authType: "oauth2",
              headers: {},
              salesforceInstanceUrl: liveInstanceUrl,
              salesforceClientId: clientId,
              salesforceClientSecret: clientSecret,
              accessToken,
              refreshToken,
              apiVersion: data.apiVersion || "60.0",
              status: "connected",
            }, userIdentifier);

            if (saveResult.ok) {
              showAlert("Salesforce connected and saved successfully.", 'success');
              cleanup();
              navigate("/dashboard");
              return;
            } else {
              const saveDetails = typeof saveResult.error === "string" ? saveResult.error : JSON.stringify(saveResult);
              showAlert("Salesforce connected, but could not be saved: " + saveDetails, 'warning');
              cleanup();
              navigate("/dashboard");
              return;
            }
        }
        } else {
          const details =
            typeof data?.details === "string"
              ? data.details
              : JSON.stringify(data?.details ?? data?.rawBody ?? "");
          const status = data?.status ? ` (status ${data.status})` : "";
          showAlert("Error connecting to Salesforce" + status + ": " + (details || data.error || "unknown"), 'error');
          cleanup();
        }
      } catch (e: any) {
        showAlert("Error connecting to Salesforce: " + (e?.message || String(e)), 'error');
        cleanup();
        navigate("/");
      }
    })();
  }, [location, navigate]);

  return <div>Connecting to Salesforce...</div>;
}
