export const SAP_PROVIDER_NAME = 'SAP Business ByDesign';

export const defaultByDesignMapping = {
  name: '',
  sku: '',
  price: '',
  listPrice: '',
  category: '',
  description: '',
};

export function isSapByDesignProvider(name?: string) {
  const normalized = String(name || '').trim().toLowerCase();
  return normalized === 'sap business bydesign' || normalized === 'sap s/4hana';
}

export function normalizeSapProviderName(name?: string) {
  return isSapByDesignProvider(name) ? SAP_PROVIDER_NAME : (name || '');
}

export function normalizeSapBaseUrl(url?: string) {
  if (!url) return '';
  return url.trim().replace(/\/+$/, '');
}

export function buildSapEffectiveUrl(draft: any) {
  const base = normalizeSapBaseUrl(draft?.sapBaseUrl);
  const servicePath = (draft?.sapServicePath || '').trim();
  const entitySet = (draft?.sapEntitySet || '').trim();
  if (!base || !servicePath || !entitySet) return '';
  const normalizedServicePath = servicePath.startsWith('/') ? servicePath : `/${servicePath}`;
  return `${base}${normalizedServicePath}/${entitySet}?$top=100&$format=json`;
}

export function getSapEffectiveSamplePath(draft: any) {
  const isByDesign = draft?.sapProduct === 'business-bydesign' || draft?.name === SAP_PROVIDER_NAME;
  if (draft?.samplePath) return draft.samplePath;
  if (draft?.name === SAP_PROVIDER_NAME) {
    if (isByDesign) return 'd.results';
    return draft?.sapOdataVersion === 'v4' ? 'value' : 'd.results';
  }
  return '';
}

export function buildSapHeadersForDraft(draft: any) {
  const isByDesign = draft?.sapProduct === 'business-bydesign' || draft?.name === SAP_PROVIDER_NAME;
  let headersObj: Record<string, string> = {};

  if (draft?.headers) {
    headersObj = typeof draft.headers === 'string' ? JSON.parse(draft.headers) : draft.headers;
  }

  if (draft?.name === SAP_PROVIDER_NAME) {
    headersObj = {
      Accept: 'application/json',
      ...headersObj,
    };

    if (!isByDesign && draft?.sapClient) {
      headersObj['sap-client'] = String(draft.sapClient).trim();
    }

    if (isByDesign) {
      delete headersObj['sap-client'];
      headersObj.DataServiceVersion = '2.0';
    }

    if (draft?.sapAuthType === 'basic' && draft?.sapUsername && draft?.sapPassword) {
      headersObj.Authorization = `Basic ${btoa(`${draft.sapUsername}:${draft.sapPassword}`)}`;
    }
  }

  return headersObj;
}

export function validateSapDraft(draft: any) {
  const isByDesign = draft?.sapProduct === 'business-bydesign' || draft?.name === SAP_PROVIDER_NAME;
  const effectiveUrl = buildSapEffectiveUrl(draft);
  if (!effectiveUrl) {
    return draft?.name === SAP_PROVIDER_NAME
      ? 'SAP requires Base URL, Service Path, and Entity Set.'
      : 'API URL is required.';
  }

  if (draft?.name === SAP_PROVIDER_NAME) {
    if (!isByDesign && (!draft?.sapClient || String(draft.sapClient).length !== 3)) {
      return 'SAP Client must be a 3-digit value (e.g., 100).';
    }
    if (draft?.sapAuthType === 'basic' && (!draft?.sapUsername || !draft?.sapPassword)) {
      return 'SAP Basic auth requires username and password.';
    }
    if (draft?.sapAuthType === 'oauth2_client_credentials' && (!draft?.sapTokenUrl || !draft?.sapOauthClientId || !draft?.sapOauthClientSecret)) {
      return 'SAP OAuth2 requires token URL, client ID, and client secret.';
    }
  }

  return null;
}

export function getConnectionEnvironment(conn: any) {
  const environment = conn?.sapEnvironment || conn?.settings?.sapEnvironment;
  return typeof environment === 'string' ? environment.trim() : '';
}

