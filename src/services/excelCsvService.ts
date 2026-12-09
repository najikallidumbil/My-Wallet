import { Platform, Share } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Transaction, CreditDebtRecord, Category } from '../types';

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function xmlCell(val: string | number, isNumber = false, styleId?: string): string {
  const styleAttr = styleId ? ` ss:StyleID="${styleId}"` : '';
  if (isNumber && typeof val === 'number' && !isNaN(val)) {
    return `<Cell${styleAttr}><Data ss:Type="Number">${val}</Data></Cell>`;
  }
  return `<Cell${styleAttr}><Data ss:Type="String">${escapeXml(String(val ?? ''))}</Data></Cell>`;
}

/**
 * Generates an Excel-compatible SpreadsheetML (.xls) XML workbook with two sheets:
 * 1. Finance Transactions
 * 2. Khata Ledger
 */
export function generateExcelWorkbookXml(
  transactions: Transaction[],
  creditDebtRecords: CreditDebtRecord[],
  categories: Category[]
): string {
  const txRows = transactions
    .map((t) => {
      const catName = categories.find((c) => c.id === t.categoryId)?.name || t.categoryId || '';
      return `<Row>${[
        xmlCell(t.id),
        xmlCell(t.transactionDate),
        xmlCell(t.transactionTime || '12:00'),
        xmlCell(t.type),
        xmlCell(t.title),
        xmlCell(Number(t.amount) || 0, true),
        xmlCell(catName),
        xmlCell(t.paymentMethod || 'upi'),
        xmlCell(t.description || ''),
      ].join('')}</Row>`;
    })
    .join('\n');

  const khataRows = creditDebtRecords
    .map((k) => {
      return `<Row>${[
        xmlCell(k.id),
        xmlCell(k.transactionDate),
        xmlCell(k.transactionTime || '12:00'),
        xmlCell(k.type),
        xmlCell(k.counterpartName),
        xmlCell(k.counterpartPhone || ''),
        xmlCell(Number(k.originalAmount) || 0, true),
        xmlCell(Number(k.settledAmount) || 0, true),
        xmlCell(Number(k.remainingAmount) || 0, true),
        xmlCell(k.status),
        xmlCell(k.dueDate || ''),
        xmlCell(k.notes || ''),
      ].join('')}</Row>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Header">
      <Font ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0284C7" ss:Pattern="Solid"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="Finance Transactions">
    <Table>
      <Row>
        ${xmlCell('ID', false, 'Header')}
        ${xmlCell('Date', false, 'Header')}
        ${xmlCell('Time', false, 'Header')}
        ${xmlCell('Type', false, 'Header')}
        ${xmlCell('Title', false, 'Header')}
        ${xmlCell('Amount', false, 'Header')}
        ${xmlCell('Category', false, 'Header')}
        ${xmlCell('PaymentMethod', false, 'Header')}
        ${xmlCell('Description', false, 'Header')}
      </Row>
      ${txRows}
    </Table>
  </Worksheet>
  <Worksheet ss:Name="Khata Ledger">
    <Table>
      <Row>
        ${xmlCell('ID', false, 'Header')}
        ${xmlCell('Date', false, 'Header')}
        ${xmlCell('Time', false, 'Header')}
        ${xmlCell('Type', false, 'Header')}
        ${xmlCell('Person', false, 'Header')}
        ${xmlCell('Phone', false, 'Header')}
        ${xmlCell('OriginalAmount', false, 'Header')}
        ${xmlCell('SettledAmount', false, 'Header')}
        ${xmlCell('RemainingAmount', false, 'Header')}
        ${xmlCell('Status', false, 'Header')}
        ${xmlCell('DueDate', false, 'Header')}
        ${xmlCell('Notes', false, 'Header')}
      </Row>
      ${khataRows}
    </Table>
  </Worksheet>
</Workbook>`;
}

/**
 * Exports an Excel (.xls) file on Web or Native Mobile.
 */
export async function exportExcelBackup(
  transactions: Transaction[],
  creditDebtRecords: CreditDebtRecord[],
  categories: Category[]
): Promise<void> {
  const xml = generateExcelWorkbookXml(transactions, creditDebtRecords, categories);
  const dateStamp = new Date().toISOString().split('T')[0];
  const fileName = `my_wallet_backup_${dateStamp}.xls`;

  if (Platform.OS === 'web') {
    const blob = new Blob([xml], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (baseDir) {
    const fileUri = `${baseDir}${fileName}`;
    await FileSystem.writeAsStringAsync(fileUri, xml, { encoding: FileSystem.EncodingType.UTF8 });
    const canShare = await Sharing.isAvailableAsync().catch(() => false);
    if (canShare) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'application/vnd.ms-excel',
        dialogTitle: 'Export My Wallet Excel',
        UTI: 'com.microsoft.excel.xls',
      });
      return;
    }
  }

  await Share.share({
    title: 'My Wallet Excel Backup',
    message: xml,
  });
}

/**
 * Exports a CSV file on Web or Native Mobile.
 */
export async function exportCsvBackup(csvContent: string): Promise<void> {
  const dateStamp = new Date().toISOString().split('T')[0];
  const fileName = `my_wallet_transactions_${dateStamp}.csv`;

  if (Platform.OS === 'web') {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (baseDir) {
    const fileUri = `${baseDir}${fileName}`;
    await FileSystem.writeAsStringAsync(fileUri, csvContent, { encoding: FileSystem.EncodingType.UTF8 });
    const canShare = await Sharing.isAvailableAsync().catch(() => false);
    if (canShare) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'text/csv',
        dialogTitle: 'Export My Wallet CSV',
      });
      return;
    }
  }

  await Share.share({
    title: 'My Wallet Transactions CSV',
    message: csvContent,
  });
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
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
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export interface ParsedSpreadsheetBackup {
  transactions: Partial<Transaction>[];
  khataRecords: Partial<CreditDebtRecord>[];
}

