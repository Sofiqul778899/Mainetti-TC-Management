import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IS_FIRESTORE_ENABLED,
  db,
  fetchLinkedSheetFromFirestore,
  fetchPIDataFromFirestore,
  saveLinkedSheetToFirestore,
  savePIDataToFirestore,
} from './firestoreStorage';
import {
  auth,
  getAccessToken,
  getStoredTokenAndUser,
  googleSignIn,
  gisTokenClientSignIn,
  initAuth,
  googleSignOut,
} from './googleAuth';
import {
  IS_GOOGLE_SHEETS_ENABLED,
  getSavedLinkedSheet,
  syncLinkedSheetFromFirestore,
} from './googleSheetsService';

test('Firebase and Firestore connections are completely disabled', async () => {
  assert.equal(IS_FIRESTORE_ENABLED, false);
  assert.equal(db, null);
  assert.equal(await fetchLinkedSheetFromFirestore(), null);
  assert.equal(await fetchPIDataFromFirestore(), null);
  await assert.doesNotReject(() => saveLinkedSheetToFirestore(null));
  await assert.doesNotReject(() => savePIDataToFirestore([]));
});

test('Google Auth and Firebase Auth connections are disabled', async () => {
  assert.equal(auth, null);
  assert.equal(await getAccessToken(), null);
  assert.equal(getStoredTokenAndUser(), null);

  let failureCalled = false;
  const unsub = initAuth(
    () => {
      assert.fail('onAuthSuccess should not be called when Google/Firebase auth is disabled');
    },
    () => {
      failureCalled = true;
    }
  );
  assert.equal(failureCalled, true);
  assert.equal(typeof unsub, 'function');
  unsub();

  await assert.rejects(() => googleSignIn());
  await assert.rejects(() => gisTokenClientSignIn());
  await assert.doesNotReject(() => googleSignOut());
});

test('Google Sheets linked sheet sync is disabled', async () => {
  assert.equal(IS_GOOGLE_SHEETS_ENABLED, false);
  assert.equal(getSavedLinkedSheet(), null);
  assert.equal(await syncLinkedSheetFromFirestore(), null);
});
