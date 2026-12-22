import test from 'node:test';
import assert from 'node:assert/strict';

import { calculateLinearRegression } from '../components/ProveSection';
import {
  calculateAutomatedUncertainty,
  getUncertaintyModelDiagnostics,
  checkIfValueBelowLOQ,
  computeUpdatedResultRow,
  isQualitativeOrBelowLoqResult
} from '../components/AccettazioneSection';
import {
  calcolaSommaIdrocarburiTotali,
  isValueLowerThanLoq
} from '../utils/idrocarburiTotali';
import {
  evaluateFormula,
  extractVariablesFromFormula
} from '../utils/mathLims';
import {
  verifyOperatorPassword,
  hashOperatorPasswordSync,
  getTechnicalSigners,
  getDepartmentSigners
} from '../utils/limsHelpers';
import {
  getOperatorQualificationLabel,
  getOperatorQualificationsList,
  deduplicateRoleLabels,
  sanitizeOperatorsList
} from '../utils/operatorSanitizer';
import { computeRdpDiff } from '../utils/rdpDiff';
import { evaluateRdpPreEmissionChecklist } from '../utils/rdpPreEmissionCheck';
import {
  isRdpApprovedForEmission,
  getRdpEmissionStage,
  isSamplingByClient,
  getEffectiveRdpEmissionDate,
  computeRdpIntegrityHash
} from '../utils/rdpComplianceDt09';
import {
  evaluateWeekendBackupReminder,
  BackupRegistryEntry
} from '../utils/backupRegistry';
import {
  computeReagenteResidualValuation,
  computeMagazzinoValuationSummary,
  calculateDilutionC2,
  findDuplicateReagenteProgressivo,
  getNextUniqueReagenteProgressivo
} from '../utils/reagentarioValuation';
import {
  computeMultiPackageTotals,
  computePackageVatBreakdown,
  computeVatBreakdownFromGross,
  resolveQuoteItemCategory,
  groupQuoteItemsByCategory,
  computeQuoteCategoryTotals,
  extractQuoteMatrixBuckets,
  detectSelectedQuoteMatrix,
  computeSelectedSampleTotalFromQuote,
  moveArrayItem,
  reorderSubsetInArray,
  reorderCategoryGroupsInArray,
  resolveOrderedPackageProveIds
} from '../utils/preventiviPacchettiTotals';
import {
  FATTURAZIONE_START_DATE,
  normalizeDateToIso,
  isDateFromBillingStart,
  isPraticaFromBillingStart,
  getDefaultBillingInvoiceDate,
  isFatturazioneAdmin
} from '../utils/fatturazioneHelpers';
import {
  isIntermediaryClientType,
  doesPreventivoMatchAcceptanceContext,
  resolveClientsWhenSelectingPreventivo,
  shouldKeepSelectedPreventivoOnPayerChange,
  buildBillingPracticeReferenceNote
} from '../utils/intermediarioPreventivoHelpers';
import {
  BUILTIN_PLACEHOLDER_CONTRACT_TEXT,
  BUILTIN_LEGACY_BIOCHEM_PRIVACY_TEXT,
  isBuiltinPlaceholderSetting,
  shouldRemoteOverwriteLocalSetting,
  recoverContractPrivacyFromPreventivi
} from '../utils/contractPrivacyPersistence';
import {
  getProvaExactSignature,
  analyzeExactDuplicateProve,
  applyProveIdRemapToRelations,
  deduplicateProveForSelection
} from '../utils/proveDeduplicator';
import {
  CLAUSE_OPTION_DEFAULTS,
  readStoredStringArray,
  markLocalSettingModified,
  markLocalSettingSynced,
  isLocalSettingDirty,
  getLocalSettingTimestamp,
  shouldKeepLocalOverRemoteSetting
} from '../utils/clauseArchivePersistence';
import {
  calculateMicrobiologiaDiluizioni,
  roundIso7218TwoSigFigs,
  formatIso7218Scientific,
  parseScientificOrNumericValue
} from '../utils/microbiologiaDiluizioni';
import { Operator, AccettazioneCampione, Prova } from '../types';

test('1. Modello EURACHEM QUAM App. E.5: regressione lineare sui quadrati xi^2 vs u^2(xi) e incertezza RdP', () => {
  // Costruiamo 3 punti che seguono esattamente la legge u^2(x) = 0.0004 + 0.01 * x^2
  // Punto 1: x = 1.0 -> x^2 = 1.0  -> u^2 = 0.0104 -> u = sqrt(0.0104)
  // Punto 2: x = 2.0 -> x^2 = 4.0  -> u^2 = 0.0404 -> u = sqrt(0.0404)
  // Punto 3: x = 5.0 -> x^2 = 25.0 -> u^2 = 0.2504 -> u = sqrt(0.2504)
  const punti = [
    { concentrazione: 1.0, incertezza: Math.sqrt(0.0104) },
    { concentrazione: 2.0, incertezza: Math.sqrt(0.0404) },
    { concentrazione: 5.0, incertezza: Math.sqrt(0.2504) }
  ];

  const reg = calculateLinearRegression(punti);
  assert.ok(reg, 'La regressione deve essere calcolata con 3 punti');
  assert.ok(Math.abs(reg.m - 0.01) < 1e-7, `Pendenza attesa 0.01, ottenuta ${reg.m}`);
  assert.ok(Math.abs(reg.q - 0.0004) < 1e-7, `Intercetta attesa 0.0004, ottenuta ${reg.q}`);
  assert.ok(Math.abs(reg.r2 - 1.0) < 1e-7, `R^2 atteso 1.0, ottenuto ${reg.r2}`);

  // Calcolo automatico su un risultato x = 3.00:
  // u(3) = sqrt(0.0004 + 9 * 0.01) = sqrt(0.0904) = 0.3006659 -> ± 0.30
  // % = (0.3006659 / 3) * 100 = 10.022% -> 10.02%
  const autoRes = calculateAutomatedUncertainty('3.00', punti);
  assert.ok(autoRes, 'Il calcolo automatico incertezza deve restituire un risultato');
  assert.equal(autoRes.incertezza, '± 0.30');
  assert.equal(autoRes.incertezzaPercentuale, '10.02%');

  // Con un solo punto la retta non esiste, quindi non deve calcolare dalla retta
  const singlePoint = calculateAutomatedUncertainty('3.00', [{ concentrazione: 1.0, incertezza: 0.1 }]);
  assert.equal(singlePoint, null);
});

test('2. Diagnostica di applicabilità del modello EURACHEM (estrapolazione, 2 punti, radicando negativo)', () => {
  const twoPoints = [
    { concentrazione: 1.0, incertezza: 0.1 },
    { concentrazione: 5.0, incertezza: 0.5 }
  ];

  const diagInside = getUncertaintyModelDiagnostics('2.5', twoPoints);
  assert.ok(diagInside);
  assert.equal(diagInside.puntiInsufficienti, true);
  assert.equal(diagInside.fuoriIntervallo, null);
  assert.equal(diagInside.radicandoNonValido, false);

  const diagBelow = getUncertaintyModelDiagnostics('0.2', twoPoints);
  assert.ok(diagBelow);
  assert.equal(diagBelow.fuoriIntervallo, 'sotto');

  const diagAbove = getUncertaintyModelDiagnostics('8.0', twoPoints);
  assert.ok(diagAbove);
  assert.equal(diagAbove.fuoriIntervallo, 'sopra');
});

test('3. Regola LOQ e Somma Idrocarburi Totali / Trialometani (<= LOQ -> LOQ/2, incertezza solo per quantificati)', () => {
  assert.equal(checkIfValueBelowLOQ('0.004', '0.01'), '≤ 0.01');
  assert.equal(checkIfValueBelowLOQ('< 0.01', '0.01'), '≤ 0.01');
  assert.equal(checkIfValueBelowLOQ('0.025', '0.01'), '0.025');
  assert.equal(isValueLowerThanLoq('≤ 0.01', '0.01'), true);

  // 2 composti sotto LOQ (0.01 -> sommati come 0.005 ciascuno, incertezza 0)
  // 2 composti sopra LOQ (0.020 ± 0.003 e 0.030 ± 0.004)
  // Somma attesa = 0.005 + 0.005 + 0.020 + 0.030 = 0.060
  // Incertezza attesa = 0.003 + 0.004 = ± 0.007
  const res = calcolaSommaIdrocarburiTotali([
    { nome: 'Bromoformio', valoreRilevato: '≤ 0.01', loq: '0.01', incertezza: '± 0.002' },
    { nome: 'Cloroformio', valoreRilevato: '0.004', loq: '0.01', incertezza: '± 0.002' },
    { nome: 'Bromodiclorometano', valoreRilevato: '0.020', loq: '0.01', incertezza: '± 0.003' },
    { nome: 'Dibromoclorometano', valoreRilevato: '0.030', loq: '0.01', incertezza: '± 0.004' }
  ], 3);

  assert.equal(res.quantiSottoLoq, 2);
  assert.equal(res.quantiSopraLoq, 2);
  assert.equal(res.sommaConcentrazioneFormatted, '0.060');
  assert.equal(res.sommaIncertezzaFormatted, '± 0.007');
});

test('4. Valutatore matematico del Quaderno di Laboratorio (mathLims)', () => {
  const vars = extractVariablesFromFormula('((V1 - V0) * N * 28.02) / P');
  assert.deepEqual(vars, ['V1', 'V0', 'N', 'P']);

  const calc = evaluateFormula('((V1 - V0) * N * 10) / P', [
    { id: '1', simbolo: 'V1', descrizione: 'Volume campione', valore: 12.5 },
    { id: '2', simbolo: 'V0', descrizione: 'Volume bianco', valore: 0.5 },
    { id: '3', simbolo: 'N', descrizione: 'Normalità', valore: 0.1 },
    { id: '4', simbolo: 'P', descrizione: 'Peso', valore: 2.0 }
  ]);
  assert.equal(calc.error, null);
  assert.ok(calc.value !== null && Math.abs(calc.value - 6.0) < 1e-12);
});

