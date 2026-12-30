import { createRemoteJWKSet, jwtVerify } from "jose";

export type IdentityEnv = {
  TEAM_DOMAIN: string;
  POLICY_AUD: string;
  LOCAL_DEV_EMAIL?: string;
};

export type ResolvedIdentity = {
  email: string;
  source: "access" | "local";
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
      return { email, source: "local" };
    }
  }

  return null;
}

async function identityFromAccessJwt(
  request: Request,
  env: IdentityEnv,
): Promise<ResolvedIdentity | null> {
  const teamDomain = env.TEAM_DOMAIN.trim();
  const audience = env.POLICY_AUD.trim();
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
    return { email, source: "access" };
  } catch {
    return null;
  }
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
  return hostname === "localhost" || hostname === "127.0.0.1";
}
