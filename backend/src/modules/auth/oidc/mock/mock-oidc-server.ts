/**
 * Mock Entra ID OIDC server'is E2E testams.
 *
 * Imituoja:
 *  - GET /.well-known/openid-configuration   — discovery dokumentas
 *  - GET /oauth2/v2.0/authorize              — paskirsto auth code'ą
 *  - POST /oauth2/v2.0/token                 — token exchange (PKCE valid.)
 *  - GET /oauth2/v2.0/keys                   — JWKS (test RS256 keypair)
 *
 * Naudojamas iš `sso-*.e2e-spec.ts`. Sukuria http.Server ant atsitiktinio
 * port'o, generuoja RS256 keypair'ą paleidžiant. ID token'as signed RS256.
 *
 * Naudojimas:
 * ```ts
 * const mock = await startMockOidcServer({ clientId: 'test-client', ... });
 * // mock.issuerUrl - paduoti į SSO_ISSUER_URL override
 * // mock.queueLogin({ email, groups, amr }) - paruošia būsimą auth flow rezultatą
 * await mock.stop();
 * ```
 */

import { createHash, createSign, generateKeyPairSync, randomBytes } from 'crypto';
import { createServer, IncomingMessage, Server, ServerResponse } from 'http';
import { AddressInfo } from 'net';
import { URL } from 'url';

export interface MockLoginScenario {
  email: string;
  name?: string;
  groups?: string[];
  amr?: string[];
  /** Vartotojo Entra ID OID (`oid` claim) — jei nepateikta, sugeneruoja UUID */
  oid?: string;
}

export interface MockOidcServerOptions {
  clientId: string;
  clientSecret: string;
  /** Entra ID directory ID — pateks į `tid` claim'ą */
  tenantId?: string;
}

export interface MockOidcServerHandle {
  issuerUrl: string;
  port: number;
  /**
   * Užregistruoja vartotojo scenarijų — kitas /authorize call'as grąžins
   * code'ą, kuris token endpoint'e išvyniojamas į šitą tokenset'ą.
   */
  queueLogin(scenario: MockLoginScenario): { code: string };
  stop(): Promise<void>;
  /** Atskleidžia public key (JWKS endpoint'ui) — diagnozei testuose */
  getPublicJwk(): { kty: string; n: string; e: string; kid: string };
}

interface QueuedAuth {
  scenario: MockLoginScenario;
  codeVerifierExpected?: string;
}

