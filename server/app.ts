import "dotenv/config";
import express from "express";
import path from "path";
import Database from "better-sqlite3";
import { v4 as uuidv4 } from "uuid";
import { PATIENT_ROSTER } from "./patientRoster";

const isVercel = Boolean(process.env.VERCEL);
const defaultDbPath = isVercel
  ? path.join("/tmp", "arogya_vahini.db")
  : path.join(process.cwd(), "arogya_vahini.db");
const dbPath = process.env.DATABASE_PATH || defaultDbPath;

const db = new Database(dbPath);
db.pragma("journal_mode = WAL");

// Initialize Database Schema
db.exec(`
  CREATE TABLE IF NOT EXISTS patients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    age INTEGER,
    gender TEXT,
    contact TEXT,
    address TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS health_records (
    id TEXT PRIMARY KEY,
    patient_id TEXT NOT NULL,
    doctor_id TEXT,
    diagnosis TEXT,
    prescription TEXT,
    reports TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patient_id) REFERENCES patients(id)
  );

  CREATE TABLE IF NOT EXISTS referrals (
    id TEXT PRIMARY KEY,
    patient_id TEXT NOT NULL,
    from_hospital TEXT,
    to_hospital TEXT,
    reason TEXT,
    status TEXT DEFAULT 'pending',
    token TEXT UNIQUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patient_id) REFERENCES patients(id)
  );

  CREATE TABLE IF NOT EXISTS referral_history (
    id TEXT PRIMARY KEY,
    referral_id TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (referral_id) REFERENCES referrals(id)
  );

  CREATE INDEX IF NOT EXISTS idx_patients_created ON patients(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_patients_gender ON patients(gender);
  CREATE INDEX IF NOT EXISTS idx_referrals_status ON referrals(status);
  CREATE INDEX IF NOT EXISTS idx_referrals_hospital ON referrals(to_hospital);
  CREATE INDEX IF NOT EXISTS idx_referrals_patient ON referrals(patient_id);
  CREATE INDEX IF NOT EXISTS idx_records_patient ON health_records(patient_id);
`);

// Idempotent schema migration for detailed patient clinical profile columns
const patientColumns = new Set(
  (db.prepare("PRAGMA table_info(patients)").all() as Array<{ name: string }>).map((c) => c.name)
);
const patientExtraColumns: Array<[string, string]> = [
  ["blood_group", "TEXT DEFAULT ''"],
  ["allergies", "TEXT DEFAULT ''"],
  ["chronic_conditions", "TEXT DEFAULT ''"],
  ["emergency_contact", "TEXT DEFAULT ''"],
  ["vitals", "TEXT DEFAULT ''"],
  ["abha_id", "TEXT DEFAULT ''"],
  ["notes", "TEXT DEFAULT ''"],
];
for (const [col, def] of patientExtraColumns) {
  if (!patientColumns.has(col)) {
    db.exec(`ALTER TABLE patients ADD COLUMN ${col} ${def};`);
  }
}