/**
 * Parses either a CSV file or an Excel SpreadsheetML (.xls) XML file into transactions & Khata records.
 */
export function parseSpreadsheetBackup(content: string): ParsedSpreadsheetBackup {
  const trimmed = (content || '').trim();
  const transactions: Partial<Transaction>[] = [];
  const khataRecords: Partial<CreditDebtRecord>[] = [];

  if (!trimmed) return { transactions, khataRecords };

  // 1. Excel SpreadsheetML (.xls XML)
  if (trimmed.includes('<Workbook') && trimmed.includes('<Worksheet')) {
    const sheetRegex = /<Worksheet[^>]*ss:Name="([^"]+)"[^>]*>([\s\S]*?)<\/Worksheet>/gi;
    let sheetMatch: RegExpExecArray | null;

    while ((sheetMatch = sheetRegex.exec(trimmed)) !== null) {
      const sheetName = sheetMatch[1].toLowerCase();
      const sheetBody = sheetMatch[2];
      const rowRegex = /<Row[^>]*>([\s\S]*?)<\/Row>/gi;
      const rows: string[][] = [];
      let rowMatch: RegExpExecArray | null;

      while ((rowMatch = rowRegex.exec(sheetBody)) !== null) {
        const cellRegex = /<Data[^>]*>([\s\S]*?)<\/Data>/gi;
        const cells: string[] = [];
        let cellMatch: RegExpExecArray | null;
        while ((cellMatch = cellRegex.exec(rowMatch[1])) !== null) {
          cells.push(unescapeXml(cellMatch[1]));
        }
        if (cells.length > 0) rows.push(cells);
      }

      if (rows.length <= 1) continue; // Header only

      const headers = rows[0].map((h) => h.toLowerCase().trim());
      for (let r = 1; r < rows.length; r++) {
        const cols = rows[r];
        const getCol = (name: string) => {
          const idx = headers.indexOf(name);
          return idx >= 0 ? cols[idx] || '' : '';
        };

        if (sheetName.includes('khata')) {
          const amount = parseFloat(getCol('originalamount') || getCol('amount') || '0');
          const person = getCol('person') || getCol('counterpartname');
          if (!person || isNaN(amount) || amount <= 0) continue;
          const settled = parseFloat(getCol('settledamount') || '0') || 0;
          const typeVal = getCol('type').toLowerCase() === 'debt' ? 'debt' : 'credit';

          khataRecords.push({
            id: getCol('id') || undefined,
            transactionDate: getCol('date') || new Date().toISOString().split('T')[0],
            transactionTime: getCol('time') || '12:00',
            type: typeVal,
            counterpartName: person,
            counterpartPhone: getCol('phone') || undefined,
            originalAmount: amount,
            settledAmount: settled,
            dueDate: getCol('duedate') || undefined,
            notes: getCol('notes') || undefined,
          });
        } else {
          const amount = parseFloat(getCol('amount') || '0');
          const title = getCol('title');
          if (!title || isNaN(amount) || amount <= 0) continue;
          const typeVal = getCol('type').toLowerCase() === 'income' ? 'income' : 'expense';
          transactions.push({
            id: getCol('id') || undefined,
            transactionDate: getCol('date') || new Date().toISOString().split('T')[0],
            transactionTime: getCol('time') || '12:00',
            type: typeVal,
            title,
            amount,
            categoryId: getCol('category') || undefined,
            paymentMethod: (getCol('paymentmethod') as any) || 'upi',
            description: getCol('description') || undefined,
          });
        }
      }
    }
    return { transactions, khataRecords };
  }

  // 2. CSV format
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length <= 1) return { transactions, khataRecords };

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const getCol = (names: string[]) => {
      for (const n of names) {
        const idx = headers.indexOf(n);
        if (idx >= 0 && cols[idx] !== undefined) return cols[idx];
      }
      return '';
    };

    const amount = parseFloat(getCol(['amount', 'originalamount', 'value']));
    const title = getCol(['title', 'name', 'description', 'person']);
    if (!title || isNaN(amount) || amount <= 0) continue;

    const rawType = getCol(['type']).toLowerCase();
    if (rawType === 'credit' || rawType === 'debt') {
      khataRecords.push({
        id: getCol(['id']) || undefined,
        transactionDate: getCol(['date', 'transactiondate']) || new Date().toISOString().split('T')[0],
        transactionTime: getCol(['time', 'transactiontime']) || '12:00',
        type: rawType,
        counterpartName: title,
        originalAmount: amount,
        settledAmount: parseFloat(getCol(['settledamount'])) || 0,
        notes: getCol(['notes', 'description']) || undefined,
      });
    } else {
      transactions.push({
        id: getCol(['id']) || undefined,
        transactionDate: getCol(['date', 'transactiondate']) || new Date().toISOString().split('T')[0],
        transactionTime: getCol(['time', 'transactiontime']) || '12:00',
        type: rawType === 'income' ? 'income' : 'expense',
        title,
        amount,
        categoryId: getCol(['category', 'categoryid']) || undefined,
        paymentMethod: (getCol(['paymentmethod']) as any) || 'upi',
        description: getCol(['description', 'notes']) || undefined,
      });
    }
  }

  return { transactions, khataRecords };
}
