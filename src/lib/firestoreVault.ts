import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { HealthRecord, Patient, PatientDossier, Referral } from '../types';

function clampStr(val: string | undefined | null, maxLen: number, fallback = ''): string {
  const raw = (val ?? fallback).toString().trim();
  return raw.slice(0, maxLen);
}

function safeDocId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || 'doc';
}

export async function syncUserProfileToFirestore(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const existing = await getDoc(ref);
    const email = clampStr(user.email, 254, `${user.uid}@users.local`);
    const displayName = clampStr(user.displayName || user.email?.split('@')[0], 120, 'Clinician');
    const photoURL = clampStr(user.photoURL, 512, '');

    if (!existing.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email,
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncPatientToFirestore(uid: string, patient: Patient): Promise<void> {
  const patientId = safeDocId(patient.id);
  const path = `patients/${patientId}`;
  const ref = doc(db, 'patients', patientId);
  const gender = patient.gender === 'Male' || patient.gender === 'Female' ? patient.gender : 'Other';
  const age = Math.max(0, Math.min(130, Math.round(Number(patient.age) || 0)));

  const mutableFields = {
    name: clampStr(patient.name, 160, 'Unnamed Patient'),
    age,
    gender,
    contact: clampStr(patient.contact, 40),
    address: clampStr(patient.address, 300),
    bloodGroup: clampStr(patient.blood_group, 10),
    allergies: clampStr(patient.allergies, 300),
    chronicConditions: clampStr(patient.chronic_conditions, 400),
    emergencyContact: clampStr(patient.emergency_contact, 160),
    vitals: clampStr(patient.vitals, 300),
    abhaId: clampStr(patient.abha_id, 40),
    notes: clampStr(patient.notes, 1500),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncHealthRecordToFirestore(
  uid: string,
  patientIdRaw: string,
  record: HealthRecord
): Promise<void> {
  const patientId = safeDocId(patientIdRaw);
  const recordId = safeDocId(record.id);
  const path = `patients/${patientId}/records/${recordId}`;
  const ref = doc(db, 'patients', patientId, 'records', recordId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        patientId,
        doctorId: clampStr(record.doctor_id, 64, 'DOC-001'),
        diagnosis: clampStr(record.diagnosis, 300, 'Clinical Assessment'),
        prescription: clampStr(record.prescription, 2000),
        reports: clampStr(record.reports, 1000),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncReferralToFirestore(
  uid: string,
  referral: Referral,
  patientNameFallback?: string
): Promise<void> {
  const referralId = safeDocId(referral.id);
  const patientId = safeDocId(referral.patient_id);
  const path = `referrals/${referralId}`;
  const ref = doc(db, 'referrals', referralId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        patientId,
        patientName: clampStr(referral.patient_name || patientNameFallback, 160, 'Patient'),
        fromHospital: clampStr(referral.from_hospital, 160, 'Rural PHC Center'),
        toHospital: clampStr(referral.to_hospital, 160, 'District Hospital'),
        reason: clampStr(referral.reason, 500, 'Specialist consultation'),
        status: 'pending',
        token: safeDocId(referral.token),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const histId = `init_${referralId.slice(0, 20)}`;
      await setDoc(doc(db, 'referrals', referralId, 'history', histId), {
        ownerId: uid,
        referralId,
        status: 'pending',
        createdAt: serverTimestamp(),
      });
    }

    if (referral.status === 'completed') {
      const current = await getDoc(ref);
      if (current.exists() && current.data()?.status === 'pending') {
        await updateDoc(ref, {
          status: 'completed',
          updatedAt: serverTimestamp(),
        });
        const doneHistId = `done_${referralId.slice(0, 20)}`;
        await setDoc(doc(db, 'referrals', referralId, 'history', doneHistId), {
          ownerId: uid,
          referralId,
          status: 'completed',
          createdAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncDossierToFirestore(uid: string, dossier: PatientDossier): Promise<void> {
  await syncPatientToFirestore(uid, dossier.patient);
  for (const record of dossier.records) {
    await syncHealthRecordToFirestore(uid, dossier.patient.id, record);
  }
  for (const referral of dossier.referrals) {
    await syncReferralToFirestore(uid, referral, dossier.patient.name);
  }
}

export async function listUserCloudPatients(uid: string): Promise<number> {
  const path = 'patients';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    return snap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeUserCloudCounts(
  uid: string,
  onCounts: (counts: { patients: number; referrals: number }) => void
): Unsubscribe {
  let patientsCount = 0;
  let referralsCount = 0;

  const pQuery = query(collection(db, 'patients'), where('ownerId', '==', uid));
  const rQuery = query(collection(db, 'referrals'), where('ownerId', '==', uid));

  const unsubP = onSnapshot(
    pQuery,
    (snap) => {
      patientsCount = snap.size;
      onCounts({ patients: patientsCount, referrals: referralsCount });
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'patients');
    }
  );

  const unsubR = onSnapshot(
    rQuery,
    (snap) => {
      referralsCount = snap.size;
      onCounts({ patients: patientsCount, referrals: referralsCount });
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'referrals');
    }
  );

  return () => {
    unsubP();
    unsubR();
  };
}