// Initialize FTS5 Full-Text Search Index
let ftsEnabled = false;
try {
  db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS search_fts USING fts5(
      entity_type UNINDEXED,
      entity_id UNINDEXED,
      patient_id UNINDEXED,
      title,
      body,
      keywords,
      tokenize = 'unicode61 remove_diacritics 2'
    );
  `);
  ftsEnabled = true;
} catch (err) {
  console.warn("FTS5 unavailable, falling back to indexed SQL search:", err);
}

function upsertPatientInFts(patientId: string) {
  if (!ftsEnabled) return;
  const p = db.prepare("SELECT * FROM patients WHERE id = ?").get(patientId) as any;
  if (!p) return;
  db.prepare("DELETE FROM search_fts WHERE entity_type = 'patient' AND entity_id = ?").run(patientId);
  db.prepare(
    "INSERT INTO search_fts (entity_type, entity_id, patient_id, title, body, keywords) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(
    "patient",
    p.id,
    p.id,
    p.name || "",
    `${p.address || ""} ${p.gender || ""} ${p.age ?? ""} years`,
    `${p.id} ${p.contact || ""} ${p.gender || ""}`
  );
}

function upsertReferralInFts(referralId: string) {
  if (!ftsEnabled) return;
  const r = db
    .prepare(
      `SELECT r.*, p.name as patient_name, p.age, p.gender, p.contact, p.address
       FROM referrals r
       JOIN patients p ON r.patient_id = p.id
       WHERE r.id = ?`
    )
    .get(referralId) as any;
  if (!r) return;
  db.prepare("DELETE FROM search_fts WHERE entity_type = 'referral' AND entity_id = ?").run(referralId);
  db.prepare(
    "INSERT INTO search_fts (entity_type, entity_id, patient_id, title, body, keywords) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(
    "referral",
    r.id,
    r.patient_id,
    `${r.patient_name || ""} — ${r.to_hospital || ""}`,
    `From ${r.from_hospital || ""} to ${r.to_hospital || ""}. Reason: ${r.reason || ""}. Patient: ${r.address || ""}`,
    `${r.token || ""} ${r.status || ""} ${r.patient_id} ${r.contact || ""}`
  );
}

function upsertRecordInFts(recordId: string) {
  if (!ftsEnabled) return;
  const rec = db
    .prepare(
      `SELECT hr.*, p.name as patient_name, p.contact
       FROM health_records hr
       JOIN patients p ON hr.patient_id = p.id
       WHERE hr.id = ?`
    )
    .get(recordId) as any;
  if (!rec) return;
  db.prepare("DELETE FROM search_fts WHERE entity_type = 'record' AND entity_id = ?").run(recordId);
  db.prepare(
    "INSERT INTO search_fts (entity_type, entity_id, patient_id, title, body, keywords) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(
    "record",
    rec.id,
    rec.patient_id,
    rec.diagnosis || "Medical Record",
    `Patient ${rec.patient_name || ""}. Prescription: ${rec.prescription || ""}. Reports: ${rec.reports || ""}`,
    `${rec.doctor_id || ""} ${rec.patient_id} ${rec.patient_name || ""} ${rec.contact || ""}`
  );
}

function syncSearchIndexIfNeeded() {
  if (!ftsEnabled) return;
  const totalEntities =
    (db.prepare("SELECT COUNT(*) as c FROM patients").get() as any).c +
    (db.prepare("SELECT COUNT(*) as c FROM referrals").get() as any).c +
    (db.prepare("SELECT COUNT(*) as c FROM health_records").get() as any).c;
  const ftsCount = (db.prepare("SELECT COUNT(*) as c FROM search_fts").get() as any).c;

  if (ftsCount !== totalEntities) {
    db.transaction(() => {
      db.prepare("DELETE FROM search_fts").run();
      const insertFts = db.prepare(
        "INSERT INTO search_fts (entity_type, entity_id, patient_id, title, body, keywords) VALUES (?, ?, ?, ?, ?, ?)"
      );

      const patients = db.prepare("SELECT * FROM patients").all() as any[];
      for (const p of patients) {
        insertFts.run(
          "patient",
          p.id,
          p.id,
          p.name || "",
          `${p.address || ""} ${p.gender || ""} ${p.age ?? ""} years`,
          `${p.id} ${p.contact || ""} ${p.gender || ""}`
        );
      }

      const referrals = db
        .prepare(
          `SELECT r.*, p.name as patient_name, p.contact, p.address
           FROM referrals r
           JOIN patients p ON r.patient_id = p.id`
        )
        .all() as any[];
      for (const r of referrals) {
        insertFts.run(
          "referral",
          r.id,
          r.patient_id,
          `${r.patient_name || ""} — ${r.to_hospital || ""}`,
          `From ${r.from_hospital || ""} to ${r.to_hospital || ""}. Reason: ${r.reason || ""}. Patient: ${r.address || ""}`,
          `${r.token || ""} ${r.status || ""} ${r.patient_id} ${r.contact || ""}`
        );
      }

      const records = db
        .prepare(
          `SELECT hr.*, p.name as patient_name, p.contact
           FROM health_records hr
           JOIN patients p ON hr.patient_id = p.id`
        )
        .all() as any[];
      for (const rec of records) {
        insertFts.run(
          "record",
          rec.id,
          rec.patient_id,
          rec.diagnosis || "Medical Record",
          `Patient ${rec.patient_name || ""}. Prescription: ${rec.prescription || ""}. Reports: ${rec.reports || ""}`,
          `${rec.doctor_id || ""} ${rec.patient_id} ${rec.patient_name || ""} ${rec.contact || ""}`
        );
      }
    })();
  }
}

function seedDemoDataIfNeeded() {
  const patientCount = (db.prepare("SELECT COUNT(*) as count FROM patients").get() as any).count;
  const hasLegacyDemo =
    (db.prepare("SELECT COUNT(*) as count FROM patients WHERE name LIKE 'Aarav _.'").get() as any).count > 0;

  if (patientCount < 10 || hasLegacyDemo) {
    const insertPatient = db.prepare(
      "INSERT INTO patients (id, name, age, gender, contact, address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    const insertReferral = db.prepare(
      "INSERT INTO referrals (id, patient_id, from_hospital, to_hospital, reason, status, token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const insertHistory = db.prepare(
      "INSERT INTO referral_history (id, referral_id, status, created_at) VALUES (?, ?, ?, ?)"
    );

    const hospitals = [
      "District General",
      "City Specialist",
      "Rural Health Center B",
      "Apex Medical",
      "LifeCare Hospital",
    ];
    const referralReasons = [
      "Cardiology specialist evaluation",
      "Orthopedic fracture assessment",
      "High-risk obstetric monitoring",
      "Ophthalmology cataract surgery consult",
      "Pediatric respiratory follow-up",
      "Specialist consultation required",
    ];

    db.transaction(() => {
      if (hasLegacyDemo) {
        db.prepare("DELETE FROM referral_history").run();
        db.prepare("DELETE FROM referrals").run();
        db.prepare("DELETE FROM health_records").run();
        db.prepare("DELETE FROM patients").run();
        if (ftsEnabled) {
          db.prepare("DELETE FROM search_fts").run();
        }
      }

      PATIENT_ROSTER.forEach((entry, i) => {
        const pId = uuidv4();
        const age = 19 + ((i * 7) % 52);
        const daysAgo = (i * 0.26) % 30;
        const date = new Date(Date.now() - daysAgo * 1000 * 60 * 60 * 24).toISOString();

        insertPatient.run(
          pId,
          entry.name,
          age,
          entry.gender,
          `98765${i.toString().padStart(5, "0")}`,
          `${(i % 90) + 10} Main Rd, Village ${Math.floor(i / 10) + 1}`,
          date
        );

        if (i < 75) {
          const rId = uuidv4();
          const status = i < 22 ? "pending" : "completed";
          const rDate = new Date(new Date(date).getTime() + 1000 * 60 * 60).toISOString();
          insertReferral.run(
            rId,
            pId,
            "Primary Health Center A",
            hospitals[i % hospitals.length],
            referralReasons[i % referralReasons.length],
            status,
            uuidv4(),
            rDate
          );
          insertHistory.run(uuidv4(), rId, "pending", rDate);
          if (status === "completed") {
            const cDate = new Date(new Date(rDate).getTime() + 1000 * 60 * 60 * 18).toISOString();
            insertHistory.run(uuidv4(), rId, "completed", cDate);
          }
        }
      });
    })();
  }

  const recordCount = (db.prepare("SELECT COUNT(*) as count FROM health_records").get() as any).count;
  if (recordCount === 0) {
    const samplePatients = db
      .prepare("SELECT id, created_at FROM patients ORDER BY created_at DESC LIMIT 120")
      .all() as any[];
    if (samplePatients.length > 0) {
      const clinicalTemplates = [
        {
          diagnosis: "Type 2 Diabetes Mellitus",
          prescription: "Metformin 500mg twice daily after meals; low-glycemic diet counseling.",
          reports: "HbA1c 7.4%, Fasting Blood Glucose 146 mg/dL",
        },
        {
          diagnosis: "Essential Hypertension Stage 1",
          prescription: "Amlodipine 5mg once daily morning; reduce sodium intake.",
          reports: "BP 144/92 mmHg, ECG sinus rhythm normal",
        },
        {
          diagnosis: "Acute Bronchitis",
          prescription: "Azithromycin 500mg OD x 3 days, Salbutamol inhaler PRN, warm steam inhalation.",
          reports: "Chest X-Ray clear, SpO2 97% on room air",
        },
        {
          diagnosis: "Iron Deficiency Anemia",
          prescription: "Ferrous Sulfate 200mg + Folic Acid daily for 60 days; vitamin C rich diet.",
          reports: "Hemoglobin 9.4 g/dL, MCV 72 fL, Peripheral smear microcytic",
        },
        {
          diagnosis: "Dengue Fever Screening",
          prescription: "Paracetamol 650mg SOS for fever, oral rehydration therapy, strict platelet monitoring.",
          reports: "NS1 Antigen Positive, Platelets 118,000/mm3",
        },
        {
          diagnosis: "Maternal Antenatal Checkup (2nd Trimester)",
          prescription: "Iron-Folic Acid + Calcium 500mg daily; tetanus toxoid booster administered.",
          reports: "Anomaly scan normal, Fetal heart rate 142 bpm",
        },
        {
          diagnosis: "Acute Gastroenteritis & Dehydration",
          prescription: "ORS packets after each loose stool, Zinc 20mg daily x 14 days, Ondansetron 4mg PRN.",
          reports: "Serum electrolytes Na 136, K 3.8 mEq/L",
        },
        {
          diagnosis: "Osteoarthritis Knee",
          prescription: "Topical Diclofenac gel BID, Acetaminophen 500mg PRN, physiotherapy exercises.",
          reports: "Knee AP/Lateral X-Ray shows mild medial joint space narrowing",
        },
        {
          diagnosis: "Suspected Malaria (Vivax)",
          prescription: "Chloroquine regimen as per NVBDCP guidelines + Primaquine 14-day course post G6PD test.",
          reports: "Rapid Diagnostic Test positive for P. vivax",
        },
        {
          diagnosis: "Bilateral Senile Cataract Evaluation",
          prescription: "Lubricating eye drops QID; referred for phacoemulsification IOL surgery.",
          reports: "Visual acuity RE 6/36, LE 6/24; intraocular pressure normal",
        },
      ];

      const insertRecord = db.prepare(
        "INSERT INTO health_records (id, patient_id, doctor_id, diagnosis, prescription, reports, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
      );
      db.transaction(() => {
        samplePatients.forEach((p, idx) => {
          const tpl = clinicalTemplates[idx % clinicalTemplates.length];
          const recDate = new Date(new Date(p.created_at).getTime() + 1000 * 60 * 30).toISOString();
          insertRecord.run(
            uuidv4(),
            p.id,
            `PHC-DOC-${String((idx % 12) + 1).padStart(3, "0")}`,
            tpl.diagnosis,
            tpl.prescription,
            tpl.reports,
            recDate
          );
        });
      })();
    }
  }

  // Ensure seeded patients have detailed clinical profile fields populated
  const unpopulated = db
    .prepare("SELECT id, name, age FROM patients WHERE blood_group IS NULL OR blood_group = '' LIMIT 1000")
    .all() as Array<{ id: string; name: string; age: number }>;
  if (unpopulated.length > 0) {
    const bloodGroups = ["O+", "A+", "B+", "AB+", "O-", "A-", "B+", "O+"];
    const allergyList = [
      "None reported",
      "Penicillin (mild rash)",
      "Sulfa drugs",
      "None reported",
      "NSAIDs / Aspirin sensitivity",
      "Dust & pollen",
    ];
    const conditionList = [
      "No chronic conditions",
      "Essential Hypertension (controlled)",
      "Type 2 Diabetes Mellitus",
      "Mild Bronchial Asthma",
      "Iron-deficiency Anemia",
      "Osteoarthritis",
    ];
    const noteTemplates = [
      "Registered under PHC rural outreach program. Advised regular follow-up and hydration.",
      "Monitored monthly at primary health sub-center. Medication adherence verified.",
      "Eligible for specialist tele-consultation and district hospital priority transfer.",
      "Annual preventive screening completed; vitals stable during last PHC checkup.",
    ];
    const updateClinical = db.prepare(
      `UPDATE patients
       SET blood_group = ?, allergies = ?, chronic_conditions = ?, emergency_contact = ?, vitals = ?, abha_id = ?, notes = ?
       WHERE id = ?`
    );
    db.transaction(() => {
      unpopulated.forEach((p, idx) => {
        const sys = 112 + ((p.age + idx) % 28);
        const dia = 72 + ((p.age + idx) % 16);
        const pulse = 68 + (idx % 18);
        const spo2 = 96 + (idx % 4);
        const weight = 48 + ((p.age + idx * 3) % 32);
        const vitals = `BP ${sys}/${dia} mmHg · Pulse ${pulse} bpm · Temp 98.${(idx % 6) + 2}°F · SpO2 ${spo2}% · Weight ${weight} kg`;
        const abha = `91-${String(1400 + (idx % 8500))}-${String(2200 + ((idx * 7) % 7500))}-${String(1000 + (idx % 8999))}`;
        const emergency = `Family Guardian · +91 98220${String(idx).padStart(5, "0")}`;
        updateClinical.run(
          bloodGroups[idx % bloodGroups.length],
          allergyList[idx % allergyList.length],
          conditionList[idx % conditionList.length],
          emergency,
          vitals,
          abha,
          noteTemplates[idx % noteTemplates.length],
          p.id
        );
      });
    })();
  }

  syncSearchIndexIfNeeded();
}

function buildSafeFtsQuery(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, "");
  if (!cleaned) return null;
  const tokens = cleaned
    .split(/[\s,;]+/)
    .map((t) => t.replace(/["*^():+\-\\/{}[\]~]/g, "").trim())
    .filter((t) => t.length > 0);
  if (tokens.length === 0) return null;
  return tokens.map((t) => `"${t}"*`).join(" AND ");
}

function computeMatchedFields(query: string, fields: Record<string, string | number | undefined | null>): string[] {
  const terms = query
    .trim()
    .replace(/^#/, "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (terms.length === 0) return [];
  const matched: string[] = [];
  for (const [key, val] of Object.entries(fields)) {
    if (val === undefined || val === null) continue;
    const str = String(val).toLowerCase();
    if (terms.some((t) => str.includes(t))) {
      matched.push(key);
    }
  }
  return matched;
}

let initialized = false;
function ensureInitialized() {
  if (initialized) return;
  seedDemoDataIfNeeded();
  initialized = true;
}

export function createApiApp() {
  ensureInitialized();

  const app = express();
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, ftsEnabled, environment: isVercel ? "vercel" : "node" });
  });

  app.get("/api/search/suggest", (req, res) => {
    const rawQ = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!rawQ) {
      const hospitals = db
        .prepare(
          "SELECT DISTINCT to_hospital as name, COUNT(*) as count FROM referrals GROUP BY to_hospital ORDER BY count DESC LIMIT 5"
        )
        .all() as Array<{ name: string; count: number }>;
      return res.json(
        hospitals.map((h) => ({
          entityType: "hospital",
          id: h.name,
          label: h.name,
          sublabel: `${h.count} referrals`,
          href: `/search?q=${encodeURIComponent(h.name)}&type=referrals`,
        }))
      );
    }

    const suggestions: Array<{
      entityType: "patient" | "referral" | "record" | "hospital";
      id: string;
      label: string;
      sublabel: string;
      href: string;
    }> = [];

    const likeTerm = `%${rawQ.replace(/^#/, "")}%`;

    const patients = db
      .prepare(
        "SELECT id, name, age, gender, address, contact FROM patients WHERE name LIKE ? OR contact LIKE ? OR address LIKE ? OR id LIKE ? ORDER BY created_at DESC LIMIT 4"
      )
      .all(likeTerm, likeTerm, likeTerm, likeTerm) as any[];

    for (const p of patients) {
      suggestions.push({
        entityType: "patient",
        id: p.id,
        label: p.name,
        sublabel: `${p.age}y ${p.gender} · ${p.contact} · ${p.address}`,
        href: `/patients/${p.id}`,
      });
    }

    const referrals = db
      .prepare(
        `SELECT r.id, r.token, r.to_hospital, r.status, p.name as patient_name
         FROM referrals r
         JOIN patients p ON r.patient_id = p.id
         WHERE p.name LIKE ? OR r.token LIKE ? OR r.to_hospital LIKE ? OR r.reason LIKE ?
         ORDER BY r.created_at DESC LIMIT 3`
      )
      .all(likeTerm, likeTerm, likeTerm, likeTerm) as any[];

    for (const r of referrals) {
      suggestions.push({
        entityType: "referral",
        id: r.id,
        label: `${r.patient_name} → ${r.to_hospital}`,
        sublabel: `Token #${r.token.slice(0, 8)} · ${r.status}`,
        href: `/referrals/${r.token}`,
      });
    }

    const records = db
      .prepare(
        `SELECT hr.id, hr.patient_id, hr.diagnosis, p.name as patient_name
         FROM health_records hr
         JOIN patients p ON hr.patient_id = p.id
         WHERE hr.diagnosis LIKE ? OR hr.prescription LIKE ? OR hr.reports LIKE ?
         ORDER BY hr.created_at DESC LIMIT 3`
      )
      .all(likeTerm, likeTerm, likeTerm) as any[];

    for (const rec of records) {
      suggestions.push({
        entityType: "record",
        id: rec.id,
        label: rec.diagnosis,
        sublabel: `Record for ${rec.patient_name}`,
        href: `/patients/${rec.patient_id}`,
      });
    }

    res.json(suggestions.slice(0, 8));
  });

  app.get("/api/search", (req, res) => {
    const start = performance.now();

    const rawQ = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const type =
      typeof req.query.type === "string" && ["all", "patients", "referrals", "records"].includes(req.query.type)
        ? (req.query.type as "all" | "patients" | "referrals" | "records")
        : "all";
    const statusFilter =
      typeof req.query.status === "string" && ["all", "pending", "completed"].includes(req.query.status)
        ? req.query.status
        : "all";
    const genderFilter =
      typeof req.query.gender === "string" && ["all", "Male", "Female", "Other"].includes(req.query.gender)
        ? req.query.gender
        : "all";
    const hospitalFilter = typeof req.query.hospital === "string" ? req.query.hospital.trim() : "";
    const ageMin =
      req.query.ageMin !== undefined && req.query.ageMin !== "" ? Math.max(0, Number(req.query.ageMin)) : null;
    const ageMax =
      req.query.ageMax !== undefined && req.query.ageMax !== "" ? Math.min(150, Number(req.query.ageMax)) : null;
    const sort =
      typeof req.query.sort === "string" && ["relevance", "newest", "name"].includes(req.query.sort)
        ? req.query.sort
        : "relevance";
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const offset = Math.max(0, Number(req.query.offset) || 0);

    const ftsQuery = rawQ ? buildSafeFtsQuery(rawQ) : null;
    const likeFallback = rawQ ? `%${rawQ.replace(/^#/, "")}%` : null;

    type RawResult = {
      entityType: "patient" | "referral" | "record";
      id: string;
      patient_id: string;
      title: string;
      subtitle: string;
      snippet: string;
      created_at: string;
      score: number;
      matchedFields: string[];
      meta: Record<string, any>;
    };

    const patientWhere: string[] = [];
    const patientParams: any[] = [];
    if (genderFilter !== "all") {
      patientWhere.push("p.gender = ?");
      patientParams.push(genderFilter);
    }
    if (ageMin !== null && !Number.isNaN(ageMin)) {
      patientWhere.push("p.age >= ?");
      patientParams.push(ageMin);
    }
    if (ageMax !== null && !Number.isNaN(ageMax)) {
      patientWhere.push("p.age <= ?");
      patientParams.push(ageMax);
    }

    const referralWhere: string[] = [];
    const referralParams: any[] = [];
    if (statusFilter !== "all") {
      referralWhere.push("r.status = ?");
      referralParams.push(statusFilter);
    }
    if (hospitalFilter) {
      referralWhere.push("(r.to_hospital = ? OR r.from_hospital = ?)");
      referralParams.push(hospitalFilter, hospitalFilter);
    }
    if (genderFilter !== "all") {
      referralWhere.push("p.gender = ?");
      referralParams.push(genderFilter);
    }
    if (ageMin !== null && !Number.isNaN(ageMin)) {
      referralWhere.push("p.age >= ?");
      referralParams.push(ageMin);
    }
    if (ageMax !== null && !Number.isNaN(ageMax)) {
      referralWhere.push("p.age <= ?");
      referralParams.push(ageMax);
    }

    const recordWhere: string[] = [];
    const recordParams: any[] = [];
    if (genderFilter !== "all") {
      recordWhere.push("p.gender = ?");
      recordParams.push(genderFilter);
    }
    if (ageMin !== null && !Number.isNaN(ageMin)) {
      recordWhere.push("p.age >= ?");
      recordParams.push(ageMin);
    }
    if (ageMax !== null && !Number.isNaN(ageMax)) {
      recordWhere.push("p.age <= ?");
      recordParams.push(ageMax);
    }

    let patientRows: any[] = [];
    let referralRows: any[] = [];
    let recordRows: any[] = [];

    if (ftsQuery && ftsEnabled) {
      const pExtra = patientWhere.length ? `AND ${patientWhere.join(" AND ")}` : "";
      patientRows = db
        .prepare(
          `SELECT p.*, bm25(search_fts, 10.0, 3.0, 5.0) as rank_score
           FROM search_fts f
           JOIN patients p ON f.entity_id = p.id
           WHERE f.entity_type = 'patient' AND search_fts MATCH ? ${pExtra}
           ORDER BY rank_score ASC, p.created_at DESC`
        )
        .all(ftsQuery, ...patientParams) as any[];

      if (patientRows.length === 0 && likeFallback) {
        patientRows = db
          .prepare(
            `SELECT p.*, 0 as rank_score
             FROM patients p
             WHERE (p.name LIKE ? OR p.contact LIKE ? OR p.address LIKE ? OR p.id LIKE ?) ${pExtra}
             ORDER BY p.created_at DESC`
          )
          .all(likeFallback, likeFallback, likeFallback, likeFallback, ...patientParams) as any[];
      }

      const rExtra = referralWhere.length ? `AND ${referralWhere.join(" AND ")}` : "";
      referralRows = db
        .prepare(
          `SELECT r.*, p.name as patient_name, p.age, p.gender, p.contact, p.address, bm25(search_fts, 10.0, 3.0, 5.0) as rank_score
           FROM search_fts f
           JOIN referrals r ON f.entity_id = r.id
           JOIN patients p ON r.patient_id = p.id
           WHERE f.entity_type = 'referral' AND search_fts MATCH ? ${rExtra}
           ORDER BY rank_score ASC, r.created_at DESC`
        )
        .all(ftsQuery, ...referralParams) as any[];

      if (referralRows.length === 0 && likeFallback) {
        referralRows = db
          .prepare(
            `SELECT r.*, p.name as patient_name, p.age, p.gender, p.contact, p.address, 0 as rank_score
             FROM referrals r
             JOIN patients p ON r.patient_id = p.id
             WHERE (p.name LIKE ? OR r.token LIKE ? OR r.to_hospital LIKE ? OR r.from_hospital LIKE ? OR r.reason LIKE ? OR r.status LIKE ?) ${rExtra}
             ORDER BY r.created_at DESC`
          )
          .all(
            likeFallback,
            likeFallback,
            likeFallback,
            likeFallback,
            likeFallback,
            likeFallback,
            ...referralParams
          ) as any[];
      }

      const recExtra = recordWhere.length ? `AND ${recordWhere.join(" AND ")}` : "";
      recordRows = db
        .prepare(
          `SELECT hr.*, p.name as patient_name, p.age, p.gender, p.contact, bm25(search_fts, 10.0, 3.0, 5.0) as rank_score
           FROM search_fts f
           JOIN health_records hr ON f.entity_id = hr.id
           JOIN patients p ON hr.patient_id = p.id
           WHERE f.entity_type = 'record' AND search_fts MATCH ? ${recExtra}
           ORDER BY rank_score ASC, hr.created_at DESC`
        )
        .all(ftsQuery, ...recordParams) as any[];

      if (recordRows.length === 0 && likeFallback) {
        recordRows = db
          .prepare(
            `SELECT hr.*, p.name as patient_name, p.age, p.gender, p.contact, 0 as rank_score
             FROM health_records hr
             JOIN patients p ON hr.patient_id = p.id
             WHERE (hr.diagnosis LIKE ? OR hr.prescription LIKE ? OR hr.reports LIKE ? OR hr.doctor_id LIKE ? OR p.name LIKE ?) ${recExtra}
             ORDER BY hr.created_at DESC`
          )
          .all(likeFallback, likeFallback, likeFallback, likeFallback, likeFallback, ...recordParams) as any[];
      }
    } else if (likeFallback) {
      const pExtra = patientWhere.length ? `AND ${patientWhere.join(" AND ")}` : "";
      patientRows = db
        .prepare(
          `SELECT p.*, 0 as rank_score FROM patients p
           WHERE (p.name LIKE ? OR p.contact LIKE ? OR p.address LIKE ? OR p.id LIKE ?) ${pExtra}
           ORDER BY p.created_at DESC`
        )
        .all(likeFallback, likeFallback, likeFallback, likeFallback, ...patientParams) as any[];

      const rExtra = referralWhere.length ? `AND ${referralWhere.join(" AND ")}` : "";
      referralRows = db
        .prepare(
          `SELECT r.*, p.name as patient_name, p.age, p.gender, p.contact, p.address, 0 as rank_score
           FROM referrals r JOIN patients p ON r.patient_id = p.id
           WHERE (p.name LIKE ? OR r.token LIKE ? OR r.to_hospital LIKE ? OR r.from_hospital LIKE ? OR r.reason LIKE ?) ${rExtra}
           ORDER BY r.created_at DESC`
        )
        .all(likeFallback, likeFallback, likeFallback, likeFallback, likeFallback, ...referralParams) as any[];

      const recExtra = recordWhere.length ? `AND ${recordWhere.join(" AND ")}` : "";
      recordRows = db
        .prepare(
          `SELECT hr.*, p.name as patient_name, p.age, p.gender, p.contact, 0 as rank_score
           FROM health_records hr JOIN patients p ON hr.patient_id = p.id
           WHERE (hr.diagnosis LIKE ? OR hr.prescription LIKE ? OR hr.reports LIKE ? OR p.name LIKE ?) ${recExtra}
           ORDER BY hr.created_at DESC`
        )
        .all(likeFallback, likeFallback, likeFallback, likeFallback, ...recordParams) as any[];
    } else {
      const pWhereSql = patientWhere.length ? `WHERE ${patientWhere.join(" AND ")}` : "";
      patientRows =
        statusFilter === "all" && !hospitalFilter
          ? (db
              .prepare(`SELECT p.*, 0 as rank_score FROM patients p ${pWhereSql} ORDER BY p.created_at DESC`)
              .all(...patientParams) as any[])
          : [];

      const rWhereSql = referralWhere.length ? `WHERE ${referralWhere.join(" AND ")}` : "";
      referralRows = db
        .prepare(
          `SELECT r.*, p.name as patient_name, p.age, p.gender, p.contact, p.address, 0 as rank_score
           FROM referrals r JOIN patients p ON r.patient_id = p.id
           ${rWhereSql}
           ORDER BY r.created_at DESC`
        )
        .all(...referralParams) as any[];

      const recWhereSql = recordWhere.length ? `WHERE ${recordWhere.join(" AND ")}` : "";
      recordRows =
        statusFilter === "all" && !hospitalFilter
          ? (db
              .prepare(
                `SELECT hr.*, p.name as patient_name, p.age, p.gender, p.contact, 0 as rank_score
                 FROM health_records hr JOIN patients p ON hr.patient_id = p.id
                 ${recWhereSql}
                 ORDER BY hr.created_at DESC`
              )
              .all(...recordParams) as any[])
          : [];
    }

    if (statusFilter !== "all" || hospitalFilter) {
      patientRows = [];
      recordRows = [];
    }

    const mappedPatients: RawResult[] = patientRows.map((p) => ({
      entityType: "patient",
      id: p.id,
      patient_id: p.id,
      title: p.name,
      subtitle: `${p.age} yrs · ${p.gender} · ${p.contact}`,
      snippet: `${p.address} · Health Vault ID ${p.id.slice(0, 8)}`,
      created_at: p.created_at,
      score: typeof p.rank_score === "number" ? -p.rank_score : 0,
      matchedFields: rawQ
        ? computeMatchedFields(rawQ, {
            Name: p.name,
            Phone: p.contact,
            Address: p.address,
            Gender: p.gender,
            ID: p.id,
          })
        : [],
      meta: {
        age: p.age,
        gender: p.gender,
        contact: p.contact,
        address: p.address,
      },
    }));

    const mappedReferrals: RawResult[] = referralRows.map((r) => ({
      entityType: "referral",
      id: r.id,
      patient_id: r.patient_id,
      title: `${r.patient_name} → ${r.to_hospital}`,
      subtitle: `From ${r.from_hospital} · Status: ${r.status} · Token #${r.token.slice(0, 8)}`,
      snippet: r.reason,
      created_at: r.created_at,
      score: typeof r.rank_score === "number" ? -r.rank_score : 0,
      matchedFields: rawQ
        ? computeMatchedFields(rawQ, {
            Patient: r.patient_name,
            Hospital: r.to_hospital,
            Source: r.from_hospital,
            Reason: r.reason,
            Token: r.token,
            Status: r.status,
          })
        : [],
      meta: {
        patient_name: r.patient_name,
        age: r.age,
        gender: r.gender,
        from_hospital: r.from_hospital,
        to_hospital: r.to_hospital,
        status: r.status,
        token: r.token,
        reason: r.reason,
      },
    }));

    const mappedRecords: RawResult[] = recordRows.map((rec) => ({
      entityType: "record",
      id: rec.id,
      patient_id: rec.patient_id,
      title: rec.diagnosis,
      subtitle: `Patient: ${rec.patient_name} · Clinician ${rec.doctor_id}`,
      snippet: `${rec.prescription}${rec.reports ? ` · Reports: ${rec.reports}` : ""}`,
      created_at: rec.created_at,
      score: typeof rec.rank_score === "number" ? -rec.rank_score : 0,
      matchedFields: rawQ
        ? computeMatchedFields(rawQ, {
            Diagnosis: rec.diagnosis,
            Prescription: rec.prescription,
            Reports: rec.reports,
            Patient: rec.patient_name,
            Doctor: rec.doctor_id,
          })
        : [],
      meta: {
        patient_name: rec.patient_name,
        age: rec.age,
        gender: rec.gender,
        doctor_id: rec.doctor_id,
        diagnosis: rec.diagnosis,
        prescription: rec.prescription,
        reports: rec.reports,
      },
    }));

    const counts = {
      all: mappedPatients.length + mappedReferrals.length + mappedRecords.length,
      patients: mappedPatients.length,
      referrals: mappedReferrals.length,
      records: mappedRecords.length,
    };

    let combined: RawResult[] = [];
    if (type === "patients") combined = mappedPatients;
    else if (type === "referrals") combined = mappedReferrals;
    else if (type === "records") combined = mappedRecords;
    else combined = [...mappedPatients, ...mappedReferrals, ...mappedRecords];

    if (sort === "newest") {
      combined.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } else if (sort === "name") {
      combined.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      combined.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
    }

    const total = combined.length;
    const paginated = combined.slice(offset, offset + limit);

    const hospitalsList = (
      db
        .prepare("SELECT DISTINCT to_hospital FROM referrals WHERE to_hospital IS NOT NULL ORDER BY to_hospital ASC")
        .all() as any[]
    ).map((h) => h.to_hospital);

    const statusRows = db
      .prepare("SELECT status, COUNT(*) as count FROM referrals GROUP BY status")
      .all() as Array<{ status: string; count: number }>;
    const statuses = {
      pending: statusRows.find((s) => s.status === "pending")?.count || 0,
      completed: statusRows.find((s) => s.status === "completed")?.count || 0,
    };

    const genderRows = db
      .prepare("SELECT gender, COUNT(*) as count FROM patients GROUP BY gender")
      .all() as Array<{ gender: string; count: number }>;
    const genders: Record<string, number> = {};
    for (const g of genderRows) {
      if (g.gender) genders[g.gender] = g.count;
    }

    const queryTimeMs = Number((performance.now() - start).toFixed(2));

    res.json({
      results: paginated,
      total,
      queryTimeMs,
      ftsEnabled,
      counts,
      facets: {
        hospitals: hospitalsList,
        statuses,
        genders,
      },
    });
  });

  app.get("/api/patients", (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const gender = typeof req.query.gender === "string" ? req.query.gender : "";
    const where: string[] = [];
    const params: any[] = [];

    if (q) {
      const like = `%${q}%`;
      where.push("(name LIKE ? OR contact LIKE ? OR address LIKE ? OR id LIKE ?)");
      params.push(like, like, like, like);
    }
    if (gender && gender !== "all") {
      where.push("gender = ?");
      params.push(gender);
    }

    const sql = `SELECT * FROM patients ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC`;
    const patients = db.prepare(sql).all(...params);
    res.json(patients);
  });

  app.get("/api/referrals", (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const hospital = typeof req.query.hospital === "string" ? req.query.hospital : "";
    const where: string[] = [];
    const params: any[] = [];

    if (q) {
      const like = `%${q.replace(/^#/, "")}%`;
      where.push("(p.name LIKE ? OR r.to_hospital LIKE ? OR r.from_hospital LIKE ? OR r.reason LIKE ? OR r.token LIKE ?)");
      params.push(like, like, like, like, like);
    }
    if (status && status !== "all") {
      where.push("r.status = ?");
      params.push(status);
    }
    if (hospital && hospital !== "all") {
      where.push("r.to_hospital = ?");
      params.push(hospital);
    }

    const sql = `
      SELECT r.*, p.name as patient_name 
      FROM referrals r 
      JOIN patients p ON r.patient_id = p.id
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY r.created_at DESC
    `;
    const referrals = db.prepare(sql).all(...params);
    res.json(referrals);
  });

  app.get("/api/stats", (_req, res) => {
    const totalPatients = (db.prepare("SELECT COUNT(*) as count FROM patients").get() as any).count;
    const activeReferrals = (db.prepare("SELECT COUNT(*) as count FROM referrals WHERE status = 'pending'").get() as any).count;
    const completedReferrals = (db.prepare("SELECT COUNT(*) as count FROM referrals WHERE status = 'completed'").get() as any).count;
    const totalRecords = (db.prepare("SELECT COUNT(*) as count FROM health_records").get() as any).count;
    const recentActivity = db
      .prepare(
        `
      SELECT 'referral' as type, r.created_at, p.name as patient_name, r.to_hospital as detail
      FROM referrals r
      JOIN patients p ON r.patient_id = p.id
      UNION ALL
      SELECT 'patient' as type, created_at, name as patient_name, 'Registered' as detail
      FROM patients
      ORDER BY created_at DESC
      LIMIT 5
    `
      )
      .all();

    res.json({
      totalPatients,
      activeReferrals,
      completedReferrals,
      totalRecords,
      recentActivity,
    });
  });

  app.get("/api/analytics", (req, res) => {
    const start = performance.now();

    const daysParam =
      typeof req.query.days === "string" && ["7", "30", "90", "all"].includes(req.query.days)
        ? req.query.days
        : "30";
    const hospitalFilter = typeof req.query.hospital === "string" ? req.query.hospital.trim() : "";
    const genderFilter =
      typeof req.query.gender === "string" && ["all", "Male", "Female", "Other"].includes(req.query.gender)
        ? req.query.gender
        : "all";

    const cutoffIso =
      daysParam !== "all" ? new Date(Date.now() - Number(daysParam) * 86400_000).toISOString() : null;

    // Available hospitals list (unfiltered so dropdown always works)
    const availableHospitals = (
      db
        .prepare("SELECT DISTINCT to_hospital FROM referrals WHERE to_hospital IS NOT NULL ORDER BY to_hospital ASC")
        .all() as Array<{ to_hospital: string }>
    ).map((h) => h.to_hospital);

    // Patient filter clauses
    const pWhere: string[] = [];
    const pParams: any[] = [];
    if (cutoffIso) {
      pWhere.push("p.created_at >= ?");
      pParams.push(cutoffIso);
    }
    if (genderFilter !== "all") {
      pWhere.push("p.gender = ?");
      pParams.push(genderFilter);
    }
    if (hospitalFilter) {
      pWhere.push("EXISTS (SELECT 1 FROM referrals rx WHERE rx.patient_id = p.id AND rx.to_hospital = ?)");
      pParams.push(hospitalFilter);
    }
    const pWhereSql = pWhere.length ? `WHERE ${pWhere.join(" AND ")}` : "";

    // Referral filter clauses
    const rWhere: string[] = [];
    const rParams: any[] = [];
    if (cutoffIso) {
      rWhere.push("r.created_at >= ?");
      rParams.push(cutoffIso);
    }
    if (genderFilter !== "all") {
      rWhere.push("p.gender = ?");
      rParams.push(genderFilter);
    }
    if (hospitalFilter) {
      rWhere.push("r.to_hospital = ?");
      rParams.push(hospitalFilter);
    }
    const rWhereSql = rWhere.length ? `WHERE ${rWhere.join(" AND ")}` : "";

    // Health record filter clauses
    const recWhere: string[] = [];
    const recParams: any[] = [];
    if (cutoffIso) {
      recWhere.push("hr.created_at >= ?");
      recParams.push(cutoffIso);
    }
    if (genderFilter !== "all") {
      recWhere.push("p.gender = ?");
      recParams.push(genderFilter);
    }
    if (hospitalFilter) {
      recWhere.push("EXISTS (SELECT 1 FROM referrals rx WHERE rx.patient_id = hr.patient_id AND rx.to_hospital = ?)");
      recParams.push(hospitalFilter);
    }
    const recWhereSql = recWhere.length ? `WHERE ${recWhere.join(" AND ")}` : "";

    // 1. KPIs
    const totalPatients = (
      db.prepare(`SELECT COUNT(*) as count FROM patients p ${pWhereSql}`).get(...pParams) as any
    ).count;

    const referralStats = db
      .prepare(
        `SELECT
          COUNT(*) as total,
          SUM(CASE WHEN r.status = 'pending' THEN 1 ELSE 0 END) as pending,
          SUM(CASE WHEN r.status = 'completed' THEN 1 ELSE 0 END) as completed,
          COUNT(DISTINCT r.to_hospital) as hospitals
         FROM referrals r
         JOIN patients p ON r.patient_id = p.id
         ${rWhereSql}`
      )
      .get(...rParams) as any;

    const totalReferrals = referralStats?.total || 0;
    const pendingReferrals = referralStats?.pending || 0;
    const completedReferrals = referralStats?.completed || 0;
    const completionRate = totalReferrals > 0 ? Number(((completedReferrals / totalReferrals) * 100).toFixed(1)) : 0;
    const uniqueHospitals = referralStats?.hospitals || 0;

    const totalRecords = (
      db
        .prepare(
          `SELECT COUNT(*) as count
           FROM health_records hr
           JOIN patients p ON hr.patient_id = p.id
           ${recWhereSql}`
        )
        .get(...recParams) as any
    ).count;

    const turnaroundRow = db
      .prepare(
        `SELECT AVG((julianday(c.created_at) - julianday(ph.created_at)) * 24.0) as avg_hours
         FROM referrals r
         JOIN patients p ON r.patient_id = p.id
         JOIN referral_history ph ON ph.referral_id = r.id AND ph.status = 'pending'
         JOIN referral_history c ON c.referral_id = r.id AND c.status = 'completed'
         ${rWhereSql}`
      )
      .get(...rParams) as any;
    const avgTurnaroundHours =
      turnaroundRow?.avg_hours !== null && turnaroundRow?.avg_hours !== undefined
        ? Number(Number(turnaroundRow.avg_hours).toFixed(1))
        : null;

    // 2. Referral Breakdown by Hospital
    const byHospitalRaw = db
      .prepare(
        `SELECT
          r.to_hospital as hospital,
          COUNT(*) as total,
          SUM(CASE WHEN r.status = 'pending' THEN 1 ELSE 0 END) as pending,
          SUM(CASE WHEN r.status = 'completed' THEN 1 ELSE 0 END) as completed
         FROM referrals r
         JOIN patients p ON r.patient_id = p.id
         ${rWhereSql}
         GROUP BY r.to_hospital
         ORDER BY total DESC`
      )
      .all(...rParams) as Array<{ hospital: string; total: number; pending: number; completed: number }>;

    const byHospital = byHospitalRaw.map((h) => ({
      hospital: h.hospital,
      total: h.total,
      pending: h.pending,
      completed: h.completed,
      completionRate: h.total > 0 ? Number(((h.completed / h.total) * 100).toFixed(1)) : 0,
    }));

    // 3. Top Clinical Diagnoses
    const diagnosesRaw = db
      .prepare(
        `SELECT hr.diagnosis as diagnosis, COUNT(*) as count
         FROM health_records hr
         JOIN patients p ON hr.patient_id = p.id
         ${recWhereSql}
         GROUP BY hr.diagnosis
         ORDER BY count DESC
         LIMIT 10`
      )
      .all(...recParams) as Array<{ diagnosis: string; count: number }>;

    const topDiagnoses = diagnosesRaw.map((d) => ({
      diagnosis: d.diagnosis,
      count: d.count,
      sharePercent: totalRecords > 0 ? Number(((d.count / totalRecords) * 100).toFixed(1)) : 0,
    }));

    // 4. Top Referral Reasons
    const topReasons = db
      .prepare(
        `SELECT r.reason as reason, COUNT(*) as count
         FROM referrals r
         JOIN patients p ON r.patient_id = p.id
         ${rWhereSql}
         GROUP BY r.reason
         ORDER BY count DESC
         LIMIT 6`
      )
      .all(...rParams) as Array<{ reason: string; count: number }>;

    // 5. Age & Gender Demographics
    const patientsDemo = db
      .prepare(`SELECT age, gender, address, id, substr(created_at, 1, 10) as day FROM patients p ${pWhereSql}`)
      .all(...pParams) as Array<{ age: number; gender: string; address: string; id: string; day: string }>;

    const ageBuckets = [
      { bucket: "0–17", min: 0, max: 17, total: 0, male: 0, female: 0, other: 0 },
      { bucket: "18–30", min: 18, max: 30, total: 0, male: 0, female: 0, other: 0 },
      { bucket: "31–45", min: 31, max: 45, total: 0, male: 0, female: 0, other: 0 },
      { bucket: "46–60", min: 46, max: 60, total: 0, male: 0, female: 0, other: 0 },
      { bucket: "61+", min: 61, max: 200, total: 0, male: 0, female: 0, other: 0 },
    ];
    const genderCounts: Record<string, number> = { Male: 0, Female: 0, Other: 0 };

    const patientVillageMap = new Map<string, string>();
    const villageStats = new Map<string, { patientCount: number; referralCount: number }>();

    const extractVillage = (address: string) => {
      const clean = (address || "").trim();
      if (!clean) return "Unspecified";
      const parts = clean.split(",");
      return parts[parts.length - 1].trim() || clean;
    };

    for (const p of patientsDemo) {
      const g = p.gender === "Male" || p.gender === "Female" ? p.gender : "Other";
      genderCounts[g] = (genderCounts[g] || 0) + 1;

      const age = Number(p.age) || 0;
      const bucket = ageBuckets.find((b) => age >= b.min && age <= b.max) || ageBuckets[4];
      bucket.total += 1;
      if (g === "Male") bucket.male += 1;
      else if (g === "Female") bucket.female += 1;
      else bucket.other += 1;

      const village = extractVillage(p.address);
      patientVillageMap.set(p.id, village);
      const entry = villageStats.get(village) || { patientCount: 0, referralCount: 0 };
      entry.patientCount += 1;
      villageStats.set(village, entry);
    }

    const referralsForVillages = db
      .prepare(
        `SELECT r.patient_id, r.status, substr(r.created_at, 1, 10) as day, p.address
         FROM referrals r
         JOIN patients p ON r.patient_id = p.id
         ${rWhereSql}`
      )
      .all(...rParams) as Array<{ patient_id: string; status: string; day: string; address: string }>;

    const trendMap = new Map<string, { patients: number; referrals: number; completed: number }>();

    for (const p of patientsDemo) {
      if (!p.day) continue;
      const t = trendMap.get(p.day) || { patients: 0, referrals: 0, completed: 0 };
      t.patients += 1;
      trendMap.set(p.day, t);
    }

    for (const r of referralsForVillages) {
      if (r.day) {
        const t = trendMap.get(r.day) || { patients: 0, referrals: 0, completed: 0 };
        t.referrals += 1;
        if (r.status === "completed") t.completed += 1;
        trendMap.set(r.day, t);
      }

      const village = patientVillageMap.get(r.patient_id) || extractVillage(r.address);
      const entry = villageStats.get(village) || { patientCount: 0, referralCount: 0 };
      entry.referralCount += 1;
      villageStats.set(village, entry);
    }

    const dailyTrend = Array.from(trendMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-30)
      .map(([date, counts]) => ({
        date,
        patients: counts.patients,
        referrals: counts.referrals,
        completed: counts.completed,
      }));

    const topVillages = Array.from(villageStats.entries())
      .map(([village, counts]) => ({
        village,
        patientCount: counts.patientCount,
        referralCount: counts.referralCount,
      }))
      .sort((a, b) => b.referralCount - a.referralCount || b.patientCount - a.patientCount)
      .slice(0, 10);

    const genderDistribution = Object.entries(genderCounts)
      .filter(([, count]) => count > 0)
      .map(([gender, count]) => ({
        gender,
        count,
        percent: totalPatients > 0 ? Number(((count / totalPatients) * 100).toFixed(1)) : 0,
      }));

    const queryTimeMs = Number((performance.now() - start).toFixed(2));

    res.json({
      filters: {
        days: daysParam,
        hospital: hospitalFilter,
        gender: genderFilter,
        availableHospitals,
      },
      kpis: {
        totalPatients,
        totalReferrals,
        pendingReferrals,
        completedReferrals,
        completionRate,
        totalRecords,
        avgTurnaroundHours,
        uniqueHospitals,
        uniqueVillages: villageStats.size,
      },
      byHospital,
      topDiagnoses,
      topReasons,
      ageDistribution: ageBuckets.map(({ bucket, total, male, female, other }) => ({
        bucket,
        total,
        male,
        female,
        other,
      })),
      genderDistribution,
      dailyTrend,
      topVillages,
      queryTimeMs,
    });
  });

  app.post("/api/patients", (req, res) => {
    const {
      name,
      age,
      gender,
      contact,
      address,
      blood_group,
      allergies,
      chronic_conditions,
      emergency_contact,
      vitals,
      abha_id,
      notes,
    } = req.body;
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "Patient name is required" });
    }
    const id = uuidv4();
    const numericAge = Number(age) || 0;
    db.prepare(
      `INSERT INTO patients
        (id, name, age, gender, contact, address, blood_group, allergies, chronic_conditions, emergency_contact, vitals, abha_id, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      name.trim(),
      numericAge,
      gender || "Other",
      contact || "",
      address || "",
      typeof blood_group === "string" ? blood_group.trim() : "",
      typeof allergies === "string" ? allergies.trim() : "",
      typeof chronic_conditions === "string" ? chronic_conditions.trim() : "",
      typeof emergency_contact === "string" ? emergency_contact.trim() : "",
      typeof vitals === "string" ? vitals.trim() : "",
      typeof abha_id === "string" ? abha_id.trim() : "",
      typeof notes === "string" ? notes.trim() : ""
    );
    upsertPatientInFts(id);
    const created = db.prepare("SELECT * FROM patients WHERE id = ?").get(id);
    res.json(created);
  });

  function normalizeScanCode(rawCode: string, stripPrefixes: RegExp): string | null {
    const cleaned = (rawCode || "").trim().replace(/^#/, "").replace(stripPrefixes, "");
    if (!cleaned || !/^[a-zA-Z0-9-]+$/.test(cleaned)) {
      return null;
    }
    return cleaned;
  }

  function resolvePatientByCode(rawCode: string): any | null {
    const clean = normalizeScanCode(rawCode, /^PAT[-:]/i);
    if (!clean) return null;

    let patient = db
      .prepare("SELECT * FROM patients WHERE LOWER(id) = LOWER(?)")
      .get(clean) as any;

    if (!patient && clean.length >= 8) {
      patient = db
        .prepare("SELECT * FROM patients WHERE LOWER(id) LIKE ? ORDER BY created_at DESC LIMIT 1")
        .get(`${clean.toLowerCase()}%`) as any;
    }
    return patient || null;
  }

  function resolveReferralByCode(rawCode: string): any | null {
    const clean = normalizeScanCode(rawCode, /^(?:AV|REF)[-:]/i);
    if (!clean) return null;

    let referral = db
      .prepare(
        `
      SELECT r.*, p.name as patient_name, p.age, p.gender 
      FROM referrals r 
      JOIN patients p ON r.patient_id = p.id 
      WHERE LOWER(r.token) = LOWER(?)
    `
      )
      .get(clean) as any;

    if (!referral && clean.length >= 8) {
      referral = db
        .prepare(
          `
        SELECT r.*, p.name as patient_name, p.age, p.gender 
        FROM referrals r 
        JOIN patients p ON r.patient_id = p.id 
        WHERE LOWER(r.token) LIKE ?
        ORDER BY r.created_at DESC
        LIMIT 1
      `
        )
        .get(`${clean.toLowerCase()}%`) as any;
    }

    return referral || null;
  }

  app.get("/api/patients/:id", (req, res) => {
    const patient = resolvePatientByCode(req.params.id);
    if (!patient) return res.status(404).json({ error: "Patient not found" });
    res.json(patient);
  });

  app.get("/api/patients/:id/dossier", (req, res) => {
    const patient = resolvePatientByCode(req.params.id);
    if (!patient) return res.status(404).json({ error: "Patient not found" });

    const records = db
      .prepare("SELECT * FROM health_records WHERE patient_id = ? ORDER BY created_at DESC")
      .all(patient.id) as any[];

    const referrals = db
      .prepare("SELECT * FROM referrals WHERE patient_id = ? ORDER BY created_at DESC")
      .all(patient.id) as any[];

    const historyStmt = db.prepare(
      "SELECT * FROM referral_history WHERE referral_id = ? ORDER BY created_at DESC"
    );

    const referralsWithHistory = referrals.map((r) => ({
      ...r,
      history: historyStmt.all(r.id),
    }));

    const pendingReferrals = referralsWithHistory.filter((r) => r.status === "pending").length;
    const completedReferrals = referralsWithHistory.filter((r) => r.status === "completed").length;
    const hospitalsVisited = Array.from(
      new Set(
        referralsWithHistory
          .map((r) => (r.to_hospital || "").trim())
          .filter(Boolean)
      )
    );

    const activityDates = [
      ...records.map((r) => r.created_at),
      ...referralsWithHistory.map((r) => r.created_at),
    ]
      .filter(Boolean)
      .sort((a, b) => new Date(b).getTime() - new Date(a).getTime());

    res.json({
      patient,
      records,
      referrals: referralsWithHistory,
      summary: {
        totalRecords: records.length,
        totalReferrals: referralsWithHistory.length,
        pendingReferrals,
        completedReferrals,
        lastVisitAt: activityDates[0] || patient.created_at || null,
        hospitalsVisited,
      },
    });
  });

  const handleUpdatePatient = (req: express.Request, res: express.Response) => {
    const existing = resolvePatientByCode(req.params.id);
    if (!existing) return res.status(404).json({ error: "Patient not found" });

    const {
      name,
      age,
      gender,
      contact,
      address,
      blood_group,
      allergies,
      chronic_conditions,
      emergency_contact,
      vitals,
      abha_id,
      notes,
    } = req.body;

    const nextName = typeof name === "string" && name.trim() ? name.trim() : existing.name;
    const nextAge = age !== undefined && !Number.isNaN(Number(age)) ? Number(age) : existing.age;
    const nextGender = typeof gender === "string" && gender.trim() ? gender.trim() : existing.gender;

    db.prepare(
      `UPDATE patients
       SET name = ?, age = ?, gender = ?, contact = ?, address = ?,
           blood_group = ?, allergies = ?, chronic_conditions = ?,
           emergency_contact = ?, vitals = ?, abha_id = ?, notes = ?
       WHERE id = ?`
    ).run(
      nextName,
      nextAge,
      nextGender,
      typeof contact === "string" ? contact.trim() : existing.contact || "",
      typeof address === "string" ? address.trim() : existing.address || "",
      typeof blood_group === "string" ? blood_group.trim() : existing.blood_group || "",
      typeof allergies === "string" ? allergies.trim() : existing.allergies || "",
      typeof chronic_conditions === "string" ? chronic_conditions.trim() : existing.chronic_conditions || "",
      typeof emergency_contact === "string" ? emergency_contact.trim() : existing.emergency_contact || "",
      typeof vitals === "string" ? vitals.trim() : existing.vitals || "",
      typeof abha_id === "string" ? abha_id.trim() : existing.abha_id || "",
      typeof notes === "string" ? notes.trim() : existing.notes || "",
      existing.id
    );

    upsertPatientInFts(existing.id);
    const updated = db.prepare("SELECT * FROM patients WHERE id = ?").get(existing.id);
    res.json(updated);
  };

  app.put("/api/patients/:id", handleUpdatePatient);
  app.patch("/api/patients/:id", handleUpdatePatient);

  app.get("/api/patients/:id/records", (req, res) => {
    const patient = resolvePatientByCode(req.params.id);
    const patientId = patient ? patient.id : req.params.id;
    const records = db
      .prepare("SELECT * FROM health_records WHERE patient_id = ? ORDER BY created_at DESC")
      .all(patientId);
    res.json(records);
  });

  app.post("/api/records", (req, res) => {
    const { patient_id, doctor_id, diagnosis, prescription, reports } = req.body;
    if (!patient_id || !diagnosis) {
      return res.status(400).json({ error: "patient_id and diagnosis are required" });
    }
    const id = uuidv4();
    const serializedReports = typeof reports === "string" ? reports : JSON.stringify(reports || "");
    db.prepare(
      "INSERT INTO health_records (id, patient_id, doctor_id, diagnosis, prescription, reports) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, patient_id, doctor_id || "DOC-001", diagnosis, prescription || "", serializedReports);
    upsertRecordInFts(id);
    res.json({ id, patient_id, diagnosis });
  });

  app.post("/api/referrals", (req, res) => {
    const { patient_id, from_hospital, to_hospital, reason } = req.body;
    if (!patient_id || !to_hospital) {
      return res.status(400).json({ error: "patient_id and to_hospital are required" });
    }
    const id = uuidv4();
    const token = uuidv4();
    db.prepare(
      "INSERT INTO referrals (id, patient_id, from_hospital, to_hospital, reason, token) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, patient_id, from_hospital || "Rural PHC Center", to_hospital, reason || "", token);

    db.prepare("INSERT INTO referral_history (id, referral_id, status) VALUES (?, ?, ?)").run(
      uuidv4(),
      id,
      "pending"
    );
    upsertReferralInFts(id);

    res.json({ id, token });
  });

  app.get("/api/referrals/:token", (req, res) => {
    const referral = resolveReferralByCode(req.params.token);

    if (!referral) return res.status(404).json({ error: "Referral not found" });

    const records = db
      .prepare("SELECT * FROM health_records WHERE patient_id = ? ORDER BY created_at DESC LIMIT 5")
      .all(referral.patient_id);
    const history = db
      .prepare("SELECT * FROM referral_history WHERE referral_id = ? ORDER BY created_at DESC")
      .all(referral.id);
    res.json({ referral, records, history });
  });

  app.patch("/api/referrals/:token/status", (req, res) => {
    const { status } = req.body;
    if (!["pending", "completed"].includes(status)) {
      return res.status(400).json({ error: "Invalid status value" });
    }
    const referral = resolveReferralByCode(req.params.token);
    if (!referral) {
      return res.status(404).json({ error: "Referral not found" });
    }

    db.prepare("UPDATE referrals SET status = ? WHERE id = ?").run(status, referral.id);
    db.prepare("INSERT INTO referral_history (id, referral_id, status) VALUES (?, ?, ?)").run(
      uuidv4(),
      referral.id,
      status
    );
    upsertReferralInFts(referral.id);

    res.json({ success: true });
  });

  return app;
}
