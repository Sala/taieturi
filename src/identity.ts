import { createRemoteJWKSet, jwtVerify } from "jose";

export type IdentityEnv = {
  TEAM_DOMAIN?: string;
  POLICY_AUD?: string;
  LOCAL_DEV_EMAIL?: string;
};

export type ResolvedIdentity = {
  email: string;
  source: "access" | "local";
  name: string | null;
  pictureUrl: string | null;
  logoutUrl: string | null;
};

const jwksByDomain = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

export async function resolveIdentity(
  request: Request,
  env: IdentityEnv,
): Promise<ResolvedIdentity | null> {
  const accessIdentity = await identityFromAccessJwt(request, env);
  if (accessIdentity) {
    return accessIdentity;
  }

  if (isLocalRequest(request)) {
    const email = (env.LOCAL_DEV_EMAIL || "local@taieturi.test").trim().toLowerCase();
    if (email) {
      return {
        email,
        source: "local",
        name: null,
        pictureUrl: null,
        logoutUrl: null,
      };
    }
  }

  return null;
}

async function identityFromAccessJwt(
  request: Request,
  env: IdentityEnv,
): Promise<ResolvedIdentity | null> {
  const teamDomain = (env.TEAM_DOMAIN || "").trim();
  const audience = (env.POLICY_AUD || "").trim();
  if (!teamDomain || !audience) {
    return null;
  }

  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(token, jwksFor(teamDomain), {
      issuer: teamDomain,
      audience,
    });
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    if (!email) {
      return null;
    }
    const profile = await readAccessProfile(request, teamDomain, token);
    return {
      email,
      source: "access",
      name: profile.name,
      pictureUrl: profile.pictureUrl,
      logoutUrl: "/cdn-cgi/access/logout",
    };
  } catch {
    return null;
  }
}

async function readAccessProfile(
  request: Request,
  teamDomain: string,
  token: string,
): Promise<{ name: string | null; pictureUrl: string | null }> {
  const cookie = request.headers.get("Cookie") ?? "";
  const headers = {
    Cookie: cookie.includes("CF_Authorization=") ? cookie : `CF_Authorization=${token}`,
    "Cf-Access-Jwt-Assertion": token,
  };
  const identityUrls = [
    new URL("/cdn-cgi/access/get-identity", request.url).toString(),
    `${teamDomain.replace(/\/$/, "")}/cdn-cgi/access/get-identity`,
  ];

  for (const identityUrl of identityUrls) {
    try {
      const identityResponse = await fetch(identityUrl, { headers });
      const contentType = identityResponse.headers.get("content-type") ?? "";
      if (!identityResponse.ok || !contentType.includes("application/json")) {
        continue;
      }
      const identity = (await identityResponse.json()) as Record<string, unknown>;
      return {
        name: typeof identity.name === "string" && identity.name.trim() ? identity.name.trim() : null,
        pictureUrl: pictureFromIdentity(identity),
      };
    } catch {
      continue;
    }
  }

  return { name: null, pictureUrl: null };
}

function pictureFromIdentity(identity: Record<string, unknown>): string | null {
  const oidc = identity.oidc_fields;
  const custom = identity.custom;
  const candidates = [
    identity.picture,
    identity.picture_url,
    oidc && typeof oidc === "object" ? (oidc as Record<string, unknown>).picture : null,
    oidc && typeof oidc === "object" ? (oidc as Record<string, unknown>).avatar : null,
    custom && typeof custom === "object" ? (custom as Record<string, unknown>).picture : null,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && /^https:\/\//.test(candidate)) {
      return candidate;
    }
  }
  return null;
}

function jwksFor(teamDomain: string): ReturnType<typeof createRemoteJWKSet> {
  const existing = jwksByDomain.get(teamDomain);
  if (existing) {
    return existing;
  }
  const created = createRemoteJWKSet(new URL(`${teamDomain}/cdn-cgi/access/certs`));
  jwksByDomain.set(teamDomain, created);
  return created;
}

function isLocalRequest(request: Request): boolean {
  const hostname = new URL(request.url).hostname;
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    return true;
  }
  // Wrangler can rewrite local request hostnames, so localhost is not always present.
  const connectingIp = request.headers.get("cf-connecting-ip");
  return connectingIp === "127.0.0.1" || connectingIp === "::1";
}