export async function startMockOidcServer(opts: MockOidcServerOptions): Promise<MockOidcServerHandle> {
  const { clientId, clientSecret } = opts;
  const tenantId = opts.tenantId ?? '00000000-0000-0000-0000-000000000000';

  // Sugeneruojam RS256 keypair'ą (testams — naujas kiekvienam serveriui)
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pubJwk = publicKey.export({ format: 'jwk' }) as { n: string; e: string; kty: string };
  const kid = createHash('sha256').update(pubJwk.n).digest('hex').slice(0, 16);

  // Code → scenario map
  const pendingCodes = new Map<string, QueuedAuth>();
  // Code → PKCE challenge (atminta iš /authorize, validuota /token)
  const pendingChallenges = new Map<string, { challenge: string; nonce: string }>();

  const server: Server = createServer(async (req, res) => {
    try {
      await handleRequest(req, res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'server_error', error_description: msg }));
    }
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  const issuerUrl = `http://127.0.0.1:${port}`;

  async function handleRequest(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);

    if (url.pathname === '/.well-known/openid-configuration') {
      return jsonResponse(res, 200, {
        issuer: issuerUrl,
        authorization_endpoint: `${issuerUrl}/oauth2/v2.0/authorize`,
        token_endpoint: `${issuerUrl}/oauth2/v2.0/token`,
        jwks_uri: `${issuerUrl}/oauth2/v2.0/keys`,
        userinfo_endpoint: `${issuerUrl}/oauth2/v2.0/userinfo`,
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
        scopes_supported: ['openid', 'email', 'profile'],
      });
    }

    if (url.pathname === '/oauth2/v2.0/keys') {
      return jsonResponse(res, 200, {
        keys: [{ ...pubJwk, kid, alg: 'RS256', use: 'sig' }],
      });
    }

    if (url.pathname === '/oauth2/v2.0/authorize' && req.method === 'GET') {
      // Bet kuris pending scenario — paimam pirmąjį
      const code = `mock-code-${randomBytes(16).toString('hex')}`;
      const state = url.searchParams.get('state') ?? '';
      const challenge = url.searchParams.get('code_challenge') ?? '';
      const nonce = url.searchParams.get('nonce') ?? '';
      const redirectUri = url.searchParams.get('redirect_uri') ?? '';

      // Šis serveris ne UI'jus — testas turi prieš /authorize call'ą iškvietęs
      // `queueLogin`. Naudojam FIFO: nuimame pirmą.
      const queue = (server as any).__queue as QueuedAuth[];
      const next = queue.shift();
      if (!next) {
        return jsonResponse(res, 400, { error: 'no_queued_login' });
      }
      pendingCodes.set(code, next);
      pendingChallenges.set(code, { challenge, nonce });

      // Redirect'as atgal į MDM callback'ą
      const redirect = new URL(redirectUri);
      redirect.searchParams.set('code', code);
      redirect.searchParams.set('state', state);
      res.writeHead(302, { Location: redirect.toString() });
      return res.end();
    }

    if (url.pathname === '/oauth2/v2.0/token' && req.method === 'POST') {
      const body = await readBody(req);
      const params = new URLSearchParams(body);
      const code = params.get('code') ?? '';
      const verifier = params.get('code_verifier') ?? '';
      const reqClientId = params.get('client_id') ?? '';
      const reqClientSecret = params.get('client_secret') ?? '';

      if (reqClientId !== clientId || reqClientSecret !== clientSecret) {
        return jsonResponse(res, 401, {
          error: 'invalid_client',
          error_description: 'client_id/secret neatitinka',
        });
      }

      const queued = pendingCodes.get(code);
      const challenge = pendingChallenges.get(code);
      if (!queued || !challenge) {
        return jsonResponse(res, 400, { error: 'invalid_grant', error_description: 'unknown code' });
      }
      pendingCodes.delete(code);
      pendingChallenges.delete(code);

      // PKCE check: S256(verifier) == challenge
      const expectedChallenge = createHash('sha256').update(verifier).digest().toString('base64url');
      if (expectedChallenge !== challenge.challenge) {
        return jsonResponse(res, 400, {
          error: 'invalid_grant',
          error_description: 'PKCE verifier neatitinka',
        });
      }

      const now = Math.floor(Date.now() / 1000);
      const claims: Record<string, unknown> = {
        iss: issuerUrl,
        sub: queued.scenario.oid ?? `sub-${randomBytes(8).toString('hex')}`,
        oid: queued.scenario.oid ?? `oid-${randomBytes(8).toString('hex')}`,
        aud: clientId,
        exp: now + 3600,
        iat: now,
        nbf: now - 5,
        tid: tenantId,
        email: queued.scenario.email,
        preferred_username: queued.scenario.email,
        name: queued.scenario.name ?? queued.scenario.email,
        groups: queued.scenario.groups ?? [],
        amr: queued.scenario.amr ?? ['pwd'],
        nonce: challenge.nonce,
      };

      const idToken = signJwt(claims, privateKey, kid);
      const accessToken = signJwt({ ...claims, scp: 'openid email profile' }, privateKey, kid);

      return jsonResponse(res, 200, {
        access_token: accessToken,
        id_token: idToken,
        token_type: 'Bearer',
        expires_in: 3600,
        scope: 'openid email profile',
      });
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'not_found', path: url.pathname }));
  }

  // FIFO queue talpinama tiesiai ant server objekto, kad uždarymas
  // savaime nubraukytų
  (server as any).__queue = [] as QueuedAuth[];

  function queueLogin(scenario: MockLoginScenario): { code: string } {
    const code = `pending-${randomBytes(8).toString('hex')}`;
    ((server as any).__queue as QueuedAuth[]).push({ scenario });
    return { code };
  }

  function stop(): Promise<void> {
    return new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }

  return {
    issuerUrl,
    port,
    queueLogin,
    stop,
    getPublicJwk: () => ({ ...pubJwk, kid }),
  };
}

function signJwt(claims: Record<string, unknown>, privateKey: any, kid: string): string {
  const header = { alg: 'RS256', kid, typ: 'JWT' };
  const enc = (obj: any) =>
    Buffer.from(JSON.stringify(obj)).toString('base64url').replace(/=+$/, '');
  const signingInput = `${enc(header)}.${enc(claims)}`;
  const signer = createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(privateKey).toString('base64url');
  return `${signingInput}.${signature}`;
}

function jsonResponse(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

async function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
