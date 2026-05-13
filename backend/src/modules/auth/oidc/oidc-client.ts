/**
 * Minimalus OIDC kliento implementacija — Authorization Code Flow + PKCE +
 * ID token JWKS verifikacija. Be `openid-client` priklausomybės (kad
 * E2E testai veiktų be papildomo `npm install`).
 *
 * Jei ateityje atsiranda poreikis advanced funkcijoms (logout, token
 * introspection, dynamic client registration) — keičiam į `openid-client`
 * arba `@panva/oauth4webapi`. Šio failo viešas API yra suderinamas su
 * `openid-client.Client` metodais (`authorizationUrl`, `callback`,
 * `userinfo`), kad migracija būtų lengva.
 *
 * Saugumas:
 *  - PKCE: code_verifier (43-128 base64url) + code_challenge=S256(verifier)
 *  - State validation: per Redis arba in-memory store (saugomas service'e)
 *  - ID token verifikacija: signature (RS256 via JWKS), iss, aud, exp, nbf
 *  - Nonce: opcionalus, palaikomas, generuojamas per service'ą
 */

import {
  createHash,
  createPublicKey,
  createVerify,
  randomBytes,
} from 'crypto';

export interface IssuerMetadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  userinfo_endpoint?: string;
  end_session_endpoint?: string;
  id_token_signing_alg_values_supported?: string[];
}

export interface PkcePair {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
}

export interface AuthorizationUrlOptions {
  scope: string;
  state: string;
  nonce: string;
  codeChallenge: string;
  redirectUri: string;
  responseMode?: 'query' | 'form_post';
  prompt?: string;
}

export interface TokenSet {
  access_token: string;
  id_token: string;
  refresh_token?: string;
  token_type: string;
  expires_in: number;
  scope?: string;
}

export interface IdTokenClaims {
  iss: string;
  sub: string;
  aud: string | string[];
  exp: number;
  iat: number;
  nbf?: number;
  nonce?: string;
  email?: string;
  preferred_username?: string;
  name?: string;
  groups?: string[];
  amr?: string[];
  /** Entra ID directory ID */
  tid?: string;
  /** Entra ID object ID — vartotojo stabilus identifikatorius */
  oid?: string;
  [k: string]: unknown;
}

interface JwksKey {
  kid: string;
  kty: string;
  n?: string;
  e?: string;
  x5c?: string[];
  alg?: string;
  use?: string;
}

interface JwksResponse {
  keys: JwksKey[];
}

/**
 * Diskuoja issuer metaduomenis pagal RFC 8414 (well-known endpoint).
 */
export async function discoverIssuer(issuerBase: string): Promise<IssuerMetadata> {
  const url = issuerBase.replace(/\/$/, '') + '/.well-known/openid-configuration';
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Issuer discovery nepavyko (${res.status}): ${url}`);
  }
  const data = (await res.json()) as IssuerMetadata;
  if (!data.issuer || !data.authorization_endpoint || !data.token_endpoint || !data.jwks_uri) {
    throw new Error('Issuer metadata neturi privalomų laukų');
  }
  return data;
}

/**
 * Sugeneruoja PKCE porą (code_verifier + code_challenge=S256(verifier)).
 */
export function generatePkce(): PkcePair {
  const verifier = randomBytes(64).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest().toString('base64url');
  return { codeVerifier: verifier, codeChallenge: challenge, codeChallengeMethod: 'S256' };
}

export function generateState(): string {
  return randomBytes(32).toString('base64url');
}

export function generateNonce(): string {
  return randomBytes(16).toString('base64url');
}

/**
 * Sukonstruktuoja autorizacijos URL'ą iš metadata + parametrų.
 */
export function buildAuthorizationUrl(
  metadata: IssuerMetadata,
  clientId: string,
  opts: AuthorizationUrlOptions,
): string {
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: opts.redirectUri,
    scope: opts.scope,
    state: opts.state,
    nonce: opts.nonce,
    code_challenge: opts.codeChallenge,
    code_challenge_method: 'S256',
    response_mode: opts.responseMode ?? 'query',
  });
  if (opts.prompt) params.set('prompt', opts.prompt);
  const sep = metadata.authorization_endpoint.includes('?') ? '&' : '?';
  return `${metadata.authorization_endpoint}${sep}${params.toString()}`;
}

/**
 * Apsikeičia auth code į token set'ą (PKCE — pasiunčiam code_verifier).
 */
export async function exchangeCodeForTokens(
  metadata: IssuerMetadata,
  clientId: string,
  clientSecret: string,
  redirectUri: string,
  code: string,
  codeVerifier: string,
): Promise<TokenSet> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    client_secret: clientSecret,
    code_verifier: codeVerifier,
  });

  const res = await fetch(metadata.token_endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: body.toString(),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Token exchange nepavyko (${res.status}): ${errBody.slice(0, 500)}`);
  }
  const tokens = (await res.json()) as TokenSet;
  if (!tokens.id_token || !tokens.access_token) {
    throw new Error('Token endpoint negrąžino id_token arba access_token');
  }
  return tokens;
}

