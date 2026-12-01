import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');

test('firestore.rules enforces global default-deny and verified auth primitives', () => {
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rulesText, /function isVerifiedUser\(\) \{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;/);
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /request\.auth\.token\.email == 'prajwalkhot39@gmail\.com'/);
});

test('firestore.rules validates Dirty Dozen invariants on users, patients, records, and referrals', () => {
  // Immutable ownership & timestamps
  assert.match(rulesText, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);
  assert.match(rulesText, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);

  // Safe non-existent document get probing
  assert.match(rulesText, /allow get: if isSignedIn\(\) && isValidId\(patientId\) && \(resource == null \|\| existing\(\)\.ownerId == request\.auth\.uid \|\| isAdmin\(\)\);/);
  assert.match(rulesText, /allow get: if isSignedIn\(\) && isValidId\(referralId\) && \(resource == null \|\| existing\(\)\.ownerId == request\.auth\.uid \|\| isAdmin\(\)\);/);

  // Terminal referral status lock & immutable history audit trail
  assert.match(rulesText, /existing\(\)\.status == 'pending' &&\s*incoming\(\)\.status == 'completed'/);
  assert.match(rulesText, /match \/history\/\{historyId\}[\s\S]*allow update, delete: if false;/);

  // Strict schema key allow-lists (no mass assignment / extra keys)
  assert.match(rulesText, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesText, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);
});
