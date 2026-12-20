import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ActivationTokenManager,
  AdminLoginChallengeManager,
  computeRenderCredentialFingerprint,
  decryptAesGcm,
  diagnoseConstituencyOtpAccount,
  encryptAesGcm,
  EncryptedAuthVault,
  evaluateAdminSessionStatus,
  evaluateRenderAdminSession,
  findAuthorizedConstituencyOtpAccount,
  findRenderAdminByCredentials,
  getEffectiveEnvAllowlist,
  hashPasswordScrypt,
  loadRenderAdminAccounts,
  LoginLockoutTracker,
  maskEmail,
  maskWalletOrPhone,
  normalizeConstituencyKeyServer,
  OtpChallengeManager,
  parseEnvConstituencyAllowlist,
  sanitizeAllowlistToken,
  serializeAllowlistForRender,
  SessionTokenManager,
  toPublicRenderDirectoryEntry,
  verifyPasswordScrypt,
  verifySecretConstantTime,
} from '../server/security';

describe('server security cryptography & vault', () => {
  it('hashes passwords with unique salted scrypt digests and rejects wrong passwords', async () => {
    const h1 = await hashPasswordScrypt('StrongPass#2026');
    const h2 = await hashPasswordScrypt('StrongPass#2026');
    assert.ok(h1.startsWith('scrypt$16384$8$1$'));
    assert.notEqual(h1, h2, 'each password hash must use a fresh random salt');
    assert.equal(await verifyPasswordScrypt('StrongPass#2026', h1), true);
    assert.equal(await verifyPasswordScrypt('WrongPass#2026', h1), false);
    assert.equal(await verifyPasswordScrypt('StrongPass#2026', 'tampered'), false);
  });

  it('performs constant-time secret comparison safely across lengths', () => {
    assert.equal(verifySecretConstantTime('top-secret-key', 'top-secret-key'), true);
    assert.equal(verifySecretConstantTime('top-secret-ke', 'top-secret-key'), false);
    assert.equal(verifySecretConstantTime('', 'top-secret-key'), false);
  });

  it('encrypts and decrypts with AES-256-GCM using unique IVs and detects tampering', () => {
    const key = crypto.randomBytes(32);
    const enc1 = encryptAesGcm('NRC:234561/10/1', key);
    const enc2 = encryptAesGcm('NRC:234561/10/1', key);
    assert.notEqual(enc1, enc2, 'IV must be unique per encryption');
    assert.equal(decryptAesGcm(enc1, key), 'NRC:234561/10/1');

    const parts = enc1.split(':');
    const tamperedCipher = parts[3].slice(0, -2) + (parts[3].endsWith('00') ? 'ff' : '00');
    assert.throws(() => decryptAesGcm(`${parts[0]}:${parts[1]}:${parts[2]}:${tamperedCipher}`, key));
    assert.throws(() => decryptAesGcm(enc1, crypto.randomBytes(32)));
  });

  it('issues, verifies, rejects tampered, and revokes HMAC-SHA256 session tokens', () => {
    const mgr = new SessionTokenManager('test-session-secret-key-at-least-32-chars');
    const { token, payload } = mgr.issue({
      sub: 'officer_zm',
      role: 'Admin',
      name: 'System Admin',
    }, 60);

    const verified = mgr.verify(token);
    assert.ok(verified);
    assert.equal(verified?.sub, payload.sub);
    assert.equal(verified?.role, 'Admin');

    const [h, p, s] = token.split('.');
    const forgedPayload = Buffer.from(JSON.stringify({ ...payload, role: 'Admin', sub: 'hacker' })).toString('base64url');
    assert.equal(mgr.verify(`${h}.${forgedPayload}.${s}`), null);

    assert.equal(mgr.revoke(token), true);
    assert.equal(mgr.verify(token), null);
  });

  it('generates CSPRNG OTPs, enforces single-use, and locks out after 5 wrong tries', () => {
    const otpMgr = new OtpChallengeManager();
    const issued = otpMgr.issue('user@example.zm', 'login', { cooldownMs: 0 });
    assert.equal(issued.ok, true);
    if (!issued.ok) return;
    assert.match(issued.code, /^\d{6}$/);

    const wrong = issued.code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      const res = otpMgr.verify('user@example.zm', 'login', wrong);
      assert.equal(res.ok, false);
      if (i === 4) {
        assert.equal(res.locked, true);
      }
    }
    assert.equal(otpMgr.verify('user@example.zm', 'login', issued.code).ok, false);

    const fresh = otpMgr.issue('second@example.zm', 'login', { cooldownMs: 0 });
    assert.equal(fresh.ok, true);
    if (!fresh.ok) return;
    assert.equal(otpMgr.verify('second@example.zm', 'login', fresh.code).ok, true);
    assert.equal(otpMgr.verify('second@example.zm', 'login', fresh.code).ok, false);
  });

  it('locks accounts after repeated failed login attempts and clears on reset', () => {
    const tracker = new LoginLockoutTracker(3, 60_000, 60_000);
    assert.equal(tracker.checkLocked('officer').locked, false);
    assert.equal(tracker.recordFailure('officer').locked, false);
    assert.equal(tracker.recordFailure('officer').locked, false);
    assert.equal(tracker.recordFailure('officer').locked, true);
    assert.equal(tracker.checkLocked('officer').locked, true);
    tracker.reset('officer');
    assert.equal(tracker.checkLocked('officer').locked, false);
  });

  it('persists auth vault encrypted at rest so plaintext credentials never hit disk', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cdf-vault-test-'));
    try {
      const key = crypto.randomBytes(32);
      const vault = new EncryptedAuthVault({ vaultDir: tmpDir, encryptionKey: key });
      const data = vault.read();
      data.citizenAccounts['mary@example.zm'] = {
        email: 'mary@example.zm',
        name: 'Mary Phiri',
        username: 'mary',
        passwordHash: await hashPasswordScrypt('MySecret!99'),
        walletEnc: vault.encryptSensitiveField('0977123456'),
        plan: 'monthly',
        amount: 50,
        verified: true,
        premium: false,
        createdAt: new Date().toISOString(),
        watchlistConstituencies: ['Kabwata'],
        watchlistProjectIds: ['P001'],
      };
      vault.write(data);

      const rawOnDisk = fs.readFileSync(vault.getVaultFilePath(), 'utf8');
      assert.equal(rawOnDisk.includes('0977123456'), false, 'wallet must be encrypted on disk');
      assert.equal(rawOnDisk.includes('mary@example.zm'), false, 'vault JSON must be encrypted at rest');
      assert.equal(rawOnDisk.includes('MySecret!99'), false, 'plaintext password must never be stored');

      const reloaded = vault.read();
      const pub = vault.toPublicCitizen(reloaded.citizenAccounts['mary@example.zm']);
      assert.equal(pub.email, 'mary@example.zm');
      assert.equal(pub.walletMasked, '******3456');
      assert.equal((pub as any).passwordHash, undefined);
      assert.equal(maskEmail('kabandal386@gmail.com'), 'ka***@gmail.com');
      assert.equal(maskWalletOrPhone('0977123456'), '******3456');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('allows constituency OTP strictly for enabled, matching email and constituency pairs', async () => {
    const pwHash = await hashPasswordScrypt('OfficerPass#2026');
    const vaultData = {
      version: 1,
      updatedAt: new Date().toISOString(),
      citizenAccounts: {},
      adminAccounts: [
        {
          username: 'kabwata.admin',
          displayUsername: 'kabwata.admin',
          name: 'Kabwata Officer',
          role: 'Constituency Admin' as const,
          constituency: 'Kabwata',
          email: 'officer@kabwata.gov.zm',
          otpEnabled: true,
          disabled: false,
          tokenVersion: 3,
          passwordHash: pwHash,
          createdAt: new Date().toISOString(),
        },
        {
          username: 'munali.admin',
          displayUsername: 'munali.admin',
          name: 'Munali Officer',
          role: 'Constituency Admin' as const,
          constituency: 'Munali',
          email: 'officer@munali.gov.zm',
          otpEnabled: false,
          disabled: false,
          tokenVersion: 1,
          passwordHash: pwHash,
          createdAt: new Date().toISOString(),
        },
        {
          username: 'chawama.disabled',
          displayUsername: 'chawama.disabled',
          name: 'Chawama Officer',
          role: 'Constituency Admin' as const,
          constituency: 'Chawama',
          email: 'old@chawama.gov.zm',
          otpEnabled: true,
          disabled: true,
          tokenVersion: 2,
          passwordHash: pwHash,
          createdAt: new Date().toISOString(),
        },
      ],
    };

    assert.equal(normalizeConstituencyKeyServer('Kabwata Constituency'), 'kabwata');

    const okMatch = findAuthorizedConstituencyOtpAccount(
      vaultData,
      'OFFICER@kabwata.gov.zm',
      'Kabwata Constituency',
      ''
    );
    assert.ok(okMatch);
    assert.equal(okMatch?.source, 'vault');
    assert.equal(okMatch?.constituency, 'Kabwata');
    assert.equal(okMatch?.tokenVersion, 3);

    // Random email blocked
    assert.equal(findAuthorizedConstituencyOtpAccount(vaultData, 'stranger@gmail.com', 'Kabwata', ''), null);
    // Right email, wrong constituency blocked
    assert.equal(findAuthorizedConstituencyOtpAccount(vaultData, 'officer@kabwata.gov.zm', 'Munali', ''), null);
    // otpEnabled: false blocked
    assert.equal(findAuthorizedConstituencyOtpAccount(vaultData, 'officer@munali.gov.zm', 'Munali', ''), null);
    // Disabled account blocked
    assert.equal(findAuthorizedConstituencyOtpAccount(vaultData, 'old@chawama.gov.zm', 'Chawama', ''), null);

    // Optional server env allowlist works cleanly for matching pair only
    const envRaw = 'Matero:lead@matero.gov.zm, Lusaka Central : central@council.gov.zm';
    assert.equal(parseEnvConstituencyAllowlist(envRaw).length, 2);
    const envMatch = findAuthorizedConstituencyOtpAccount(vaultData, 'lead@matero.gov.zm', 'Matero', envRaw);
    assert.ok(envMatch);
    assert.equal(envMatch?.source, 'env');
    assert.equal(findAuthorizedConstituencyOtpAccount(vaultData, 'lead@matero.gov.zm', 'Kabwata', envRaw), null);

    // OTP invalidation cancels pending codes immediately
    const otpMgr = new OtpChallengeManager();
    const pending = otpMgr.issue('officer@kabwata.gov.zm', 'constituency-admin-login', { cooldownMs: 0 });
    assert.equal(pending.ok, true);
    if (!pending.ok) return;
    otpMgr.invalidate('officer@kabwata.gov.zm', 'constituency-admin-login');
    assert.equal(otpMgr.verify('officer@kabwata.gov.zm', 'constituency-admin-login', pending.code).ok, false);
  });

  it('applies allowlist overrides immediately and serializes clean Render values', () => {
    const baseEnv = 'Kabwata:old@example.com,Munali:munali@example.com,Chawama:chawama@example.com';
    const vaultData = {
      version: 1,
      updatedAt: new Date().toISOString(),
      citizenAccounts: {},
      adminAccounts: [
        {
          username: 'matero.admin',
          displayUsername: 'matero.admin',
          name: 'Matero Officer',
          role: 'Constituency Admin' as const,
          constituency: 'Matero',
          email: 'lead@matero.gov.zm',
          otpEnabled: true,
          disabled: false,
          tokenVersion: 1,
          passwordHash: 'scrypt$16384$8$1$00$00',
          createdAt: new Date().toISOString(),
        },
      ],
      envAllowlistOverrides: {
        kabwata: {
          constituency: 'Kabwata',
          email: 'new@kabwata.gov.zm',
          otpEnabled: true,
          disabled: false,
          tokenVersion: 2,
          updatedAt: new Date().toISOString(),
        },
        munali: {
          constituency: 'Munali',
          email: 'munali@example.com',
          otpEnabled: false,
          disabled: true,
          removed: true,
          tokenVersion: 3,
          updatedAt: new Date().toISOString(),
        },
      },
    };

    const effective = getEffectiveEnvAllowlist(vaultData, baseEnv);
    assert.equal(effective.length, 2);
    assert.equal(findAuthorizedConstituencyOtpAccount(vaultData, 'old@example.com', 'Kabwata', baseEnv), null);
    const updatedMatch = findAuthorizedConstituencyOtpAccount(vaultData, 'new@kabwata.gov.zm', 'Kabwata', baseEnv);
    assert.ok(updatedMatch);
    assert.equal(updatedMatch?.tokenVersion, 2);
    assert.equal(findAuthorizedConstituencyOtpAccount(vaultData, 'munali@example.com', 'Munali', baseEnv), null);

    assert.equal(sanitizeAllowlistToken('Bad,Name:Inject\nLine'), 'Bad Name Inject Line');
    const serialized = serializeAllowlistForRender(vaultData, baseEnv);
    assert.ok(serialized.includes('Kabwata:new@kabwata.gov.zm'));
    assert.ok(serialized.includes('Chawama:chawama@example.com'));
    assert.ok(serialized.includes('Matero:lead@matero.gov.zm'));
    assert.equal(serialized.includes('old@example.com'), false);
    assert.equal(serialized.includes('munali@example.com'), false);
  });

  it('diagnoses constituency OTP and first-time activation statuses accurately', async () => {
    const pwHash = await hashPasswordScrypt('OfficerPass#2026');
    const baseEnv = 'Matero:lead@matero.gov.zm,Kanyama:old@kanyama.gov.zm,Mandevu:mandevu@council.gov.zm';
    const vaultData = {
      version: 1,
      updatedAt: new Date().toISOString(),
      citizenAccounts: {},
      adminAccounts: [
        {
          username: 'kabwata.admin',
          displayUsername: 'kabwata.admin',
          name: 'Kabwata Officer',
          role: 'Constituency Admin' as const,
          constituency: 'Kabwata',
          email: 'officer@kabwata.gov.zm',
          otpEnabled: true,
          disabled: false,
          tokenVersion: 1,
          passwordHash: pwHash,
          createdAt: new Date().toISOString(),
        },
        {
          username: 'munali.admin',
          displayUsername: 'munali.admin',
          name: 'Munali Officer',
          role: 'Constituency Admin' as const,
          constituency: 'Munali',
          email: 'officer@munali.gov.zm',
          otpEnabled: false,
          disabled: false,
          tokenVersion: 1,
          passwordHash: pwHash,
          createdAt: new Date().toISOString(),
        },
        {
          username: 'chawama.admin',
          displayUsername: 'chawama.admin',
          name: 'Chawama Officer',
          role: 'Constituency Admin' as const,
          constituency: 'Chawama',
          email: 'old@chawama.gov.zm',
          otpEnabled: true,
          disabled: true,
          tokenVersion: 2,
          passwordHash: pwHash,
          createdAt: new Date().toISOString(),
        },
      ],
      envAllowlistOverrides: {
        kanyama: {
          constituency: 'Kanyama',
          email: 'old@kanyama.gov.zm',
          otpEnabled: true,
          disabled: true,
          tokenVersion: 2,
          updatedAt: new Date().toISOString(),
        },
        mandevu: {
          constituency: 'Mandevu',
          email: 'mandevu@council.gov.zm',
          otpEnabled: false,
          disabled: false,
          tokenVersion: 2,
          updatedAt: new Date().toISOString(),
        },
      },
    };

    const okVault = diagnoseConstituencyOtpAccount(vaultData, 'officer@kabwata.gov.zm', 'Kabwata', baseEnv);
    assert.equal(okVault.status, 'authorized');
    const okEnv = diagnoseConstituencyOtpAccount(vaultData, 'lead@matero.gov.zm', 'Matero', baseEnv);
    assert.equal(okEnv.status, 'authorized');

    assert.equal(diagnoseConstituencyOtpAccount(vaultData, 'old@chawama.gov.zm', 'Chawama', baseEnv).status, 'disabled');
    assert.equal(diagnoseConstituencyOtpAccount(vaultData, 'old@kanyama.gov.zm', 'Kanyama', baseEnv).status, 'disabled');

    assert.equal(diagnoseConstituencyOtpAccount(vaultData, 'officer@munali.gov.zm', 'Munali', baseEnv).status, 'otp_disabled');
    assert.equal(diagnoseConstituencyOtpAccount(vaultData, 'mandevu@council.gov.zm', 'Mandevu', baseEnv).status, 'otp_disabled');

    assert.equal(diagnoseConstituencyOtpAccount(vaultData, 'stranger@gmail.com', 'Kabwata', baseEnv).status, 'not_authorized');
    assert.equal(diagnoseConstituencyOtpAccount(vaultData, 'officer@kabwata.gov.zm', 'Munali', baseEnv).status, 'not_authorized');
  });

  it('evaluates live admin session revocation codes for vault and env accounts', async () => {
    const pwHash = await hashPasswordScrypt('OfficerPass#2026');
    const baseEnv = 'Matero:lead@matero.gov.zm,Kanyama:kanyama@gov.zm,Lusaka Central:central@gov.zm';
    const tokenMgr = new SessionTokenManager('test-session-secret-key-at-least-32-chars');
    const vaultData = {
      version: 1,
      updatedAt: new Date().toISOString(),
      citizenAccounts: {},
      adminAccounts: [
        {
          username: 'kabwata.admin',
          displayUsername: 'kabwata.admin',
          name: 'Kabwata Officer',
          role: 'Constituency Admin' as const,
          constituency: 'Kabwata',
          email: 'officer@kabwata.gov.zm',
          otpEnabled: true,
          disabled: false,
          tokenVersion: 2,
          passwordHash: pwHash,
          createdAt: new Date().toISOString(),
        },
        {
          username: 'chawama.admin',
          displayUsername: 'chawama.admin',
          name: 'Chawama Officer',
          role: 'Constituency Admin' as const,
          constituency: 'Chawama',
          email: 'chawama@gov.zm',
          otpEnabled: true,
          disabled: true,
          tokenVersion: 1,
          passwordHash: pwHash,
          createdAt: new Date().toISOString(),
        },
      ],
      envAllowlistOverrides: {
        kanyama: {
          constituency: 'Kanyama',
          email: 'kanyama@gov.zm',
          otpEnabled: false,
          disabled: true,
          removed: true,
          tokenVersion: 3,
          updatedAt: new Date().toISOString(),
        },
        'lusaka central': {
          constituency: 'Lusaka Central',
          email: 'central@gov.zm',
          otpEnabled: true,
          disabled: false,
          tokenVersion: 2,
          updatedAt: new Date().toISOString(),
        },
      },
    };

    const envConfig = { envPasscode: '', envUsername: 'admin', envAllowlistRaw: baseEnv };

    // Valid vault session
    const validVault = tokenMgr.issue({
      sub: 'kabwata.admin',
      role: 'Constituency Admin',
      name: 'Kabwata Officer',
      constituency: 'Kabwata',
      tokenVersion: 2,
    }).payload;
    assert.deepEqual(evaluateAdminSessionStatus(validVault, vaultData, envConfig), { active: true });

    // Vault password/version changed
    const staleVaultVer = tokenMgr.issue({
      sub: 'kabwata.admin',
      role: 'Constituency Admin',
      name: 'Kabwata Officer',
      constituency: 'Kabwata',
      tokenVersion: 1,
    }).payload;
    const staleVaultRes = evaluateAdminSessionStatus(staleVaultVer, vaultData, envConfig);
    assert.equal(staleVaultRes.active, false);
    if (!staleVaultRes.active) assert.equal(staleVaultRes.code, 'CREDENTIALS_CHANGED');

    // Vault constituency reassigned
    const movedConst = tokenMgr.issue({
      sub: 'kabwata.admin',
      role: 'Constituency Admin',
      name: 'Kabwata Officer',
      constituency: 'Munali',
      tokenVersion: 2,
    }).payload;
    const movedRes = evaluateAdminSessionStatus(movedConst, vaultData, envConfig);
    assert.equal(movedRes.active, false);
    if (!movedRes.active) assert.equal(movedRes.code, 'CREDENTIALS_CHANGED');

    // Vault account disabled
    const disabledVault = tokenMgr.issue({
      sub: 'chawama.admin',
      role: 'Constituency Admin',
      name: 'Chawama Officer',
      constituency: 'Chawama',
      tokenVersion: 1,
    }).payload;
    const disabledRes = evaluateAdminSessionStatus(disabledVault, vaultData, envConfig);
    assert.equal(disabledRes.active, false);
    if (!disabledRes.active) assert.equal(disabledRes.code, 'ACCOUNT_DISABLED');

    // Deleted vault account
    const deletedVault = tokenMgr.issue({
      sub: 'ghost.admin',
      role: 'Officer',
      name: 'Ghost Officer',
      tokenVersion: 1,
    }).payload;
    const deletedRes = evaluateAdminSessionStatus(deletedVault, vaultData, envConfig);
    assert.equal(deletedRes.active, false);
    if (!deletedRes.active) assert.equal(deletedRes.code, 'ACCOUNT_REMOVED');

    // Valid env session
    const validEnv = tokenMgr.issue({
      sub: 'lead@matero.gov.zm',
      role: 'Constituency Admin',
      name: 'Matero Local Admin',
      email: 'lead@matero.gov.zm',
      constituency: 'Matero',
      tokenVersion: 1,
    }).payload;
    assert.deepEqual(evaluateAdminSessionStatus(validEnv, vaultData, envConfig), { active: true });

    // Removed env session via override
    const removedEnv = tokenMgr.issue({
      sub: 'kanyama@gov.zm',
      role: 'Constituency Admin',
      name: 'Kanyama Local Admin',
      email: 'kanyama@gov.zm',
      constituency: 'Kanyama',
      tokenVersion: 1,
    }).payload;
    const removedEnvRes = evaluateAdminSessionStatus(removedEnv, vaultData, envConfig);
    assert.equal(removedEnvRes.active, false);
    if (!removedEnvRes.active) assert.equal(removedEnvRes.code, 'ACCOUNT_REMOVED');

    // Env session version mismatch
    const changedEnv = tokenMgr.issue({
      sub: 'central@gov.zm',
      role: 'Constituency Admin',
      name: 'Lusaka Central Local Admin',
      email: 'central@gov.zm',
      constituency: 'Lusaka Central',
      tokenVersion: 1,
    }).payload;
    const changedEnvRes = evaluateAdminSessionStatus(changedEnv, vaultData, envConfig);
    assert.equal(changedEnvRes.active, false);
    if (!changedEnvRes.active) assert.equal(changedEnvRes.code, 'CREDENTIALS_CHANGED');
  });

  it('issues single-use activation tokens that stay retryable until consumed and reject tampering or wrong typ', () => {
    const actMgr = new ActivationTokenManager('test-activation-secret-key-at-least-32-chars');
    const { token, expiresInSeconds } = actMgr.issue(
      {
        email: 'Officer@Kabwata.Gov.ZM',
        constituency: 'Kabwata',
        source: 'env',
        name: 'Kabwata Local Admin',
      },
      60
    );
    assert.equal(expiresInSeconds, 60);

    // Retryable verify before markConsumed (so form validation typos don't burn the token)
    const v1 = actMgr.verify(token);
    const v2 = actMgr.verify(token);
    assert.ok(v1);
    assert.ok(v2);
    assert.equal(v1?.email, 'officer@kabwata.gov.zm');
    assert.equal(v1?.constituency, 'Kabwata');

    // Tampered token rejected
    const [h, p, s] = token.split('.');
    const forgedPayload = Buffer.from(JSON.stringify({ ...v1, email: 'attacker@evil.com' })).toString('base64url');
    assert.equal(actMgr.verify(`${h}.${forgedPayload}.${s}`), null);

    // Wrong header typ/session token rejected
    const sessionMgr = new SessionTokenManager('test-activation-secret-key-at-least-32-chars');
    const sessionTok = sessionMgr.issue({ sub: 'admin', role: 'Admin', name: 'Admin' }, 60).token;
    assert.equal(actMgr.verify(sessionTok), null);

    // Mark consumed then reject replay
    if (v1) actMgr.markConsumed(v1);
    assert.equal(actMgr.verify(token), null);
    assert.equal(actMgr.consume(token), null);

    // Expired token rejected immediately
    const expired = actMgr.issue(
      { email: 'late@kabwata.gov.zm', constituency: 'Kabwata', source: 'vault' },
      -1
    );
    assert.equal(actMgr.verify(expired.token), null);
  });

  it('loads Render-only National and Constituency admin accounts and keeps legacy allowlist rows read-only', () => {
    const accounts = loadRenderAdminAccounts({
      adminUsername: 'nat.admin',
      adminPasscode: 'NatPass:2026!',
      adminEmail: 'National@CDF.gov.zm',
      adminName: 'Lead National Admin',
      constituencyAccountsRaw: [
        'Kabwata:kabwata.lead:lead@kabwata.gov.zm:Pass:With:Colons#1',
        'Munali:munali.lead:bad-email:MunaliPass#2',
        'Chawama:chawama.lead:chawama@gov.zm:',
      ].join('\n'),
      constituencyAllowlistRaw: 'Kabwata:lead@kabwata.gov.zm,Matero:matero@gov.zm',
    });

    assert.equal(accounts.length, 5);
    const nat = accounts.find((a) => a.role === 'Admin');
    assert.ok(nat);
    assert.equal(nat?.username, 'nat.admin');
    assert.equal(nat?.email, 'national@cdf.gov.zm');
    assert.equal(nat?.password, 'NatPass:2026!');
    assert.equal(nat?.status, 'ready');

    const kabwata = accounts.find((a) => a.constituencyKey === 'kabwata');
    assert.ok(kabwata);
    assert.equal(kabwata?.password, 'Pass:With:Colons#1', 'passwords containing colons must be preserved');
    assert.equal(kabwata?.status, 'ready');

    const munali = accounts.find((a) => a.constituencyKey === 'munali');
    assert.equal(munali?.status, 'needs_email');

    const chawama = accounts.find((a) => a.constituencyKey === 'chawama');
    assert.equal(chawama?.status, 'needs_password');

    const matero = accounts.find((a) => a.constituencyKey === 'matero');
    assert.equal(matero?.status, 'needs_password');

    // Directory projection must never expose passwords
    const pub = toPublicRenderDirectoryEntry(kabwata!);
    assert.equal((pub as any).password, undefined);
    assert.equal(pub.username, 'kabwata.lead');
    assert.equal(pub.email, 'lead@kabwata.gov.zm');
    assert.equal(pub.status, 'ready');
    assert.equal(pub.source, 'render');
  });

  it('validates preloaded Render admin credentials by role, constituency, and email or username', () => {
    const accounts = loadRenderAdminAccounts({
      adminUsername: 'nat.admin',
      adminPasscode: 'NatPass#2026',
      adminEmail: 'national@cdf.gov.zm',
      constituencyAccountsRaw:
        'Kabwata:kabwata.lead:lead@kabwata.gov.zm:KabPass#2026,Munali:munali.lead:invalid:MunPass#2026',
      constituencyAllowlistRaw: 'Matero:matero@gov.zm',
    });

    // National Admin by username or email
    assert.equal(findRenderAdminByCredentials(accounts, 'Admin', 'NAT.ADMIN', 'NatPass#2026').ok, true);
    assert.equal(findRenderAdminByCredentials(accounts, 'Admin', 'national@cdf.gov.zm', 'NatPass#2026').ok, true);
    assert.equal(findRenderAdminByCredentials(accounts, 'Admin', 'nat.admin', 'WrongPass').ok, false);

    // Constituency Admin requires matching constituency
    const kabOk = findRenderAdminByCredentials(accounts, 'Constituency Admin', 'lead@kabwata.gov.zm', 'KabPass#2026', 'Kabwata Constituency');
    assert.equal(kabOk.ok, true);
    const wrongConst = findRenderAdminByCredentials(accounts, 'Constituency Admin', 'lead@kabwata.gov.zm', 'KabPass#2026', 'Munali');
    assert.equal(wrongConst.ok, false);

    // Missing email or password return NOT_READY internally with uniform generic message
    const missingEmail = findRenderAdminByCredentials(accounts, 'Constituency Admin', 'munali.lead', 'MunPass#2026', 'Munali');
    assert.equal(missingEmail.ok, false);
    if (!missingEmail.ok) {
      assert.equal(missingEmail.code, 'NOT_READY');
      assert.equal(missingEmail.error, 'Invalid credentials.');
    }

    const missingPw = findRenderAdminByCredentials(accounts, 'Constituency Admin', 'matero@gov.zm', 'Anything', 'Matero');
    assert.equal(missingPw.ok, false);
    if (!missingPw.ok) {
      assert.equal(missingPw.code, 'NOT_READY');
      assert.equal(missingPw.error, 'Invalid credentials.');
    }

    // Outer quotes around Render env values are stripped safely
    const quoted = loadRenderAdminAccounts({
      adminUsername: '"nat.admin"',
      adminPasscode: '"QuotedPass#1"',
      adminEmail: '"nat@cdf.gov.zm"',
      constituencyAccountsRaw: '"Kabwata:kab.admin:kab@gov.zm:KabPass#9"',
    });
    assert.equal(findRenderAdminByCredentials(quoted, 'Admin', 'nat.admin', 'QuotedPass#1').ok, true);
    assert.equal(findRenderAdminByCredentials(quoted, 'Constituency Admin', 'kab.admin', 'KabPass#9', 'Kabwata').ok, true);
  });

  it('revokes Render admin sessions immediately when removed, disabled, or password/email changes', () => {
    const tokenMgr = new SessionTokenManager('test-render-session-secret-32-chars-min');
    const initial = loadRenderAdminAccounts({
      adminUsername: 'nat.admin',
      adminPasscode: 'NatPass#1',
      adminEmail: 'nat@cdf.gov.zm',
      constituencyAccountsRaw: 'Kabwata:kabwata.lead:lead@kabwata.gov.zm:KabPass#1',
    });
    const kab = initial.find((a) => a.constituencyKey === 'kabwata')!;
    const fp = computeRenderCredentialFingerprint(kab);
    const session = tokenMgr.issue({
      sub: kab.username,
      role: 'Constituency Admin',
      name: kab.name,
      email: kab.email,
      constituency: kab.constituency,
      credFingerprint: fp,
    }).payload;

    assert.deepEqual(evaluateRenderAdminSession(session, initial), { active: true });

    // Password changed in Render
    const changedPw = loadRenderAdminAccounts({
      adminUsername: 'nat.admin',
      adminPasscode: 'NatPass#1',
      adminEmail: 'nat@cdf.gov.zm',
      constituencyAccountsRaw: 'Kabwata:kabwata.lead:lead@kabwata.gov.zm:KabPass#2',
    });
    const resPw = evaluateRenderAdminSession(session, changedPw);
    assert.equal(resPw.active, false);
    if (!resPw.active) assert.equal(resPw.code, 'CREDENTIALS_CHANGED');

    // Removed from Render
    const removed = loadRenderAdminAccounts({
      adminUsername: 'nat.admin',
      adminPasscode: 'NatPass#1',
      adminEmail: 'nat@cdf.gov.zm',
      constituencyAccountsRaw: '',
    });
    const resRemoved = evaluateRenderAdminSession(session, removed);
    assert.equal(resRemoved.active, false);
    if (!resRemoved.active) assert.equal(resRemoved.code, 'ACCOUNT_REMOVED');

    // Missing email in Render
    const missingEmail = loadRenderAdminAccounts({
      adminUsername: 'nat.admin',
      adminPasscode: 'NatPass#1',
      adminEmail: 'nat@cdf.gov.zm',
      constituencyAccountsRaw: 'Kabwata:kabwata.lead:not-an-email:KabPass#1',
    });
    const resDisabled = evaluateRenderAdminSession(session, missingEmail);
    assert.equal(resDisabled.active, false);
    if (!resDisabled.active) assert.equal(resDisabled.code, 'ACCOUNT_DISABLED');
  });

  it('issues retryable single-use AdminLoginChallengeManager MFA tokens and rejects tampering or wrong typ', () => {
    const mfa = new AdminLoginChallengeManager('test-mfa-secret-key-at-least-32-chars');
    const { token, expiresInSeconds } = mfa.issue(
      {
        role: 'Constituency Admin',
        username: 'kabwata.lead',
        name: 'Kabwata Admin',
        email: 'Lead@Kabwata.Gov.ZM',
        constituency: 'Kabwata',
        credFingerprint: 'fp_123456',
      },
      60
    );
    assert.equal(expiresInSeconds, 60);

    const v1 = mfa.verify(token);
    const v2 = mfa.verify(token);
    assert.ok(v1);
    assert.ok(v2);
    assert.equal(v1?.email, 'lead@kabwata.gov.zm');
    assert.equal(v1?.purpose, 'admin-2fa');

    // Tampered payload rejected
    const [h, , s] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...v1, role: 'Admin' })).toString('base64url');
    assert.equal(mfa.verify(`${h}.${forged}.${s}`), null);

    // Session token rejected
    const sess = new SessionTokenManager('test-mfa-secret-key-at-least-32-chars');
    const sessTok = sess.issue({ sub: 'nat', role: 'Admin', name: 'Nat' }, 60).token;
    assert.equal(mfa.verify(sessTok), null);

    // Consumed token rejected
    mfa.markConsumed(v1!);
    assert.equal(mfa.verify(token), null);

    // Expired token rejected
    const expTok = mfa.issue(
      {
        role: 'Admin',
        username: 'nat.admin',
        name: 'Nat',
        email: 'nat@cdf.gov.zm',
        credFingerprint: 'fp_nat',
      },
      -1
    ).token;
    assert.equal(mfa.verify(expTok), null);
  });
});