test('5. Qualifiche Operatori, Firmatari ISO 17025 e verifica Password di Firma', () => {
  const ops: Operator[] = [
    {
      nome: 'Dott. Carmine Marroccella',
      ruolo: 'Responsabile Tecnico',
      ruoloFirma: 'Responsabile Tecnico & Responsabile di Reparto',
      password: hashOperatorPasswordSync('segreta2026'),
      attivo: true,
      autorizzatoFirma: true,
      isResponsabileTecnico: true,
      isResponsabileReparto: true
    },
    {
      nome: 'Dott. Mario Rossi',
      ruolo: 'Tecnico Chimico',
      password: 'rossiPin',
      attivo: true,
      autorizzatoFirma: false
    }
  ];

  const techSigners = getTechnicalSigners(ops);
  assert.equal(techSigners.length, 1);
  assert.equal(techSigners[0].nome, 'Dott. Carmine Marroccella');

  const deptSigners = getDepartmentSigners(ops);
  assert.equal(deptSigners.length, 1);
  assert.equal(deptSigners[0].nome, 'Dott. Carmine Marroccella');

  assert.deepEqual(getOperatorQualificationsList(ops[0]), ['Responsabile Tecnico', 'Responsabile di Reparto']);
  assert.equal(getOperatorQualificationLabel(ops[0]), 'Responsabile Tecnico & Responsabile di Reparto');

  // Verifica password con hash e password errata (nessun fallback lims123!)
  assert.equal(verifyOperatorPassword('Dott. Carmine Marroccella', 'segreta2026', ops), true);
  assert.equal(verifyOperatorPassword('Dott. Carmine Marroccella', 'lims123', ops), false);
  assert.equal(verifyOperatorPassword('Dott. Mario Rossi', 'rossiPin', ops), true);
  assert.equal(verifyOperatorPassword('Operatore Inesistente', 'lims123', ops), false);
});

test('6. Confronto Revisioni RdP (ISO/IEC 17025 §7.8.8 Diff Side-by-Side)', () => {
  const oldRev = {
    descrizioneCampione: 'Olio EVO Lotto 1',
    risultatiAnalisi: [
      { provaId: 'p1', valoreRilevato: '0.25', incertezza: '± 0.03', unitaMisura: '%', conforme: 'Conforme' as const, operatore: 'Op1', dataAnalisi: '2026-11-20' }
    ]
  };
  const newRev = {
    descrizioneCampione: 'Olio EVO Lotto 1',
    risultatiAnalisi: [
      { provaId: 'p1', valoreRilevato: '0.28', incertezza: '± 0.03', unitaMisura: '%', conforme: 'Conforme' as const, operatore: 'Op1', dataAnalisi: '2026-11-20' }
    ]
  };
  const diff = computeRdpDiff(oldRev, newRev);
  assert.equal(diff.hasChanges, true);
  assert.equal(diff.totalChanges, 1);
});

test('7. Deduplicazione Ruoli e Operatori (case-insensitive, ruoli composti e merge aree di competenza)', () => {
  const cleanedRoles = deduplicateRoleLabels([
    'Responsabile Tecnico',
    'responsabile tecnico',
    'Responsabile Tecnico & Responsabile di Reparto',
    'responsabile di reparto',
    'V.ce Responsabile Tecnico',
    'vice responsabile tecnico',
    'AM',
    'Responsabile Amministrativo'
  ]);
  assert.deepEqual(cleanedRoles, [
    'Responsabile Tecnico',
    'Responsabile di Reparto',
    'Vice Responsabile Tecnico',
    'Responsabile Amministrativo'
  ]);

  const rawOperators: Operator[] = [
    {
      nome: 'Dott. Mario Rossi',
      ruolo: 'Responsabile di Reparto & Responsabile di Reparto',
      password: '123',
      attivo: true,
      areeCompetenza: ['dashboard', 'clienti']
    },
    {
      nome: '  dott.   mario rossi ',
      ruolo: 'Responsabile di Reparto',
      password: '123',
      email: 'mario.rossi@lab.it',
      attivo: true,
      areeCompetenza: ['prove', 'backupDrive']
    }
  ];

  const dedupedOps = sanitizeOperatorsList(rawOperators);
  assert.equal(dedupedOps.length, 1);
  assert.equal(dedupedOps[0].nome, 'Dott. Mario Rossi');
  assert.equal(dedupedOps[0].ruolo, 'Responsabile di Reparto');
  assert.equal(dedupedOps[0].email, 'mario.rossi@lab.it');
  assert.deepEqual(dedupedOps[0].areeCompetenza, ['dashboard', 'clienti', 'prove', 'backupDrive']);
});

test('8. Checklist Automatica Pre-Emissione RdP (ISO/IEC 17025 §7.8)', () => {
  const sampleProve: Prova[] = [
    {
      id: 'p1',
      nome: 'Acidità Oleica',
      categoriaMerceologica: 'Oli',
      metodoAnalitico: 'Reg. CEE 2568/91',
      prezzoListino: 25,
      tempoEsecuzioneGiorni: 2,
      accreditataAccredia: true,
      puntiIncertezza: [
        { concentrazione: 0.1, incertezza: 0.01 },
        { concentrazione: 1.0, incertezza: 0.05 }
      ]
    }
  ];

  const badAcc: AccettazioneCampione = {
    id: 'a1',
    codiceAccettazione: 'ACC-2026-0100',
    dataAccettazione: '2026-11-25',
    dataInizioProva: '2026-11-24', // data precedente all'accettazione!
    dataTermineProva: '2026-11-26',
    descrizioneCampione: 'Olio EVO',
    matrice: 'Olio',
    quantitaCampione: '500 ml',
    statoInArrivo: 'Idoneo',
    intestatarioRapportoClienteId: 'c1',
    destinatarioFatturaClienteId: 'c1',
    analisiStato: 'In Corso',
    risultatiAnalisi: [
      {
        provaId: 'p1',
        valoreRilevato: '0.35',
        incertezza: '',
        unitaMisura: '%',
        conforme: 'Conforme',
        operatore: 'Op1',
        dataAnalisi: '2026-11-25',
        quadernoCalcolo: {
          formula: 'x',
          variabili: [],
          strumentazioneUsata: [
            {
              strumentoId: 's1',
              strumentoNome: 'Bilancia Analitica',
              strumentoCodice: 'BIL-01',
              prossimaTaratura: '2024-01-01' // scaduta!
            }
          ]
        }
      }
    ]
  };

  const report = evaluateRdpPreEmissionChecklist(badAcc, sampleProve, []);
  assert.equal(report.isReadyForEmission, false);
  assert.ok(report.errorCount >= 4, 'Deve rilevare inversione date, firmatario tecnico mancante, strumento scaduto e mancata approvazione DT-09-DL');
  assert.ok(report.warningCount >= 1, 'Deve segnalare incertezza mancante su prova accreditata');
});

test('9. Incertezza automatica N/A per esiti < LOQ o qualitativi e ripristino per valori quantitativi', () => {
  const provaTest: Prova = {
    id: 'p-loq',
    nome: 'Piombo',
    categoriaMerceologica: 'Acque',
    metodoAnalitico: 'EPA 6020B',
    prezzoListino: 30,
    tempoEsecuzioneGiorni: 3,
    limiteQuantificazione: '0.01',
    accreditataAccredia: true
  };

  assert.equal(isQualitativeOrBelowLoqResult('< 0.01', '0.01'), true);
  assert.equal(isQualitativeOrBelowLoqResult('Assente', undefined), true);
  assert.equal(isQualitativeOrBelowLoqResult('0.25', '0.01'), false);

  const rLoq = computeUpdatedResultRow('< 0.01', provaTest, {});
  assert.equal(rLoq.incertezza, 'N/A');

  const rQual = computeUpdatedResultRow('Assente', provaTest, {});
  assert.equal(rQual.incertezza, 'N/A');

  // Tornando a un valore quantitativo, N/A viene pulito automaticamente
  const rQuant = computeUpdatedResultRow('0.25', provaTest, rQual);
  assert.equal(rQuant.incertezza, '');
});

test('10. Diff Revisioni RdP su anagrafica, subappalto e limiti di legge + cross-check strumenti scaduti', () => {
  const oldRev = {
    destinatarioFinale: 'Azienda Alfa S.r.l.',
    descrizioneCampione: 'Acqua Pozzo',
    risultatiAnalisi: [
      {
        provaId: 'p1',
        valoreRilevato: '0.12',
        incertezza: '± 0.02',
        unitaMisura: 'mg/L',
        conforme: 'Conforme' as const,
        eseguitaAllEsterno: false,
        limitiSelezionati: [{ id: 'l1', valore: '0.5', unitaMisura: 'mg/L', norma: 'D.Lgs 18/2023' }]
      }
    ]
  };
  const newRev = {
    destinatarioFinale: 'Azienda Beta S.p.A.',
    descrizioneCampione: 'Acqua Pozzo',
    risultatiAnalisi: [
      {
        provaId: 'p1',
        valoreRilevato: '0.12',
        incertezza: '± 0.02',
        unitaMisura: 'mg/L',
        conforme: 'Conforme' as const,
        eseguitaAllEsterno: true,
        laboratorioEsternoNome: 'Eurofins',
        notaLaboratorioEsterno: 'Guasto strumento',
        limitiSelezionati: [{ id: 'l1', valore: '0.3', unitaMisura: 'mg/L', norma: 'D.Lgs 18/2023' }]
      }
    ]
  };
  const diff = computeRdpDiff(oldRev, newRev);
  assert.equal(diff.hasChanges, true);
  assert.equal(diff.totalChanges, 3, 'Deve rilevare destinatarioFinale, subappalto esterno e limiti di legge');
});

