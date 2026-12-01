import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import Database from "better-sqlite3";
import { v4 as uuidv4 } from "uuid";

const db = new Database("arogya_vahini.db");
db.pragma("journal_mode = WAL");

// Initialize Database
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
    reports TEXT, -- JSON string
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
    console.log(`Syncing FTS5 search index (${ftsCount} -> ${totalEntities} documents)...`);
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
    console.log("FTS5 search index sync complete.");
  }
}

function buildSafeFtsQuery(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, "");
  if (!cleaned) return null;
  const tokens = cleaned
    .split(/[\s,;]+/)
    .map((t) => t.replace(/["*^():+\-\\/{}[\]~]/g, "").trim())
    .filter((t) => t.length > 0);
  if (tokens.length === 0) return null;
  // Prefix matching on every term with safe double-quoting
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

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Seed Patients & Referrals if empty
  const patientCount = (db.prepare("SELECT COUNT(*) as count FROM patients").get() as any).count;
  if (patientCount < 10) {
    console.log("Seeding 850+ records for demonstration...");
    const insertPatient = db.prepare(
      "INSERT INTO patients (id, name, age, gender, contact, address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    const insertReferral = db.prepare(
      "INSERT INTO referrals (id, patient_id, from_hospital, to_hospital, reason, status, token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const insertHistory = db.prepare(
      "INSERT INTO referral_history (id, referral_id, status, created_at) VALUES (?, ?, ?, ?)"
    );

    const names = [
      "Aarav",
      "Aditi",
      "Arjun",
      "Ananya",
      "Bhavya",
      "Chaitanya",
      "Deepika",
      "Esha",
      "Gautam",
      "Ishani",
      "Kabir",
      "Meera",
      "Nikhil",
      "Pooja",
      "Rohan",
      "Sanya",
      "Vihaan",
      "Zoya",
    ];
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
      for (let i = 0; i < 850; i++) {
        const pId = uuidv4();
        const name = `${names[i % names.length]} ${String.fromCharCode(65 + (i % 26))}.`;
        const age = 18 + (i % 60);
        const gender = i % 2 === 0 ? "Male" : "Female";
        const date = new Date(Date.now() - Math.random() * 1000 * 60 * 60 * 24 * 30).toISOString();

        insertPatient.run(
          pId,
          name,
          age,
          gender,
          `98765${i.toString().padStart(5, "0")}`,
          `${i % 100} Main St, Village ${Math.floor(i / 10)}`,
          date
        );

        if (i < 460) {
          const rId = uuidv4();
          const status = i < 120 ? "pending" : "completed";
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
            const cDate = new Date(new Date(rDate).getTime() + 1000 * 60 * 60 * 24).toISOString();
            insertHistory.run(uuidv4(), rId, "completed", cDate);
          }
        }
      }
    })();
    console.log("Seeding complete.");
  }

  // Seed Health Records if empty so clinical search is immediately populated
  const recordCount = (db.prepare("SELECT COUNT(*) as count FROM health_records").get() as any).count;
  if (recordCount === 0) {
    const samplePatients = db.prepare("SELECT id, created_at FROM patients ORDER BY created_at DESC LIMIT 180").all() as any[];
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
      console.log(`Seeded ${samplePatients.length} clinical health records.`);
    }
  }

  // Ensure FTS5 index is synchronized with all database records
  syncSearchIndexIfNeeded();

  // --- Search Engine Endpoints ---

  app.get("/api/search/suggest", (req, res) => {
    const rawQ = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!rawQ) {
      const hospitals = db
        .prepare("SELECT DISTINCT to_hospital as name, COUNT(*) as count FROM referrals GROUP BY to_hospital ORDER BY count DESC LIMIT 5")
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
      .prepare("SELECT id, name, age, gender, address, contact FROM patients WHERE name LIKE ? OR contact LIKE ? OR address LIKE ? OR id LIKE ? ORDER BY created_at DESC LIMIT 4")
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
    const type = typeof req.query.type === "string" && ["all", "patients", "referrals", "records"].includes(req.query.type)
      ? (req.query.type as "all" | "patients" | "referrals" | "records")
      : "all";
    const statusFilter = typeof req.query.status === "string" && ["all", "pending", "completed"].includes(req.query.status)
      ? req.query.status
      : "all";
    const genderFilter = typeof req.query.gender === "string" && ["all", "Male", "Female", "Other"].includes(req.query.gender)
      ? req.query.gender
      : "all";
    const hospitalFilter = typeof req.query.hospital === "string" ? req.query.hospital.trim() : "";
    const ageMin = req.query.ageMin !== undefined && req.query.ageMin !== "" ? Math.max(0, Number(req.query.ageMin)) : null;
    const ageMax = req.query.ageMax !== undefined && req.query.ageMax !== "" ? Math.min(150, Number(req.query.ageMax)) : null;
    const sort = typeof req.query.sort === "string" && ["relevance", "newest", "name"].includes(req.query.sort)
      ? req.query.sort
      : "relevance";
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const offset = Math.max(0, Number(req.query.offset) || 0);

    const ftsQuery = rawQ ? buildSafeFtsQuery(rawQ) : null;
    const likeFallback = rawQ ? `%${rawQ.replace(/^#/, "")}%` : null;

    // Fetch matching entities per category with parameterized queries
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
      // Primary FTS5 BM25 ranked search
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

      // Substring fallback if FTS5 prefix found nothing (e.g., partial phone suffix or mid-token search)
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
          .all(likeFallback, likeFallback, likeFallback, likeFallback, likeFallback, likeFallback, ...referralParams) as any[];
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
      // Non-FTS fallback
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
      // Browse mode (no query text, only filters or recent items)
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

    // When status or hospital filter is active during a text search, narrow patient/record lists cleanly
    // so only referral results appear if the user explicitly filtered by referral status/hospital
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

    // Facet summaries across all hospitals & statuses
    const hospitalsList = (
      db.prepare("SELECT DISTINCT to_hospital FROM referrals WHERE to_hospital IS NOT NULL ORDER BY to_hospital ASC").all() as any[]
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

  // --- Existing & Enhanced REST Routes ---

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

  app.get("/api/stats", (req, res) => {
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

  app.post("/api/patients", (req, res) => {
    const { name, age, gender, contact, address } = req.body;
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "Patient name is required" });
    }
    const id = uuidv4();
    const numericAge = Number(age) || 0;
    db.prepare("INSERT INTO patients (id, name, age, gender, contact, address) VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, name.trim(), numericAge, gender || "Other", contact || "", address || "");
    upsertPatientInFts(id);
    res.json({ id, name: name.trim(), age: numericAge, gender, contact, address });
  });

  app.get("/api/patients/:id/records", (req, res) => {
    const records = db
      .prepare("SELECT * FROM health_records WHERE patient_id = ? ORDER BY created_at DESC")
      .all(req.params.id);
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
    const referral = db
      .prepare(
        `
      SELECT r.*, p.name as patient_name, p.age, p.gender 
      FROM referrals r 
      JOIN patients p ON r.patient_id = p.id 
      WHERE r.token = ?
    `
      )
      .get(req.params.token) as any;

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
    const referral = db.prepare("SELECT id FROM referrals WHERE token = ?").get(req.params.token) as any;

    if (referral) {
      db.prepare("UPDATE referrals SET status = ? WHERE token = ?").run(status, req.params.token);
      db.prepare("INSERT INTO referral_history (id, referral_id, status) VALUES (?, ?, ?)").run(
        uuidv4(),
        referral.id,
        status
      );
      upsertReferralInFts(referral.id);
    }

    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
