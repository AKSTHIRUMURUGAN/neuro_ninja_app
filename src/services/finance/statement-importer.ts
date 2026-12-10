import { financeIngestionEngine } from './finance-ingestion-engine';
import type { ParsedTransactionCandidate } from './parsers/parser-types';

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

function normalizeDate(raw: string): string {
  const cleaned = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return cleaned;
  const dmy = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${year}-${month}-${day}`;
  }
  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }
  return new Date().toISOString().split('T')[0];
}

function parseAmount(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[₹$,\s]/g, '').replace(/[()]/g, '');
  const val = Number(cleaned);
  return Number.isFinite(val) ? Math.abs(val) : 0;
}

/**
 * Parses common Indian & international bank CSV statements (Date, Description/Narration, Debit, Credit or Amount)
 * and routes rows through FinanceIngestionEngine for UTR/date/amount deduplication & merchant learning.
 */
export async function importBankCsvStatement(csvText: string): Promise<{
  parsed: number;
  imported: number;
  merged: number;
  pendingReview: number;
}> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { parsed: 0, imported: 0, merged: 0, pendingReview: 0 };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => h.includes('date'));
  const descIdx = headers.findIndex((h) =>
    /narration|description|particular|remark|merchant|details/.test(h)
  );
  const debitIdx = headers.findIndex((h) => /debit|withdrawal|dr/.test(h));
  const creditIdx = headers.findIndex((h) => /credit|deposit|cr/.test(h));
  const amountIdx = headers.findIndex((h) => h === 'amount' || h.includes('amount'));
  const typeIdx = headers.findIndex((h) => h.includes('type'));

  if (dateIdx === -1 || descIdx === -1) {
    return { parsed: 0, imported: 0, merged: 0, pendingReview: 0 };
  }

  let parsed = 0;
  let imported = 0;
  let merged = 0;
  let pendingReview = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 2) continue;

    const date = normalizeDate(cols[dateIdx] || '');
    const description = cols[descIdx] || 'Bank Statement Entry';
    const debit = debitIdx >= 0 ? parseAmount(cols[debitIdx]) : 0;
    const credit = creditIdx >= 0 ? parseAmount(cols[creditIdx]) : 0;
    const singleAmt = amountIdx >= 0 ? parseAmount(cols[amountIdx]) : 0;

    let amount = 0;
    let type: 'expense' | 'income' = 'expense';

    if (debit > 0) {
      amount = debit;
      type = 'expense';
    } else if (credit > 0) {
      amount = credit;
      type = 'income';
    } else if (singleAmt > 0) {
      amount = singleAmt;
      const rawType = typeIdx >= 0 ? (cols[typeIdx] || '').toLowerCase() : '';
      type = /cr|credit|income|deposit/.test(rawType) ? 'income' : 'expense';
    }

    if (amount <= 0) continue;
    parsed += 1;

    const utrMatch = description.match(/(?:UTR|UPI|IMPS|NEFT)[\/:\-\s]*([A-Za-z0-9]{8,22})/i);
    const isRefund = /refund|reversal|cashback/i.test(description);
    const isSelfTransfer = /self\s*transfer|own\s*account|cred\s*cc|credit\s*card\s*bill/i.test(description);

    const candidate: ParsedTransactionCandidate = {
      source: 'sms',
      rawText: `csv:${date}:${description}:${amount}:${type}`,
      detectedAt: new Date().toISOString(),
      amount,
      type,
      date,
      merchantRaw: description.slice(0, 48),
      merchantNormalized: description.slice(0, 48),
      suggestedCategory: isRefund ? 'Other' : type === 'income' ? 'Income' : 'Other',
      suggestedGroup: type === 'income' ? 'other' : 'personal',
      suggestedMember: 'personal',
      paymentMethod: /upi/i.test(description) ? 'upi' : 'net_banking',
      description: isSelfTransfer ? `[Self-Transfer] ${description}` : description,
      utrRef: utrMatch?.[1],
      confidence: isSelfTransfer ? 0.65 : 0.85,
    };

    const res = await financeIngestionEngine.ingestCandidate(candidate);
    if (res.outcome === 'auto_posted') imported += 1;
    else if (res.outcome === 'merged') merged += 1;
    else if (res.outcome === 'pending_review') pendingReview += 1;
  }

  return { parsed, imported, merged, pendingReview };
}