test('11. Microbiologia Diluizioni Decimali (UNI EN ISO 7218): media ponderata, 2 cifre significative e casi speciali', () => {
  assert.equal(roundIso7218TwoSigFigs(16909.09), 17000);
  assert.equal(roundIso7218TwoSigFigs(19420), 19000);
  assert.equal(roundIso7218TwoSigFigs(19500), 20000);
  assert.equal(formatIso7218Scientific(16909.09), '1,7 × 10⁴');

  // Caso standard ISO 7218: due diluizioni consecutive 10^-2 (168) e 10^-3 (18) con V = 1 mL
  // N = (168 + 18) / (1 * (1 + 0.1 * 1) * 0.01) = 186 / 0.011 = 16909.09 -> 17000 (1,7 × 10⁴)
  const stdRes = calculateMicrobiologiaDiluizioni([
    { esponente: -1, piastra1: 'IN' },
    { esponente: -2, piastra1: '168' },
    { esponente: -3, piastra1: '18' },
    { esponente: -4, piastra1: '2' }
  ]);
  assert.equal(stdRes.casoISO, 'normale_media_ponderata');
  assert.equal(stdRes.sommaColonie, 186);
  assert.equal(stdRes.valoreArrotondato, 17000);
  assert.equal(stdRes.risultatoFormattato, '1,7 × 10⁴');
  assert.deepEqual(stdRes.diluizioniRitenute, [-2, -3]);

  // Caso tutte 0 colonie alla 10^-1 -> < 10
  const zeroRes = calculateMicrobiologiaDiluizioni(
    [{ esponente: -1, piastra1: '0' }, { esponente: -2, piastra1: '0' }],
    { formatoNotazione: 'intero' }
  );
  assert.equal(zeroRes.casoISO, 'zero_colonie');
  assert.equal(zeroRes.risultatoFormattato, '< 10');
  assert.equal(zeroRes.incertezzaNonApplicabile, true);

  // Caso conteggio molto basso (< 4 colonie alla 10^-1) -> < 40
  const low4Res = calculateMicrobiologiaDiluizioni(
    [{ esponente: -1, piastra1: '2' }],
    { formatoNotazione: 'intero' }
  );
  assert.equal(low4Res.casoISO, 'presenza_minore_4');
  assert.equal(low4Res.risultatoFormattato, '< 40');
  assert.equal(low4Res.incertezzaNonApplicabile, true);

  // Caso tutte incontabili (> 300 fino a 10^-2) -> > 3,0 × 10⁴
  const tntcRes = calculateMicrobiologiaDiluizioni([
    { esponente: -1, piastra1: 'IN' },
    { esponente: -2, piastra1: '350' }
  ]);
  assert.equal(tntcRes.casoISO, 'incontabile_sopra_max');
  assert.equal(tntcRes.risultatoFormattato, '> 3,0 × 10⁴');
});

test('12. Microbiologia Funzione G² (test di proporzionalità tra diluizioni decimali)', () => {
  // Diluizioni proporzionali: 168 (10^-2) e 18 (10^-3) -> attesi ~169.09 e ~16.91 -> G² ≈ 0.075 <= 3.841
  const propRes = calculateMicrobiologiaDiluizioni([
    { esponente: -2, piastra1: '168' },
    { esponente: -3, piastra1: '18' }
  ]);
  assert.equal(propRes.testGDiluizioni.applicabile, true);
  assert.equal(propRes.testGDiluizioni.gradiLiberta, 1);
  assert.equal(propRes.testGDiluizioni.chiQuadroCritico, 3.841);
  assert.equal(propRes.testGDiluizioni.proporzionale, true);
  assert.ok(propRes.testGDiluizioni.g2 < 0.2, `G² atteso ~0.075, ottenuto ${propRes.testGDiluizioni.g2}`);

  // Diluizioni NON proporzionali: 200 (10^-2) e 50 (10^-3) -> rapporto 4x anziché 10x -> G² > 3.841 (e > 6.635)
  const nonPropRes = calculateMicrobiologiaDiluizioni([
    { esponente: -2, piastra1: '200' },
    { esponente: -3, piastra1: '50' }
  ]);
  assert.equal(nonPropRes.testGDiluizioni.applicabile, true);
  assert.equal(nonPropRes.testGDiluizioni.proporzionale, false);
  assert.ok(nonPropRes.testGDiluizioni.g2 > 20, `G² atteso > 20, ottenuto ${nonPropRes.testGDiluizioni.g2}`);
  assert.equal(nonPropRes.testGDiluizioni.rapportoDiluizioni, 4);

  // Verifica parsing notazione scientifica per confronto limiti RdP e checklist pre-emissione G²
  assert.equal(parseScientificOrNumericValue('1,7 × 10⁴'), 17000);
  assert.equal(parseScientificOrNumericValue('> 3,0 × 10⁴'), 30000);
  assert.equal(parseScientificOrNumericValue('1.5e3'), 1500);

  const microAcc: AccettazioneCampione = {
    id: 'a-micro',
    codiceAccettazione: 'ACC-2026-0999',
    dataAccettazione: '2026-12-01',
    dataInizioProva: '2026-12-01',
    dataTermineProva: '2026-12-03',
    descrizioneCampione: 'Latte Crudo',
    matrice: 'Latte',
    quantitaCampione: '250 mL',
    statoInArrivo: 'Idoneo',
    intestatarioRapportoClienteId: 'c1',
    destinatarioFatturaClienteId: 'c1',
    analisiStato: 'Completato',
    firmatarioReparto1: 'Dott.ssa Bianchi',
    firmatarioTecnico: 'Dott. Lupo',
    risultatiAnalisi: [
      {
        provaId: 'p-cbt',
        valoreRilevato: nonPropRes.risultatoFormattato,
        incertezza: 'N/A',
        unitaMisura: 'UFC/mL',
        quadernoCalcolo: {
          formula: nonPropRes.formulaEsplicita,
          tipoCalcolo: 'microbiologia_diluizioni',
          variabili: [],
          microbiologiaData: {
            config: {
              volumeInoculoMl: 1,
              limiteMinColonie: 10,
              limiteMaxColonie: 300,
              livelloConfidenzaG: '95%',
              formatoNotazione: 'scientifica'
            },
            righe: [
              { esponente: -2, piastra1: '200' },
              { esponente: -3, piastra1: '50' }
            ],
            risultatoCalcolato: nonPropRes
          }
        }
      }
    ]
  };
  const microChecklist = evaluateRdpPreEmissionChecklist(microAcc, [
    {
      id: 'p-cbt',
      nome: 'Carica Batterica Totale',
      categoriaMerceologica: 'Latte',
      metodoAnalitico: 'ISO 4833-1',
      prezzoListino: 20,
      tempoEsecuzioneGiorni: 3,
      accreditataAccredia: true,
      tipoMetodoCalcolo: 'microbiologia_diluizioni'
    }
  ]);
  const g2Item = microChecklist.items.find(i => i.id === 'microbiologia_g2');
  assert.ok(g2Item, 'La checklist pre-emissione deve includere il controllo Funzione G²');
  assert.equal(g2Item?.severity, 'warning');
});

test('13. ACCREDIA DT-09-DL §7.8.1: blocco emissione su Rev. 00 non approvati, bozze e congelamento data/hash', () => {
  const baseAcc: AccettazioneCampione = {
    id: 'a-dt09',
    codiceAccettazione: 'ACC-2026-0709',
    dataAccettazione: '2026-12-01',
    dataInizioProva: '2026-12-02',
    dataTermineProva: '2026-12-04',
    descrizioneCampione: 'Acqua Potabile Rete',
    matrice: 'Acqua',
    quantitaCampione: '1000 mL',
    statoInArrivo: 'Idoneo',
    intestatarioRapportoClienteId: 'c1',
    destinatarioFatturaClienteId: 'c1',
    analisiStato: 'Completato',
    firmatarioReparto1: 'Dott.ssa Rossi',
    firmatarioTecnico: 'Dott. Verdi',
    risultatiAnalisi: [
      { provaId: 'p1', valoreRilevato: '7.2', incertezza: '± 0.1', unitaMisura: 'u pH' }
    ]
  };

  // Non ancora riesaminato né approvato -> NON emissibile
  assert.equal(isRdpApprovedForEmission(baseAcc), false);
  assert.equal(getRdpEmissionStage(baseAcc), 'in_lavorazione');

  // Solo riesaminato tecnicamente -> ancora NON emissibile fino a PIN Responsabile Tecnico
  const reviewedAcc: AccettazioneCampione = {
    ...baseAcc,
    statoEmissioneRdp: 'Riesaminato',
    riesaminatoDa: 'Dott.ssa Rossi',
    dataOraRiesame: '05/12/2026 ore 10:00'
  };
  assert.equal(isRdpApprovedForEmission(reviewedAcc), false);
  assert.equal(getRdpEmissionStage(reviewedAcc), 'riesaminato');

  // Approvato formalmente con data congelata e hash integrità -> EMISSIBILE
  const approvedAcc: AccettazioneCampione = {
    ...reviewedAcc,
    statoEmissioneRdp: 'Approvato',
    statoRevisione: 'Vigente',
    isLocked: true,
    approvatoDa: 'Dott. Verdi',
    ruoloApprovatore: 'Responsabile Tecnico',
    dataOraApprovazione: '05/12/2026 ore 10:15',
    dataEmissioneRdp: '2026-12-05'
  };
  const hash1 = computeRdpIntegrityHash(approvedAcc);
  const hash2 = computeRdpIntegrityHash(approvedAcc);
  assert.equal(hash1, hash2, 'L’impronta di integrità deve essere deterministica');
  assert.ok(hash1.startsWith('DT09-'), 'Il codice integrità deve rispettare il formato DT09-...');
  assert.equal(isRdpApprovedForEmission(approvedAcc), true);
  assert.equal(getRdpEmissionStage(approvedAcc), 'approvato');
  assert.equal(getEffectiveRdpEmissionDate(approvedAcc, '2026-12-20'), '2026-12-05', 'La data di emissione congelata non deve cambiare al variare della data di stampa');

  // Alterazione di un risultato -> hash integrità diverso
  const alteredAcc: AccettazioneCampione = {
    ...approvedAcc,
    risultatiAnalisi: [{ provaId: 'p1', valoreRilevato: '7.9', incertezza: '± 0.1', unitaMisura: 'u pH' }]
  };
  assert.notEqual(computeRdpIntegrityHash(alteredAcc), hash1);

  // Revisione in Bozza -> tassativamente NON emissibile
  const draftRevAcc: AccettazioneCampione = {
    ...approvedAcc,
    revisioneCorrente: 1,
    statoRevisione: 'In Bozza',
    statoEmissioneRdp: 'In Lavorazione',
    isLocked: false
  };
  assert.equal(isRdpApprovedForEmission(draftRevAcc), false);
  assert.equal(getRdpEmissionStage(draftRevAcc), 'bozza_revisione');
});

