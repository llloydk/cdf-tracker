import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  decryptAesGcm,
  encryptAesGcm,
  EncryptedAuthVault,
  findAuthorizedConstituencyOtpAccount,
  getEffectiveEnvAllowlist,
  hashPasswordScrypt,
  LoginLockoutTracker,
  maskEmail,
  maskWalletOrPhone,
  normalizeConstituencyKeyServer,
  OtpChallengeManager,
  parseEnvConstituencyAllowlist,
  sanitizeAllowlistToken,
  serializeAllowlistForRender,
  SessionTokenManager,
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
});