/**
 * Verifikuoja ID token'ą:
 *  - parses header + payload + signature
 *  - parses JWKS, ieško raktą pagal kid
 *  - tikrina RS256 parašą per `crypto.createVerify`
 *  - tikrina iss, aud, exp, nbf, nonce (jei pateiktas)
 */
export async function verifyIdToken(
  idToken: string,
  metadata: IssuerMetadata,
  expectedAudience: string,
  opts: { nonce?: string; clockSkewSec?: number } = {},
): Promise<IdTokenClaims> {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('ID token formato klaida (ne 3 dalys)');

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg: string;
    kid?: string;
    typ?: string;
  };

  if (header.alg !== 'RS256') {
    throw new Error(`Nepalaikomas ID token algoritmas: ${header.alg} (tikimasi RS256)`);
  }

  // JWKS
  const jwksRes = await fetch(metadata.jwks_uri);
  if (!jwksRes.ok) throw new Error(`JWKS fetch nepavyko (${jwksRes.status})`);
  const jwks = (await jwksRes.json()) as JwksResponse;

  const jwk = jwks.keys.find((k) => k.kid === header.kid) ?? jwks.keys[0];
  if (!jwk) throw new Error('JWKS neturi tinkamo rakto');

  const pubKey = jwkToPublicKey(jwk);

  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = Buffer.from(signatureB64, 'base64url');
  const verifier = createVerify('RSA-SHA256');
  verifier.update(signingInput);
  verifier.end();
  const valid = verifier.verify(pubKey, signature);
  if (!valid) throw new Error('ID token parašas negalioja');

  const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as IdTokenClaims;

  const now = Math.floor(Date.now() / 1000);
  const skew = opts.clockSkewSec ?? 30;

  if (claims.iss !== metadata.issuer) {
    throw new Error(`ID token iss negalioja: ${claims.iss} ≠ ${metadata.issuer}`);
  }

  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(expectedAudience)) {
    throw new Error(`ID token aud negalioja: ${aud.join(',')} ≠ ${expectedAudience}`);
  }

  if (typeof claims.exp !== 'number' || claims.exp + skew < now) {
    throw new Error('ID token expired');
  }

  if (typeof claims.nbf === 'number' && claims.nbf - skew > now) {
    throw new Error('ID token not yet valid (nbf)');
  }

  if (opts.nonce && claims.nonce !== opts.nonce) {
    throw new Error('ID token nonce neatitinka — galimas replay attack');
  }

  return claims;
}

/**
 * JWK (RSA) → Node `KeyObject`. Naudojam tik n + e (modulus + exponent).
 */
function jwkToPublicKey(jwk: JwksKey) {
  if (jwk.kty !== 'RSA' || !jwk.n || !jwk.e) {
    throw new Error('Nepalaikomas JWK tipas (tikimasi RSA su n + e)');
  }
  // Node 16+ palaiko jwk → KeyObject tiesiogiai
  return createPublicKey({
    key: { kty: 'RSA', n: jwk.n, e: jwk.e },
    format: 'jwk',
  });
}