test('14. ACCREDIA DT-09-DL §7.8.2.2: riconoscimento automatico campionamento a cura del Cliente vs Laboratorio', () => {
  const clientSampled = { campionatoDa: 'A cura del Cliente' } as AccettazioneCampione;
  const emptySampled = { campionatoDa: '' } as AccettazioneCampione;
  const labSampled = { campionatoDa: 'Personale del Laboratorio' } as AccettazioneCampione;
  const agencySampled = { campionatoDa: 'Tecnico Agenzia per lo Sviluppo' } as AccettazioneCampione;

  assert.equal(isSamplingByClient(clientSampled), true);
  assert.equal(isSamplingByClient(emptySampled), true);
  assert.equal(isSamplingByClient(labSampled), false);
  assert.equal(isSamplingByClient(agencySampled), false);
});

test('15. Promemoria Backup del Fine Settimana (Ven-Sab-Dom) e Registro Storico Backup', () => {
  // Mercoledì 2 dicembre 2026 -> giorno feriale: nessun avviso fine settimana
  const wednesday = new Date(2026, 11, 2, 10, 0, 0);
  const stWed = evaluateWeekendBackupReminder([], null, wednesday);
  assert.equal(stWed.isWeekendWindow, false);
  assert.equal(stWed.shouldShowAlert, false);

  // Venerdì 4 dicembre 2026 con ultimo backup della settimana precedente -> avviso ATTIVO
  const friday = new Date(2026, 11, 4, 15, 0, 0);
  const oldBackupDate = new Date(2026, 10, 28, 11, 30, 0);
  const oldEntry: BackupRegistryEntry = {
    id: 'bkp_old',
    dataIso: '2026-11-28',
    dataFormattata: '28/11/2026',
    ora: '11:30',
    giornoSettimana: 'Sabato',
    destinazione: 'PC Locale (File .JSON)',
    fileName: 'LIMS_Backup_2026-11-28_11-30.json',
    operatore: 'Dott. Verdi',
    esito: 'Completato',
    timestampMs: oldBackupDate.getTime()
  };
  const stFriBefore = evaluateWeekendBackupReminder([oldEntry], oldBackupDate.getTime(), friday);
  assert.equal(stFriBefore.isWeekendWindow, true);
  assert.equal(stFriBefore.doneInCurrentWeekend, false);
  assert.equal(stFriBefore.shouldShowAlert, true);

  // Sabato 5 dicembre 2026 dopo aver eseguito il backup venerdì sera -> avviso SPENTO
  const saturday = new Date(2026, 11, 5, 19, 0, 0);
  const friBackupDate = new Date(2026, 11, 4, 18, 0, 0);
  const friEntry: BackupRegistryEntry = {
    ...oldEntry,
    id: 'bkp_fri',
    dataIso: '2026-12-04',
    dataFormattata: '04/12/2026',
    ora: '18:00',
    giornoSettimana: 'Venerdì',
    timestampMs: friBackupDate.getTime()
  };
  const stSatAfter = evaluateWeekendBackupReminder([friEntry, oldEntry], friBackupDate.getTime(), saturday);
  assert.equal(stSatAfter.isWeekendWindow, true);
  assert.equal(stSatAfter.doneInCurrentWeekend, true);
  assert.equal(stSatAfter.shouldShowAlert, false);

  // Domenica 6 dicembre 2026 senza backup nel weekend -> avviso ATTIVO
  const sunday = new Date(2026, 11, 6, 12, 0, 0);
  const stSunBefore = evaluateWeekendBackupReminder([oldEntry], oldBackupDate.getTime(), sunday);
  assert.equal(stSunBefore.isWeekendWindow, true);
  assert.equal(stSunBefore.shouldShowAlert, true);
});

test('16. Reagentario: calcolo Valore Magazzino Stimato vs Valore Effettivo Residuo al netto dei consumi', () => {
  // Flacone 1: caricato 1000 mL a € 100, consumati 300 mL -> 700 mL residui -> € 70.00 (70%)
  const r1 = {
    id: 'r1',
    nome: 'Metanolo HPLC',
    marcaProduttore: 'Merck',
    lotto: 'L1',
    dataScadenza: '2027-01-01',
    quantitaIniziale: 1000,
    quantitaDisponibile: 700,
    unitaMisura: 'ml',
    collocazione: 'Armadio',
    livelloSottoScorta: 200,
    costo: 100
  };
  // Flacone 2 (legacy senza quantitaIniziale ma con ritiro parziale 200 g su 500 g iniziali, costo € 50) -> 300 g residui -> € 30.00 (60%)
  const r2 = {
    id: 'r2',
    nome: 'Sodio Cloruro',
    marcaProduttore: 'Carlo Erba',
    lotto: 'L2',
    dataScadenza: '2027-06-01',
    quantitaDisponibile: 300,
    unitaMisura: 'g',
    collocazione: 'Scaffale',
    livelloSottoScorta: 50,
    costo: 50
  };
  // Flacone 3: esaurito (0 ml su 500 ml, costo € 40) -> valore residuo € 0.00
  const r3 = {
    id: 'r3',
    nome: 'Acido Nitrico',
    marcaProduttore: 'Sigma',
    lotto: 'L3',
    dataScadenza: '2027-06-01',
    quantitaIniziale: 500,
    quantitaDisponibile: 0,
    unitaMisura: 'ml',
    collocazione: 'Acidi',
    livelloSottoScorta: 100,
    costo: 40
  };

  const ritirati = [
    {
      id: 'rr1',
      reagenteId: 'r2',
      nome: 'Sodio Cloruro',
      quantitaRitirata: 200,
      unitaMisura: 'g',
      costoRitirato: 20,
      annoRitiro: 2026,
      dataRitiro: '2026-12-01',
      motivo: 'Consumato'
    }
  ];

  const v1 = computeReagenteResidualValuation(r1, ritirati);
  assert.equal(v1.valoreResiduo, 70);
  assert.equal(v1.percentualeResidua, 70);

  const v2 = computeReagenteResidualValuation(r2, ritirati);
  assert.equal(v2.qtyInizialeEffettiva, 500);
  assert.equal(v2.valoreResiduo, 30);
  assert.equal(v2.percentualeResidua, 60);

  const v3 = computeReagenteResidualValuation(r3, ritirati);
  assert.equal(v3.valoreResiduo, 0);
  assert.equal(v3.percentualeResidua, 0);

  const summary = computeMagazzinoValuationSummary([r1, r2, r3], ritirati);
  assert.equal(summary.totalEstimatedValue, 190);
  assert.equal(summary.totalEffectiveValue, 100);
  assert.equal(summary.totalConsumedValue, 90);
  assert.equal(summary.residualPercentage, 52.6);
});

test('17. Reagentario: calcolo automatico diluizione C1·V1 = C2·V2 (es. 1 mL VOC -> 10 mL Metanolo e conversione µL/mL)', () => {
  // Caso utente: 1 mL di Standard VOC a 2000 µg/mL portato a 10 mL con Metanolo -> 1:10, C2 = 200
  const voc = calculateDilutionC2({
    concentrazioneIniziale: '2000',
    volumePrelevato: '1',
    unitaVolumePrelevato: 'mL',
    volumeFinale: '10',
    unitaVolumeFinale: 'mL'
  });
  assert.equal(voc.valid, true);
  assert.equal(voc.fattoreNumerico, 10);
  assert.equal(voc.fattoreFormattato, '1:10 (10×)');
  assert.equal(voc.concentrazioneFinale, '200');

  // Conversione unità mista: 100 µL (0.1 mL) di 1000 mg/L portati a 10 mL -> 1:100, C2 = 10
  const micro = calculateDilutionC2({
    concentrazioneIniziale: '1000',
    volumePrelevato: '100',
    unitaVolumePrelevato: 'µL',
    volumeFinale: '10',
    unitaVolumeFinale: 'mL'
  });
  assert.equal(micro.valid, true);
  assert.equal(micro.fattoreNumerico, 100);
  assert.equal(micro.concentrazioneFinale, '10');

  // Unità incompatibili (g -> mL): segnala incompatibilità lasciando inserimento manuale C2
  const incompat = calculateDilutionC2({
    concentrazioneIniziale: '100',
    volumePrelevato: '1',
    unitaVolumePrelevato: 'g',
    volumeFinale: '10',
    unitaVolumeFinale: 'mL'
  });
  assert.equal(incompat.valid, false);
  assert.equal(incompat.incompatibileUnita, true);
});

