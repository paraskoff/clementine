/* Default reference rules and sample checkup measurements for the BioMarkers app. */

const DEFAULT_REFS = [
  { id: "ref_hdl_def", marker: "HDL-C", lab: "default", unit: "mmol/L", valid_from: "2020-01-01", panel: "Lipids", risk_low: 1.03, optimal_low: 1.55, optimal_high: null, risk_high: null, notes: "ESC/ATP III risk (<1.03) vs protective (>=1.55) cutoffs" },
  { id: "ref_hdl_syn", marker: "HDL-C", lab: "Synevo", unit: "mmol/L", valid_from: "2020-01-01", panel: "Lipids", risk_low: 1.03, optimal_low: 1.55, optimal_high: null, risk_high: null, notes: "Synevo lipid panel reference" },
  { id: "ref_hdl_cib", marker: "HDL-C", lab: "Cibalab", unit: "mmol/L", valid_from: "2020-01-01", panel: "Lipids", risk_low: 1.00, optimal_low: 1.45, optimal_high: null, risk_high: null, notes: "Cibalab male reference range" },
  { id: "ref_ldl_def", marker: "LDL-C", lab: "default", unit: "mmol/L", valid_from: "2020-01-01", panel: "Lipids", risk_low: null, optimal_low: null, optimal_high: 3.00, risk_high: 4.10, notes: "Optimal <=3.00; borderline 3.01-4.10; high >4.10" },
  { id: "ref_ldl_cib", marker: "LDL-C", lab: "Cibalab", unit: "mmol/L", valid_from: "2020-01-01", panel: "Lipids", risk_low: null, optimal_low: null, optimal_high: 2.60, risk_high: 4.10, notes: "Stricter Cibalab upper optimal bound" },
  { id: "ref_tg_def", marker: "Triglycerides", lab: "default", unit: "mmol/L", valid_from: "2020-01-01", panel: "Lipids", risk_low: null, optimal_low: null, optimal_high: 1.70, risk_high: 2.26, notes: "Optimal <=1.70; borderline 1.71-2.26; high >2.26" },
  { id: "ref_tc_def", marker: "Total Cholesterol", lab: "default", unit: "mmol/L", valid_from: "2020-01-01", panel: "Lipids", risk_low: null, optimal_low: null, optimal_high: 5.20, risk_high: 6.20, notes: "Desirable <5.20 mmol/L" },
  { id: "ref_apob_def", marker: "ApoB", lab: "default", unit: "g/L", valid_from: "2020-01-01", panel: "Lipids", risk_low: null, optimal_low: null, optimal_high: 0.90, risk_high: 1.20, notes: "Cardiovascular risk target <0.90 g/L" },
  { id: "ref_glu_def", marker: "Fasting Glucose", lab: "default", unit: "mmol/L", valid_from: "2020-01-01", panel: "Metabolic", risk_low: 3.00, optimal_low: 3.90, optimal_high: 5.50, risk_high: 6.90, notes: "Standard fasting plasma glucose range" },
  { id: "ref_glu_syn", marker: "Fasting Glucose", lab: "Synevo", unit: "mmol/L", valid_from: "2020-01-01", panel: "Metabolic", risk_low: 3.00, optimal_low: 3.90, optimal_high: 5.50, risk_high: 6.90, notes: "Synevo enzymatic hexokinase" },
  { id: "ref_glu_cib", marker: "Fasting Glucose", lab: "Cibalab", unit: "mmol/L", valid_from: "2020-01-01", panel: "Metabolic", risk_low: 3.00, optimal_low: 3.80, optimal_high: 6.10, risk_high: 6.90, notes: "Cibalab upper normal limit 6.10" },
  { id: "ref_hba1c_def", marker: "HbA1c", lab: "default", unit: "%", valid_from: "2020-01-01", panel: "Metabolic", risk_low: null, optimal_low: 4.0, optimal_high: 5.6, risk_high: 6.4, notes: "Normal <5.7%; prediabetes 5.7-6.4%" },
  { id: "ref_ins_def", marker: "Fasting Insulin", lab: "default", unit: "mIU/L", valid_from: "2020-01-01", panel: "Metabolic", risk_low: null, optimal_low: 2.0, optimal_high: 10.0, risk_high: 24.9, notes: "Optimal fasting insulin 2-10 mIU/L" },
  { id: "ref_alt_def", marker: "ALT", lab: "default", unit: "U/L", valid_from: "2020-01-01", panel: "Liver", risk_low: null, optimal_low: null, optimal_high: 41.0, risk_high: 80.0, notes: "Alanine aminotransferase" },
  { id: "ref_ast_def", marker: "AST", lab: "default", unit: "U/L", valid_from: "2020-01-01", panel: "Liver", risk_low: null, optimal_low: null, optimal_high: 40.0, risk_high: 80.0, notes: "Aspartate aminotransferase" },
  { id: "ref_ggt_def", marker: "GGT", lab: "default", unit: "U/L", valid_from: "2020-01-01", panel: "Liver", risk_low: null, optimal_low: null, optimal_high: 60.0, risk_high: 100.0, notes: "Gamma-glutamyl transferase" },
  { id: "ref_cr_def", marker: "Creatinine", lab: "default", unit: "umol/L", valid_from: "2020-01-01", panel: "Kidney", risk_low: 62.0, optimal_low: 62.0, optimal_high: 106.0, risk_high: 130.0, notes: "Adult male serum creatinine" },
  { id: "ref_egfr_def", marker: "eGFR", lab: "default", unit: "mL/min", valid_from: "2020-01-01", panel: "Kidney", risk_low: 60.0, optimal_low: 90.0, optimal_high: null, risk_high: null, notes: "Optimal >=90 mL/min/1.73m2" },
  { id: "ref_ua_def", marker: "Uric Acid", lab: "default", unit: "umol/L", valid_from: "2020-01-01", panel: "Metabolic", risk_low: 200.0, optimal_low: 202.0, optimal_high: 416.0, risk_high: 480.0, notes: "Adult male uric acid" },
  { id: "ref_crp_def", marker: "hs-CRP", lab: "default", unit: "mg/L", valid_from: "2020-01-01", panel: "Inflammation", risk_low: null, optimal_low: null, optimal_high: 1.0, risk_high: 3.0, notes: "Low CV risk <1.0; average 1.0-3.0; high >3.0" },
  { id: "ref_tsh_def", marker: "TSH", lab: "default", unit: "mIU/L", valid_from: "2020-01-01", panel: "Thyroid", risk_low: 0.27, optimal_low: 0.40, optimal_high: 4.20, risk_high: 5.50, notes: "Thyroid-stimulating hormone" },
  { id: "ref_vitd_def", marker: "Vitamin D (25-OH)", lab: "default", unit: "nmol/L", valid_from: "2020-01-01", panel: "Vitamins", risk_low: 50.0, optimal_low: 75.0, optimal_high: 150.0, risk_high: 250.0, notes: "Sufficient 75-150 nmol/L (30-60 ng/mL)" },
  { id: "ref_b12_def", marker: "Vitamin B12", lab: "default", unit: "pmol/L", valid_from: "2020-01-01", panel: "Vitamins", risk_low: 145.0, optimal_low: 250.0, optimal_high: 650.0, risk_high: null, notes: "Serum cobalamin" },
  { id: "ref_fer_def", marker: "Ferritin", lab: "default", unit: "ug/L", valid_from: "2020-01-01", panel: "Iron", risk_low: 30.0, optimal_low: 50.0, optimal_high: 300.0, risk_high: 400.0, notes: "Adult male iron stores" },
  { id: "ref_hgb_def", marker: "Hemoglobin", lab: "default", unit: "g/L", valid_from: "2020-01-01", panel: "CBC", risk_low: 130.0, optimal_low: 135.0, optimal_high: 175.0, risk_high: 185.0, notes: "Adult male hemoglobin" }
];

