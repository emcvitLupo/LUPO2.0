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