test('18. Reagentario: controllo univocità numero progressivo #nnn (caricamento e modifica)', () => {
  const list = [
    {
      id: 'r1',
      numeroProgressivo: 12,
      nome: 'Acido Cloridrico 37%',
      marcaProduttore: 'Merck',
      lotto: 'L1',
      dataScadenza: '2027-01-01',
      quantitaDisponibile: 1000,
      unitaMisura: 'ml',
      collocazione: 'Acidi',
      livelloSottoScorta: 200
    },
    {
      id: 'r2',
      numeroProgressivo: 15,
      nome: 'Metanolo HPLC',
      marcaProduttore: 'Carlo Erba',
      lotto: 'L2',
      dataScadenza: '2027-01-01',
      quantitaDisponibile: 2500,
      unitaMisura: 'ml',
      collocazione: 'Solventi',
      livelloSottoScorta: 500
    }
  ];

  // Nuovo inserimento con progressivo già usato (#012) -> rileva duplicato
  const dup = findDuplicateReagenteProgressivo(list, '12');
  assert.ok(dup);
  assert.equal(dup?.id, 'r1');

  // Nuovo inserimento con progressivo libero (#016) -> nessun duplicato
  assert.equal(findDuplicateReagenteProgressivo(list, '16'), null);

  // Modifica dello stesso reagente r1 mantenendo #012 -> consentito
  assert.equal(findDuplicateReagenteProgressivo(list, '12', 'r1'), null);

  // Modifica di r1 tentando di assegnargli #015 (già di r2) -> bloccato
  assert.equal(findDuplicateReagenteProgressivo(list, '15', 'r1')?.id, 'r2');

  // Prossimo progressivo libero suggerito
  assert.equal(getNextUniqueReagenteProgressivo(list), 16);
});

test('19. Preventivi multi-pacchetto: Imponibile Netto, IVA (22%) e TOTALE CON IVA per singolo pacchetto e totale pacchetti', () => {
  // Con 1 solo pacchetto, hasMultiplePackages è false
  const single = computeMultiPackageTotals([
    { pacchettoId: 'pk-1', quantita: 1, prezzoApplicato: 200 }
  ]);
  assert.equal(single.hasMultiplePackages, false);
  assert.equal(single.packageCount, 1);
  assert.equal(single.totalIncluded.imponibileNetto, 200);
  assert.equal(single.totalIncluded.iva, 44);
  assert.equal(single.totalIncluded.totaleConIva, 244);

  // Con 2 pacchetti senza sconto (quantità 1 e quantità 2)
  const twoPacks = computeMultiPackageTotals([
    { pacchettoId: 'pk-1', quantita: 1, prezzoApplicato: 150, uniqueId: 'u1' },
    { pacchettoId: 'pk-2', quantita: 2, prezzoApplicato: 100, uniqueId: 'u2' }
  ]);
  assert.equal(twoPacks.hasMultiplePackages, true);
  assert.equal(twoPacks.includedPackageCount, 2);
  assert.equal(twoPacks.perPackage[0].breakdown.imponibileNetto, 150);
  assert.equal(twoPacks.perPackage[0].breakdown.iva, 33);
  assert.equal(twoPacks.perPackage[0].breakdown.totaleConIva, 183);
  assert.equal(twoPacks.perPackage[1].breakdown.imponibileNetto, 200);
  assert.equal(twoPacks.perPackage[1].breakdown.iva, 44);
  assert.equal(twoPacks.perPackage[1].breakdown.totaleConIva, 244);
  // Totale di tutti i pacchetti
  assert.equal(twoPacks.totalIncluded.imponibileNetto, 350);
  assert.equal(twoPacks.totalIncluded.iva, 77);
  assert.equal(twoPacks.totalIncluded.totaleConIva, 427);

  // Con 3 pacchetti di cui 1 opzionale e sconto 10%
  const discountedMixed = computeMultiPackageTotals(
    [
      { pacchettoId: 'pk-1', quantita: 1, prezzoApplicato: 100, uniqueId: 'a' },
      { pacchettoId: 'pk-2', quantita: 1, prezzoApplicato: 200, uniqueId: 'b' },
      { pacchettoId: 'pk-3', quantita: 1, prezzoApplicato: 50, opzionale: true, uniqueId: 'c' }
    ],
    10
  );
  assert.equal(discountedMixed.hasMultiplePackages, true);
  assert.equal(discountedMixed.includedPackageCount, 2);
  assert.equal(discountedMixed.optionalPackageCount, 1);
  // Pacchetto 1: 100 - 10% = 90 -> IVA 19.80 -> Totale 109.80
  assert.equal(discountedMixed.perPackage[0].breakdown.imponibileNetto, 90);
  assert.equal(discountedMixed.perPackage[0].breakdown.iva, 19.8);
  assert.equal(discountedMixed.perPackage[0].breakdown.totaleConIva, 109.8);
  // Pacchetto 2: 200 - 10% = 180 -> IVA 39.60 -> Totale 219.60
  assert.equal(discountedMixed.perPackage[1].breakdown.imponibileNetto, 180);
  assert.equal(discountedMixed.perPackage[1].breakdown.iva, 39.6);
  assert.equal(discountedMixed.perPackage[1].breakdown.totaleConIva, 219.6);
  // Pacchetto 3 (opzionale, non scontato): 50 -> IVA 11 -> Totale 61
  assert.equal(discountedMixed.perPackage[2].breakdown.imponibileNetto, 50);
  assert.equal(discountedMixed.perPackage[2].breakdown.iva, 11);
  assert.equal(discountedMixed.perPackage[2].breakdown.totaleConIva, 61);
  // Totale pacchetti inclusi: 270 -> IVA 59.40 -> Totale 329.40
  assert.equal(discountedMixed.totalIncluded.imponibileNetto, 270);
  assert.equal(discountedMixed.totalIncluded.iva, 59.4);
  assert.equal(discountedMixed.totalIncluded.totaleConIva, 329.4);
  assert.equal(discountedMixed.totalOptional.totaleConIva, 61);

  // Verifica coerenza arrotondamento 2 decimali su singola voce e totale
  const singlePackCheck = computePackageVatBreakdown({ quantita: 1, prezzoApplicato: 123.45 }, 0);
  assert.equal(singlePackCheck.imponibileNetto, 123.45);
  assert.equal(singlePackCheck.iva, 27.16);
  assert.equal(singlePackCheck.totaleConIva, 150.61);

  const directVat = computeVatBreakdownFromGross(270, 0);
  assert.equal(directVat.totaleConIva, 329.4);
});

test('20. Preventivi multi-categoria/matrice: raggruppamento automatico (Tamponi, Acqua di Rete) e forfait per categoria', () => {
  assert.equal(resolveQuoteItemCategory('', 'Tamponi'), 'Tamponi');
  assert.equal(resolveQuoteItemCategory('  Acqua Pozzo Nord ', 'Acqua di Rete'), 'Acqua Pozzo Nord');
  assert.equal(resolveQuoteItemCategory('', ''), 'Generale');

  const proveList = [
    { provaId: 'p1', quantita: 2, prezzoApplicato: 50, gruppo: '' },       // Tamponi (100)
    { provaId: 'p2', quantita: 1, prezzoApplicato: 80, gruppo: '' },       // Tamponi (80) -> tot listino 180
    { provaId: 'p3', quantita: 2, prezzoApplicato: 100, gruppo: '' },      // Acqua di Rete (200)
    { provaId: 'p4', quantita: 1, prezzoApplicato: 40, opzionale: true, gruppo: '' } // Acqua di Rete opzionale (40)
  ];
  const catByProva: Record<string, string> = {
    p1: 'Tamponi',
    p2: 'Tamponi',
    p3: 'Acqua di Rete',
    p4: 'Acqua di Rete'
  };

  const groups = groupQuoteItemsByCategory(
    proveList,
    [],
    (item) => catByProva[item.provaId],
    () => undefined
  );
  assert.equal(groups.length, 2);
  assert.equal(groups[0].key, 'Tamponi');
  assert.equal(groups[0].prove.length, 2);
  assert.equal(groups[1].key, 'Acqua di Rete');
  assert.equal(groups[1].prove.length, 2);

  // Caso 1: forfait su entrambe le categorie (Tamponi 150 €, Acqua di Rete 220 €)
  const bothForfait = computeQuoteCategoryTotals({
    groups,
    discountPercent: 10,
    forfaitPerGruppo: { Tamponi: 150, 'Acqua di Rete': 220 }
  });
  assert.equal(bothForfait.hasMultipleCategories, true);
  assert.equal(bothForfait.hasAnyGroupForfait, true);
  assert.equal(bothForfait.allIncludedGroupsForfait, true);
  assert.equal(bothForfait.perGroup['Tamponi'].calcolatoLordo, 180);
  assert.equal(bothForfait.perGroup['Tamponi'].imponibileNetto, 150);
  assert.equal(bothForfait.perGroup['Tamponi'].iva, 33);
  assert.equal(bothForfait.perGroup['Tamponi'].totaleConIva, 183);
  assert.equal(bothForfait.perGroup['Acqua di Rete'].imponibileNetto, 220);
  assert.equal(bothForfait.perGroup['Acqua di Rete'].opzionaleLordo, 40);
  assert.equal(bothForfait.scontoTotaleApplicato, 0);
  assert.equal(bothForfait.totale.imponibileNetto, 370);
  assert.equal(bothForfait.totale.iva, 81.4);
  assert.equal(bothForfait.totale.totaleConIva, 451.4);

  // Caso 2: misto (Tamponi a forfait 150 €, Acqua di Rete a listino 200 € con sconto 10% -> 180 €)
  const mixed = computeQuoteCategoryTotals({
    groups,
    discountPercent: 10,
    forfaitPerGruppo: { Tamponi: 150 }
  });
  assert.equal(mixed.hasAnyGroupForfait, true);
  assert.equal(mixed.allIncludedGroupsForfait, false);
  assert.equal(mixed.scontoTotaleApplicato, 20);
  assert.equal(mixed.totale.imponibileNetto, 330);
  assert.equal(mixed.totale.iva, 72.6);
  assert.equal(mixed.totale.totaleConIva, 402.6);

  // Caso 3: forfait globale unico (300 €) prevale sui forfait per categoria
  const globalOverride = computeQuoteCategoryTotals({
    groups,
    discountPercent: 10,
    isTotaleManualeForfait: true,
    totaleManualeForfait: 300,
    forfaitPerGruppo: { Tamponi: 150, 'Acqua di Rete': 220 }
  });
  assert.equal(globalOverride.hasAnyGroupForfait, false);
  assert.equal(globalOverride.totale.imponibileNetto, 300);
  assert.equal(globalOverride.totale.iva, 66);
  assert.equal(globalOverride.totale.totaleConIva, 366);
});