const DEFAULT_METRICS = [
  { id: "m_1", date: "2025-11-14", lab: "Synevo", marker: "HDL-C", value: 1.25, unit: "mmol/L", fasting: true, notes: "Baseline checkup" },
  { id: "m_2", date: "2025-11-14", lab: "Synevo", marker: "LDL-C", value: 3.20, unit: "mmol/L", fasting: true, notes: "Baseline checkup" },
  { id: "m_3", date: "2025-11-14", lab: "Synevo", marker: "Triglycerides", value: 0.92, unit: "mmol/L", fasting: true, notes: "Baseline checkup" },
  { id: "m_4", date: "2025-11-14", lab: "Synevo", marker: "Fasting Glucose", value: 5.10, unit: "mmol/L", fasting: true, notes: "Baseline checkup" },
  { id: "m_5", date: "2025-11-14", lab: "Synevo", marker: "Vitamin D (25-OH)", value: 62.0, unit: "nmol/L", fasting: true, notes: "Late autumn" },
  { id: "m_6", date: "2026-05-20", lab: "Cibalab", marker: "HDL-C", value: 1.50, unit: "mmol/L", fasting: true, notes: "Improved after diet changes" },
  { id: "m_7", date: "2026-05-20", lab: "Cibalab", marker: "LDL-C", value: 2.40, unit: "mmol/L", fasting: true, notes: "Improved after diet changes" },
  { id: "m_8", date: "2026-05-20", lab: "Cibalab", marker: "Triglycerides", value: 0.85, unit: "mmol/L", fasting: true, notes: "" },
  { id: "m_9", date: "2026-05-20", lab: "Cibalab", marker: "Fasting Glucose", value: 5.70, unit: "mmol/L", fasting: true, notes: "Within Cibalab range" },
  { id: "m_10", date: "2026-05-20", lab: "Cibalab", marker: "Vitamin D (25-OH)", value: 94.0, unit: "nmol/L", fasting: true, notes: "After D3+K2 supplementation" }
];

const DEFAULT_MONITORED = ["HDL-C", "LDL-C", "Triglycerides", "Fasting Glucose", "Vitamin D (25-OH)"];