export function getConnectionProviderName(conn: any) {
  return conn?.provider_name || conn?.name || conn?.settings?.name || '';
}

export function parseSapUrlParts(url?: string) {
  if (!url) return { sapBaseUrl: '', sapServicePath: '', sapEntitySet: '' };
  try {
    const parsedUrl = new URL(url);
    const fullPath = parsedUrl.pathname || '';
    const svcMarkerIndex = fullPath.toLowerCase().indexOf('.svc/');
    if (svcMarkerIndex === -1) {
      return {
        sapBaseUrl: `${parsedUrl.protocol}//${parsedUrl.host}`,
        sapServicePath: '',
        sapEntitySet: '',
      };
    }

    const servicePath = fullPath.slice(0, svcMarkerIndex + 4);
    const remainingPath = fullPath.slice(svcMarkerIndex + 5);
    const entitySet = decodeURIComponent((remainingPath.split('/').filter(Boolean)[0] || '').trim());

    return {
      sapBaseUrl: `${parsedUrl.protocol}//${parsedUrl.host}`,
      sapServicePath: servicePath,
      sapEntitySet: entitySet,
    };
  } catch {
    return { sapBaseUrl: '', sapServicePath: '', sapEntitySet: '' };
  }
}

export function buildSapEditDraftFromConnection(conn: any) {
  const normalizedHeaders = conn.headers && typeof conn.headers === 'object'
    ? JSON.stringify(conn.headers)
    : (conn.headers || '');
  const providerName = getConnectionProviderName(conn);

  if (!isSapByDesignProvider(providerName)) {
    return {
      ...conn,
      headers: normalizedHeaders,
      availableColumns: conn.availableColumns || [],
      previewRows: [],
    };
  }

  const parsedUrlParts = parseSapUrlParts(conn?.url || conn?.settings?.url || '');

  return {
    ...conn,
    name: SAP_PROVIDER_NAME,
    sapProduct: conn?.sapProduct || conn?.settings?.sapProduct || 'business-bydesign',
    headers: normalizedHeaders,
    availableColumns: conn.availableColumns || [],
    previewRows: [],
    mapping: {
      ...defaultByDesignMapping,
      ...((conn?.mapping || conn?.settings?.mapping || {}) as Record<string, string>),
    },
    sapOdataVersion: conn?.sapOdataVersion || conn?.settings?.sapOdataVersion || 'v2',
    sapEntitySet: conn?.sapEntitySet || conn?.settings?.sapEntitySet || parsedUrlParts.sapEntitySet,
    sapEnvironment: conn?.sapEnvironment || conn?.settings?.sapEnvironment || '',
    sapAuthType: conn?.sapAuthType || conn?.settings?.sapAuthType || 'basic',
    sapClient: conn?.sapClient || conn?.settings?.sapClient || '',
    sapUsername: conn?.sapUsername || conn?.settings?.sapUsername || '',
    sapPassword: conn?.sapPassword || conn?.settings?.sapPassword || '',
    sapBaseUrl: conn?.sapBaseUrl || conn?.settings?.sapBaseUrl || parsedUrlParts.sapBaseUrl,
    sapServicePath: conn?.sapServicePath || conn?.settings?.sapServicePath || parsedUrlParts.sapServicePath,
    sapTokenUrl: conn?.sapTokenUrl || conn?.settings?.sapTokenUrl || '',
    sapOauthClientId: conn?.sapOauthClientId || conn?.settings?.sapOauthClientId || '',
    sapOauthClientSecret: conn?.sapOauthClientSecret || conn?.settings?.sapOauthClientSecret || '',
    sapVerifyTls: typeof (conn?.sapVerifyTls ?? conn?.settings?.sapVerifyTls) === 'boolean'
      ? (conn?.sapVerifyTls ?? conn?.settings?.sapVerifyTls)
      : true,
    sapTimeoutMs: conn?.sapTimeoutMs || conn?.settings?.sapTimeoutMs || 30000,
  };
}