test('21. Accettazione da Preventivo multi-categoria: selezione matrice -> prove collegate e calcolo importo con forfait per matrice', () => {
  const proveCatalog = [
    { id: 't1', categoriaMerceologica: 'Tamponi' },
    { id: 't2', categoriaMerceologica: 'Tamponi' },
    { id: 'a1', categoriaMerceologica: 'Acqua di Rete' },
    { id: 'a2', categoriaMerceologica: 'Acqua di Rete' },
    { id: 'a3', categoriaMerceologica: 'Acqua di Rete' }
  ];
  const pacchettiCatalog = [
    { id: 'pk-acqua', categoriaMerceologica: 'Acqua di Rete', proveIds: ['a1', 'a2'] }
  ];
  const quote = {
    totale: 370,
    forfaitPerGruppo: { Tamponi: 150, 'Acqua di Rete': 220 },
    proveSelezionate: [
      { provaId: 't1', quantita: 1, prezzoApplicato: 90 },
      { provaId: 't2', quantita: 1, prezzoApplicato: 95 },
      { provaId: 'a3', quantita: 1, prezzoApplicato: 60, opzionale: true }
    ],
    pacchettiSelezionati: [
      { pacchettoId: 'pk-acqua', quantita: 1, prezzoApplicato: 250 }
    ]
  };

  const extraction = extractQuoteMatrixBuckets(quote, proveCatalog, pacchettiCatalog);
  assert.equal(extraction.hasMultipleMatrices, true);
  assert.equal(extraction.buckets.length, 2);
  assert.deepEqual(extraction.buckets[0].key, 'Tamponi');
  assert.deepEqual(extraction.buckets[0].nonOptionalProvaIds, ['t1', 't2']);
  assert.equal(extraction.buckets[0].forfaitImporto, 150);
  assert.deepEqual(extraction.buckets[1].key, 'Acqua di Rete');
  assert.deepEqual(extraction.buckets[1].nonOptionalProvaIds, ['a1', 'a2']);
  assert.deepEqual(extraction.buckets[1].allProvaIds, ['a3', 'a1', 'a2']);
  assert.equal(extraction.buckets[1].forfaitImporto, 220);

  // Rilevamento selezione attiva
  assert.equal(detectSelectedQuoteMatrix(['t1', 't2', 'a1', 'a2'], extraction), 'ALL');
  assert.equal(detectSelectedQuoteMatrix(['t1', 't2'], extraction), 'Tamponi');
  assert.equal(detectSelectedQuoteMatrix(['a1', 'a2'], extraction), 'Acqua di Rete');
  assert.equal(detectSelectedQuoteMatrix(['t1'], extraction), 'CUSTOM');

  // Calcolo importo campione in base alla matrice scelta
  assert.equal(computeSelectedSampleTotalFromQuote(quote, ['t1', 't2', 'a1', 'a2'], proveCatalog, pacchettiCatalog), 370);
  assert.equal(computeSelectedSampleTotalFromQuote(quote, ['t1', 't2'], proveCatalog, pacchettiCatalog, 'Tamponi'), 150);
  assert.equal(computeSelectedSampleTotalFromQuote(quote, ['a1', 'a2'], proveCatalog, pacchettiCatalog, 'Acqua di Rete'), 220);
  // Selezione manuale parziale di 1 sola prova di Tamponi (non l'intero forfait): somma listino
  assert.equal(computeSelectedSampleTotalFromQuote(quote, ['t1'], proveCatalog, pacchettiCatalog, 'Tamponi'), 90);
});

test('22. Fatturazione: decorrenza dal 01/01/2027, data fattura predefinita e permessi Amministratore per eliminazione', () => {
  assert.equal(FATTURAZIONE_START_DATE, '2027-01-01');
  assert.equal(normalizeDateToIso('01/01/2027'), '2027-01-01');
  assert.equal(normalizeDateToIso('2026-12-31T14:20:00Z'), '2026-12-31');

  // Decorrenza 1° gennaio 2027
  assert.equal(isDateFromBillingStart('2026-12-31'), false);
  assert.equal(isDateFromBillingStart('31/12/2026'), false);
  assert.equal(isDateFromBillingStart('2027-01-01'), true);
  assert.equal(isDateFromBillingStart('01/01/2027'), true);
  assert.equal(isDateFromBillingStart('2027-03-15'), true);

  assert.equal(isPraticaFromBillingStart({ dataAccettazione: '2026-12-14', dataFattura: '' }), false);
  assert.equal(isPraticaFromBillingStart({ dataAccettazione: '2026-12-20', dataFattura: '2027-01-05' }), true);
  assert.equal(isPraticaFromBillingStart({ dataAccettazione: '2027-01-01', dataFattura: '' }), true);

  // Data predefinita fattura prima e dopo il 2027
  assert.equal(getDefaultBillingInvoiceDate(new Date(2026, 11, 14)), '2027-01-01');
  assert.equal(getDefaultBillingInvoiceDate(new Date(2027, 0, 18)), '2027-01-18');

  // Permessi Amministratore per cancellazione definitiva fattura
  assert.equal(isFatturazioneAdmin('admin', 'ADMIN'), true);
  assert.equal(isFatturazioneAdmin('admin', null), true);
  assert.equal(isFatturazioneAdmin('admin', 'AM'), false);
  assert.equal(isFatturazioneAdmin('utente', 'UTENTE'), false);
  assert.equal(isFatturazioneAdmin(null, null), true);
});

test('23. Flusso Amministratore di Condominio / Commercialista -> Fattura e RdP al Condominio / Cliente Finale', () => {
  const clients = [
    {
      id: 'c-amm',
      denominazione: 'Studio Amm. Rossi',
      tipologiaCliente: 'Amministratore di Condominio / Commercialista' as const,
      fatturatoAnnuo: {},
      categorieFatturato: {}
    },
    {
      id: 'c-cond1',
      denominazione: 'Condominio Parco Verde',
      tipologiaCliente: 'Diretto' as const,
      studioIntermediarioId: 'c-amm',
      fatturatoAnnuo: {},
      categorieFatturato: {}
    },
    {
      id: 'c-cond2',
      denominazione: 'Condominio Sole',
      tipologiaCliente: 'Diretto' as const,
      fatturatoAnnuo: {},
      categorieFatturato: {}
    }
  ];

  assert.equal(isIntermediaryClientType(clients[0]), true);
  assert.equal(isIntermediaryClientType(clients[1]), false);

  // Caso A: Preventivo intestato allo Studio Amm. Rossi con Condominio Parco Verde già indicato e fatturazione a suo carico
  const quoteSpecificCondo = {
    id: 'pr-1',
    codice: 'PREV-2027-010',
    clienteId: 'c-amm',
    clienteFinaleId: 'c-cond1',
    nomeClienteFinale: 'Condominio Parco Verde',
    isPreventivoPerContoTerzi: true,
    fatturazioneACaricoClienteFinale: true,
    dataCreazione: '2027-01-10',
    stato: 'Approvato' as const,
    proveSelezionate: [],
    pacchettiSelezionati: [],
    totale: 250
  };

  // Quando in Accettazione è selezionato Condominio Parco Verde, il preventivo dell'Amministratore compare subito
  assert.equal(
    doesPreventivoMatchAcceptanceContext({
      preventivo: quoteSpecificCondo,
      destinatarioFatturaId: 'c-cond1',
      intestatarioId: 'c-cond1',
      clients
    }),
    true
  );

  // Selezionando il preventivo, sia Chi Paga (Fattura) sia Destinatario RdP vengono impostati sul Condominio Parco Verde
  const resolvedA = resolveClientsWhenSelectingPreventivo({
    preventivo: quoteSpecificCondo,
    clients
  });
  assert.equal(resolvedA.billClientId, 'c-cond1');
  assert.equal(resolvedA.rdpClientId, 'c-cond1');
  assert.equal(resolvedA.copiaFattura, true);

  // Caso B: Preventivo quadro intestato allo Studio Amm. Rossi per più condomini (senza clienteFinaleId fisso)
  const quoteUmbrella = {
    id: 'pr-2',
    codice: 'PREV-2027-011',
    clienteId: 'c-amm',
    isPreventivoPerContoTerzi: true,
    fatturazioneACaricoClienteFinale: true,
    dataCreazione: '2027-01-12',
    stato: 'Approvato' as const,
    proveSelezionate: [],
    pacchettiSelezionati: [],
    totale: 180
  };

  // Se l'operatore ha già scelto Condominio Sole come pagatore e seleziona il preventivo quadro, Condominio Sole NON viene sovrascritto
  const resolvedB = resolveClientsWhenSelectingPreventivo({
    preventivo: quoteUmbrella,
    currentDestinatarioFatturaId: 'c-cond2',
    currentIntestatarioId: 'c-cond2',
    currentCopiaFattura: true,
    clients
  });
  assert.equal(resolvedB.billClientId, 'c-cond2');
  assert.equal(resolvedB.rdpClientId, 'c-cond2');

  // Se l'operatore seleziona prima il preventivo dell'Amministratore e POI cambia il pagatore in Condominio Sole, il preventivo NON viene azzerato
  assert.equal(
    shouldKeepSelectedPreventivoOnPayerChange({
      currentPreventivo: quoteUmbrella,
      newPayerId: 'c-cond2',
      clients
    }),
    true
  );

  // Caso C: Qualsiasi preventivo ordinario dello Studio Amm. Rossi (senza spunte né collegamento preventivo)
  // appare subito anche scegliendo Condominio Sole e mantiene Condominio Sole come pagatore e RdP!
  const quotePlainStudio = {
    ...quoteUmbrella,
    id: 'pr-3',
    isPreventivoPerContoTerzi: undefined,
    fatturazioneACaricoClienteFinale: undefined
  };
  assert.equal(
    doesPreventivoMatchAcceptanceContext({
      preventivo: quotePlainStudio,
      destinatarioFatturaId: 'c-cond2',
      intestatarioId: 'c-cond2',
      clients
    }),
    true
  );
  const resolvedPlainStudio = resolveClientsWhenSelectingPreventivo({
    preventivo: quotePlainStudio,
    currentDestinatarioFatturaId: 'c-cond2',
    currentIntestatarioId: 'c-cond2',
    currentCopiaFattura: true,
    clients
  });
  assert.equal(resolvedPlainStudio.billClientId, 'c-cond2');
  assert.equal(resolvedPlainStudio.rdpClientId, 'c-cond2');
  assert.equal(
    shouldKeepSelectedPreventivoOnPayerChange({
      currentPreventivo: quotePlainStudio,
      newPayerId: 'c-cond2',
      clients
    }),
    true
  );

  // Nota trasparente per Fatturazione: fattura al Condominio, riferimento all'offerta dello Studio
  const billingNote = buildBillingPracticeReferenceNote({
    baseNote: 'Analisi legionella',
    preventivo: quoteSpecificCondo,
    billClientId: 'c-cond1',
    clients
  });
  assert.equal(
    billingNote,
    'Analisi legionella — [Rif. Offerta PREV-2027-010 intestata a: Studio Amm. Rossi]'
  );
  assert.equal(
    buildBillingPracticeReferenceNote({
      baseNote: 'Nota diretta',
      preventivo: quoteSpecificCondo,
      billClientId: 'c-amm',
      clients
    }),
    'Nota diretta'
  );
});

