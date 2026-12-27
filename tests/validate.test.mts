/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidBirthday, isValidPin } from '../src/lib/validate.ts';

test('birthdays must be real dates as YYYY-MM-DD', () => {
  assert.ok(isValidBirthday('1985-04-23'));
  assert.ok(isValidBirthday('2016-02-29'));
  assert.ok(!isValidBirthday('2017-02-29'));
  assert.ok(!isValidBirthday('1985-4-23'));
  assert.ok(!isValidBirthday('23/04/1985'));
});

test('PINs are 4 to 8 digits', () => {
  assert.ok(isValidPin('1234'));
  assert.ok(isValidPin('12345678'));
  assert.ok(!isValidPin('123'));
  assert.ok(!isValidPin('12a4'));
});
