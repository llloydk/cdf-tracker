import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDecisionEmailCopy,
  buildEmailDeliveryPayload,
  sendDecisionEmailDetailed,
  sendOtpEmailDetailed,
  validateEmailAddress,
} from './emailService';

test('validateEmailAddress enforces format and blocks header injection characters', () => {
  assert.deepEqual(validateEmailAddress('  citizen@example.org '), {
    valid: true,
    normalized: 'citizen@example.org',
  });
  assert.equal(validateEmailAddress('').valid, false);
  assert.equal(validateEmailAddress('bad-email').valid, false);
  assert.equal(validateEmailAddress("victim@example.com\r\nBcc: evil@attacker.tld").valid, false);
  assert.equal(validateEmailAddress("victim@example.com\nSubject: Fake").valid, false);
});

test('buildEmailDeliveryPayload strips header control characters and bounds field lengths', () => {
  const payload = buildEmailDeliveryPayload({
    toEmail: 'admin@cdf.gov.zm',
    toName: "Officer\r\nName",
    subject: "Approval\nNotice",
    message: "Line 1\u0000Line 2",
  });
  assert.equal(payload.toName, 'Officer Name');
  assert.equal(payload.subject, 'Approval Notice');
  assert.equal(payload.message, 'Line 1Line 2');
});

test('buildDecisionEmailCopy generates structured decision details for approved requests', () => {
  const copy = buildDecisionEmailCopy({
    toName: 'Mutinta Banda',
    refId: 'REQ-42',
    itemLabel: 'Kabwe Borehole Network',
    status: 'Approved',
    kind: 'request',
    pipelineStage: 'CDFC & Field Approval',
    nextStage: 'PLGO Ratification & Procurement',
    nextAdminTab: 'WDC & Appraisals',
    isIntakeDecision: true,
    adminNote: 'Prioritized in Q3 ward allocation.',
  });
  assert.match(copy.headline, /APPROVED/);
  assert.match(copy.fullMessage, /Mutinta Banda/);
  assert.match(copy.fullMessage, /WDC & Appraisals/);
  assert.match(copy.fullMessage, /Prioritized in Q3 ward allocation\./);
});

test('detailed email helpers surface structured failure on invalid address without throwing', async () => {
  const otpRes = await sendOtpEmailDetailed({
    toEmail: 'not-an-email',
    toName: 'Test',
    otp: '123456',
    purpose: 'Citizen Login',
  });
  assert.equal(otpRes.ok, false);
  assert.equal(otpRes.provider, 'none');
  assert.ok(otpRes.error);

  const decRes = await sendDecisionEmailDetailed({
    toEmail: "bad\r\n@example.com",
    toName: 'Test',
    refId: 'APP-1',
    itemLabel: 'Bursary',
    status: 'Approved',
    kind: 'application',
  });
  assert.equal(decRes.ok, false);
  assert.equal(decRes.provider, 'none');
});