test('24. Modelli Contrattuali & Privacy: protezione contro sovrascritture da segnaposto e recupero dai preventivi', () => {
  const customContract = 'CONDIZIONI GENERALI AGENZIA SVILUPPO — Art. 1 Validità e campionamento personalizzati.';
  const customPrivacy = 'INFORMATIVA PRIVACY GDPR — Titolare: Agenzia per lo Sviluppo CCIAA Gran Sasso d\'Italia.';

  // Riconoscimento segnaposto predefiniti vs testi personalizzati
  assert.equal(isBuiltinPlaceholderSetting('lab_default_contract_text', BUILTIN_PLACEHOLDER_CONTRACT_TEXT), true);
  assert.equal(isBuiltinPlaceholderSetting('lab_default_contract_text', customContract), false);
  assert.equal(isBuiltinPlaceholderSetting('lab_default_privacy_text', BUILTIN_LEGACY_BIOCHEM_PRIVACY_TEXT), true);
  assert.equal(isBuiltinPlaceholderSetting('lab_default_privacy_text', customPrivacy), false);

  // Un segnaposto remoto NON deve mai sovrascrivere un testo personalizzato locale
  assert.equal(
    shouldRemoteOverwriteLocalSetting('lab_default_contract_text', customContract, BUILTIN_PLACEHOLDER_CONTRACT_TEXT),
    false
  );
  assert.equal(
    shouldRemoteOverwriteLocalSetting('lab_default_privacy_text', customPrivacy, BUILTIN_LEGACY_BIOCHEM_PRIVACY_TEXT),
    false
  );

  // Un testo personalizzato remoto DEVE idratare uno stato locale vuoto o segnaposto
  assert.equal(
    shouldRemoteOverwriteLocalSetting('lab_default_contract_text', null, customContract),
    true
  );
  assert.equal(
    shouldRemoteOverwriteLocalSetting('lab_default_privacy_text', BUILTIN_LEGACY_BIOCHEM_PRIVACY_TEXT, customPrivacy),
    true
  );

  // Recupero automatico dai preventivi salvati (ignora segnaposto, prende il più recente personalizzato)
  const recovered = recoverContractPrivacyFromPreventivi([
    {
      id: 'pr-old',
      dataCreazione: '2026-06-01',
      contractText: 'Vecchio contratto personalizzato',
      privacyText: 'Vecchia privacy personalizzata',
      contractModelName: 'Allegato Old',
      contractModelCode: 'PG 69 REV. 18'
    },
    {
      id: 'pr-latest-placeholder',
      dataCreazione: '2026-12-20',
      contractText: BUILTIN_PLACEHOLDER_CONTRACT_TEXT,
      privacyText: BUILTIN_LEGACY_BIOCHEM_PRIVACY_TEXT
    },
    {
      id: 'pr-custom-recent',
      dataCreazione: '2026-12-10',
      contractText: customContract,
      privacyText: customPrivacy,
      contractModelName: 'Allegato 1 CONDIZIONI GENERALI UFFICIALI',
      contractModelCode: 'PG 69 REV. 19'
    }
  ]);

  assert.equal(recovered.contractText, customContract);
  assert.equal(recovered.privacyText, customPrivacy);
  assert.equal(recovered.contractModelName, 'Allegato 1 CONDIZIONI GENERALI UFFICIALI');
  assert.equal(recovered.contractModelCode, 'PG 69 REV. 19');
});

test('25. Riordino prove nel Pacchetto e nel Preventivo (singole prove, multi-categoria, prove interne al pacchetto e categorie)', () => {
  // 1. Riordino prove nel pacchetto (moveArrayItem)
  const packProve = ['p1', 'p2', 'p3', 'p4'];
  assert.deepEqual(moveArrayItem(packProve, 2, 0), ['p3', 'p1', 'p2', 'p4']);
  assert.deepEqual(moveArrayItem(packProve, 0, 3), ['p2', 'p3', 'p4', 'p1']);
  // Indici fuori range o uguali non alterano l'ordine
  assert.deepEqual(moveArrayItem(packProve, -1, 2), ['p1', 'p2', 'p3', 'p4']);
  assert.deepEqual(moveArrayItem(packProve, 1, 1), ['p1', 'p2', 'p3', 'p4']);

  // 2. Riordino prove all'interno di una singola categoria in un preventivo multi-categoria
  const quoteProve = [
    { provaId: 't1', quantita: 1, prezzoApplicato: 40, gruppo: 'Tamponi' },
    { provaId: 'a1', quantita: 1, prezzoApplicato: 50, gruppo: 'Acqua di Rete' },
    { provaId: 't2', quantita: 1, prezzoApplicato: 45, gruppo: 'Tamponi' },
    { provaId: 'a2', quantita: 1, prezzoApplicato: 60, gruppo: 'Acqua di Rete' },
    { provaId: 't3', quantita: 1, prezzoApplicato: 35, gruppo: 'Tamponi' }
  ];

  const reorderedTamponi = reorderSubsetInArray(
    quoteProve,
    (p) => p.gruppo === 'Tamponi',
    2,
    0
  );
  // In Tamponi: t3 passa in prima posizione (t3, t1, t2), mentre Acqua di Rete resta invariata (a1, a2)
  assert.deepEqual(
    reorderedTamponi.filter((p) => p.gruppo === 'Tamponi').map((p) => p.provaId),
    ['t3', 't1', 't2']
  );
  assert.deepEqual(
    reorderedTamponi.filter((p) => p.gruppo === 'Acqua di Rete').map((p) => p.provaId),
    ['a1', 'a2']
  );

  // 3. Riordino dei blocchi categoria (Acqua di Rete prima di Tamponi)
  const reorderedByCat = reorderCategoryGroupsInArray(
    reorderedTamponi,
    () => undefined,
    ['Acqua di Rete', 'Tamponi']
  );
  const groupedAfterCatMove = groupQuoteItemsByCategory(
    reorderedByCat,
    [],
    () => undefined,
    () => undefined
  );
  assert.deepEqual(groupedAfterCatMove.map((g) => g.key), ['Acqua di Rete', 'Tamponi']);
  assert.deepEqual(groupedAfterCatMove[0].prove.map((p) => p.provaId), ['a1', 'a2']);
  assert.deepEqual(groupedAfterCatMove[1].prove.map((p) => p.provaId), ['t3', 't1', 't2']);

  // 4. Risoluzione ordine personalizzato prove interne a un pacchetto (resiliente a prove aggiunte/rimosse nel master)
  const masterPackIds = ['p1', 'p2', 'p3', 'p4'];
  assert.deepEqual(resolveOrderedPackageProveIds(masterPackIds, undefined), ['p1', 'p2', 'p3', 'p4']);
  assert.deepEqual(
    resolveOrderedPackageProveIds(masterPackIds, ['p3', 'p1', 'p_rimossa', 'p2']),
    ['p3', 'p1', 'p2', 'p4']
  );

  // 5. extractQuoteMatrixBuckets rispetta proveIdsOrdinati sul pacchetto caricato nel preventivo
  const extraction = extractQuoteMatrixBuckets(
    {
      totale: 180,
      proveSelezionate: [],
      pacchettiSelezionati: [
        { pacchettoId: 'pk1', quantita: 1, prezzoApplicato: 180, proveIdsOrdinati: ['p3', 'p1', 'p2'] }
      ]
    },
    [
      { id: 'p1', categoriaMerceologica: 'Acqua di Rete' },
      { id: 'p2', categoriaMerceologica: 'Acqua di Rete' },
      { id: 'p3', categoriaMerceologica: 'Acqua di Rete' }
    ],
    [{ id: 'pk1', categoriaMerceologica: 'Acqua di Rete', proveIds: ['p1', 'p2', 'p3'] }]
  );
  assert.deepEqual(extraction.buckets[0].nonOptionalProvaIds, ['p3', 'p1', 'p2']);
});

