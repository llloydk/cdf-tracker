import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FREE_ZAMBIA_PAYMENT_GATEWAYS,
  detectZambianNetwork,
  getProviderLabel,
  normalizeZambianPhone,
  resolveServerPlanAmountZmw,
  validatePaymentInitiationInput,
} from './paymentGateway';

test('FREE_ZAMBIA_PAYMENT_GATEWAYS includes verified K0/month Zambia gateways', () => {
  const ids = FREE_ZAMBIA_PAYMENT_GATEWAYS.map((g) => g.id);
  assert.deepEqual(ids, ['lenco', 'flutterwave', 'lipila', 'mtn_momo']);
  FREE_ZAMBIA_PAYMENT_GATEWAYS.forEach((gateway) => {
    assert.equal(gateway.monthlyFee, 'K0 / month');
    assert.ok(gateway.envVars.length > 0);
    assert.ok(gateway.supportedChannels.length > 0);
  });
});

test('normalizeZambianPhone and detectZambianNetwork handle local and +260 formats', () => {
  const mtn = normalizeZambianPhone('+260 96-123-4567');
  assert.equal(mtn.valid, true);
  assert.equal(mtn.local, '0961234567');
  assert.equal(mtn.e164, '260961234567');
  assert.equal(detectZambianNetwork('0961234567'), 'MTN');
  assert.equal(detectZambianNetwork('0761234567'), 'MTN');

  const airtel = normalizeZambianPhone('0971234567');
  assert.equal(airtel.valid, true);
  assert.equal(detectZambianNetwork(airtel.local), 'Airtel');

  const zamtel = normalizeZambianPhone('260951234567');
  assert.equal(zamtel.valid, true);
  assert.equal(detectZambianNetwork(zamtel.local), 'Zamtel');

  const invalid = normalizeZambianPhone('12345');
  assert.equal(invalid.valid, false);
});

test('resolveServerPlanAmountZmw enforces authoritative plan pricing', () => {
  assert.equal(resolveServerPlanAmountZmw('monthly'), 50);
  assert.equal(resolveServerPlanAmountZmw('yearly'), 500);
  assert.equal(resolveServerPlanAmountZmw('0'), null);
  assert.equal(resolveServerPlanAmountZmw(undefined), null);
});

test('validatePaymentInitiationInput validates MoMo and Card checkouts cleanly', () => {
  const validMomo = validatePaymentInitiationInput({
    plan: 'monthly',
    channel: 'MTN',
    provider: 'auto',
    phone: '0961234567',
    email: 'citizen@lusaka.zm',
  });
  assert.equal(validMomo.valid, true);
  assert.equal(validMomo.amount, 50);
  assert.equal(validMomo.normalizedPhone, '0961234567');

  const invalidPhone = validatePaymentInitiationInput({
    plan: 'yearly',
    channel: 'Airtel',
    provider: 'lenco',
    phone: '999',
  });
  assert.equal(invalidPhone.valid, false);
  assert.ok(invalidPhone.errors.length > 0);

  const validCard = validatePaymentInitiationInput({
    plan: 'yearly',
    channel: 'Card',
    provider: 'flutterwave',
    email: 'mary@example.com',
  });
  assert.equal(validCard.valid, true);
  assert.equal(validCard.amount, 500);
  assert.equal(getProviderLabel('lenco'), 'Lenco (Broadpay Zambia)');
});