test('26. Prove duplicate: distinzione tra stessa prova su matrici diverse vs veri duplicati e bonifica con remap riferimenti', () => {
  const proveList: any[] = [
    // Stesso nome + stesso metodo ma MATRICI DIVERSE -> NON sono duplicati!
    {
      id: 'p_ecoli_acqua',
      nome: 'Escherichia coli',
      metodoAnalitico: 'UNI EN ISO 9308-1',
      categoriaMerceologica: 'Acqua di Rete',
      prezzoListino: 25,
      tempoEsecuzioneGiorni: 2,
      accreditataAccredia: true,
      unitaMisura: 'UFC/100mL'
    },
    {
      id: 'p_ecoli_tamponi',
      nome: 'Escherichia coli',
      metodoAnalitico: 'UNI EN ISO 9308-1',
      categoriaMerceologica: 'Tamponi',
      prezzoListino: 22,
      tempoEsecuzioneGiorni: 2,
      accreditataAccredia: false,
      unitaMisura: 'UFC/cm²'
    },
    // VERO DUPLICATO nella stessa categoria (con spazi/maiuscole diverse)
    {
      id: 'p_ph_dup_vuoto',
      nome: '  pH ',
      metodoAnalitico: 'APAT CNR IRSA 2060',
      categoriaMerceologica: 'Acqua di Rete',
      prezzoListino: 0,
      tempoEsecuzioneGiorni: 1,
      accreditataAccredia: false,
      descrizione: 'Nota recuperata dal duplicato'
    },
    {
      id: 'p_ph_completo',
      nome: 'pH',
      metodoAnalitico: 'apat cnr irsa   2060',
      categoriaMerceologica: 'acqua di rete',
      prezzoListino: 15,
      tempoEsecuzioneGiorni: 1,
      accreditataAccredia: true,
      unitaMisura: 'Unità pH'
    }
  ];

  // Firma distinta per matrici diverse
  assert.notEqual(getProvaExactSignature(proveList[0]), getProvaExactSignature(proveList[1]));
  // Firma identica per veri duplicati
  assert.equal(getProvaExactSignature(proveList[2]), getProvaExactSignature(proveList[3]));

  const analysis = analyzeExactDuplicateProve(proveList);
  assert.equal(analysis.duplicateGroups.length, 1);
  assert.equal(analysis.totalDuplicatesToRemove, 1);
  // Vince la scheda più completa (p_ph_completo), integrando la descrizione mancante dal duplicato
  assert.equal(analysis.duplicateGroups[0].winner.id, 'p_ph_completo');
  assert.equal(analysis.duplicateGroups[0].mergedWinner.descrizione, 'Nota recuperata dal duplicato');
  assert.equal(analysis.idRemap['p_ph_dup_vuoto'], 'p_ph_completo');

  // Remap sicuro di Pacchetti, Preventivi e Accettazioni
  const rel = applyProveIdRemapToRelations({
    idRemap: analysis.idRemap,
    pacchetti: [
      {
        id: 'pk1',
        nome: 'Pack Acqua',
        descrizione: '',
        categoriaMerceologica: 'Acqua di Rete',
        proveIds: ['p_ecoli_acqua', 'p_ph_dup_vuoto', 'p_ph_completo'],
        prezzoScontato: 35
      }
    ],
    preventivi: [
      {
        id: 'pr1',
        codice: 'PREV-2026-001',
        clienteId: 'c1',
        dataCreazione: '2026-12-21',
        stato: 'In Approvazione',
        proveSelezionate: [
          { provaId: 'p_ph_dup_vuoto', quantita: 1, prezzoApplicato: 15 }
        ],
        pacchettiSelezionati: [
          { pacchettoId: 'pk1', quantita: 1, prezzoApplicato: 35, proveIdsOrdinati: ['p_ph_dup_vuoto', 'p_ecoli_acqua'] }
        ],
        totale: 50
      }
    ],
    accettazioni: [
      {
        id: 'a1',
        numeroCampione: '26/001',
        clienteId: 'c1',
        dataAccettazione: '2026-12-21',
        descrizioneCampione: 'Acqua',
        matrice: 'Acqua di Rete',
        quantita: '1L',
        stato: 'In Analisi',
        proveSelezionateDaPreventivo: ['p_ph_dup_vuoto', 'p_ecoli_acqua'],
        risultatiAnalisi: [{ provaId: 'p_ph_dup_vuoto', valore: '7.2', stato: 'Completata' }]
      } as any
    ]
  });

  assert.equal(rel.changedPacchetti.length, 1);
  assert.deepEqual(rel.updatedPacchetti[0].proveIds, ['p_ecoli_acqua', 'p_ph_completo']);
  assert.equal(rel.changedPreventivi.length, 1);
  assert.equal(rel.updatedPreventivi[0].proveSelezionate[0].provaId, 'p_ph_completo');
  assert.deepEqual(rel.updatedPreventivi[0].pacchettiSelezionati[0].proveIdsOrdinati, ['p_ph_completo', 'p_ecoli_acqua']);
  assert.equal(rel.changedAccettazioni.length, 1);
  assert.deepEqual(rel.updatedAccettazioni[0].proveSelezionateDaPreventivo, ['p_ph_completo', 'p_ecoli_acqua']);
  assert.equal(rel.updatedAccettazioni[0].risultatiAnalisi?.[0].provaId, 'p_ph_completo');

  // deduplicateProveForSelection nasconde il doppione identico ma mantiene entrambe le matrici di E. coli
  const selectionList = deduplicateProveForSelection(proveList);
  assert.deepEqual(selectionList.map((p) => p.id), ['p_ecoli_acqua', 'p_ecoli_tamponi', 'p_ph_completo']);
});

test('27. Archivio Clausole Commerciali: persistenza di tutte le 13 categorie e protezione modifiche locali (dirty/timestamp) durante sync Supabase', () => {
  // Tutte le 13 categorie dell'Archivio Clausole hanno chiave di persistenza e default dedicati
  assert.equal(Object.keys(CLAUSE_OPTION_DEFAULTS).length, 13);
  assert.ok(CLAUSE_OPTION_DEFAULTS.lab_opzioni_modalita.length > 0);
  assert.ok(CLAUSE_OPTION_DEFAULTS.lab_opzioni_campionamento.length > 0);
  assert.ok(CLAUSE_OPTION_DEFAULTS.lab_opzioni_quantita_campione.length > 0);
  assert.ok(CLAUSE_OPTION_DEFAULTS.lab_opzioni_tempo_consegna.length > 0);
  assert.ok(CLAUSE_OPTION_DEFAULTS.lab_opzioni_invio_rapporto.length > 0);
  assert.ok(CLAUSE_OPTION_DEFAULTS.lab_opzioni_prova_subappaltata.length > 0);

  // Storage mock in memoria
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, v); }
  };

  // Lettura fallback quando vuoto
  assert.deepEqual(
    readStoredStringArray(mockStorage, 'lab_opzioni_oggetto', CLAUSE_OPTION_DEFAULTS.lab_opzioni_oggetto),
    [...CLAUSE_OPTION_DEFAULTS.lab_opzioni_oggetto]
  );

  // Utente aggiunge una nuova opzione in "Intestazioni & Validità" prima che il sync cloud finisca
  const customOggetti = [...CLAUSE_OPTION_DEFAULTS.lab_opzioni_oggetto, 'Offerta Monitoraggio Acque 2027'];
  const customRaw = JSON.stringify(customOggetti);
  mockStorage.setItem('lab_opzioni_oggetto', customRaw);
  markLocalSettingModified(mockStorage, 'lab_opzioni_oggetto', '2026-12-22T08:15:00.000Z');

  assert.equal(isLocalSettingDirty(mockStorage, 'lab_opzioni_oggetto'), true);
  assert.equal(getLocalSettingTimestamp(mockStorage, 'lab_opzioni_oggetto'), '2026-12-22T08:15:00.000Z');

  // Arriva uno snapshot più vecchio da Supabase: la modifica locale "dirty" DEVE vincere!
  const staleRemoteRaw = JSON.stringify(CLAUSE_OPTION_DEFAULTS.lab_opzioni_oggetto);
  assert.equal(
    shouldKeepLocalOverRemoteSetting({
      key: 'lab_opzioni_oggetto',
      localVal: customRaw,
      remoteVal: staleRemoteRaw,
      isDirty: isLocalSettingDirty(mockStorage, 'lab_opzioni_oggetto'),
      localUpdatedAt: getLocalSettingTimestamp(mockStorage, 'lab_opzioni_oggetto'),
      remoteUpdatedAt: '2026-12-21T10:00:00.000Z'
    }),
    true
  );

  // Dopo conferma di sync su Supabase, dirty si azzera; se però l'utente ha fatto un'altra modifica nel frattempo, resta dirty
  markLocalSettingSynced(mockStorage, 'lab_opzioni_oggetto', staleRemoteRaw);
  assert.equal(isLocalSettingDirty(mockStorage, 'lab_opzioni_oggetto'), true);

  markLocalSettingSynced(mockStorage, 'lab_opzioni_oggetto', customRaw, '2026-12-22T08:15:01.000Z');
  assert.equal(isLocalSettingDirty(mockStorage, 'lab_opzioni_oggetto'), false);

  // Se arriva un aggiornamento più recente da un altro PC su Supabase (e non siamo dirty), il cloud vince
  assert.equal(
    shouldKeepLocalOverRemoteSetting({
      key: 'lab_opzioni_oggetto',
      localVal: customRaw,
      remoteVal: JSON.stringify([...customOggetti, 'Nuova da altro PC']),
      isDirty: false,
      localUpdatedAt: '2026-12-22T08:15:01.000Z',
      remoteUpdatedAt: '2026-12-22T09:00:00.000Z'
    }),
    false
  );
});
