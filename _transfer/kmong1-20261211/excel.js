'use strict';

/**
 * 세무사 전달용 엑셀(.xlsx) 생성.
 * - 모든 금액은 숫자 타입 + '#,##0' 서식이라 세무사가 바로 합계·검산할 수 있다.
 * - '영수증장부' 시트: 원본 그대로의 장부 / '월별요약' 시트: 계정과목·팀원별 SUMIF 집계
 * - 한글 시트명·헤더·금액 모두 UTF-8 기반 xlsx 이므로 깨지지 않는다.
 */

const ExcelJS = require('exceljs');

const HEADER_FILL = 'FF0F172A';
const ACCENT_FILL = 'FF10B981';
const SOFT_FILL = 'FFECFDF5';
const LINE = 'FFE2E8F0';
const FONT = '맑은 고딕';

function monthLabel(month) {
  if (!month || month === 'all') return '전체 기간';
  const [y, m] = month.split('-');
  return `${y}년 ${Number(m)}월`;
}

function dateLabel(value) {
  const text = String(value || '');
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : text;
}

// 세무사가 날짜로 정렬·필터할 수 있게 문자열이 아니라 진짜 날짜 값으로 넣는다.
function excelDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return Number.isNaN(date.getTime()) ? null : date;
}

function styleTitle(cell, size = 16) {
  cell.font = { name: FONT, size, bold: true, color: { argb: 'FF0F172A' } };
  cell.alignment = { vertical: 'middle', horizontal: 'left' };
}

function buildWorkbook({ receipts, settings, month, categoryLabel, workerLabel, generatedAt = new Date() }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = '영수증톡톡';
  wb.lastModifiedBy = settings.companyName || '영수증톡톡';
  wb.created = generatedAt;
  wb.modified = generatedAt;

  const custom = settings.customFields || {};
  const columns = [
    { key: 'no', header: '번호', width: 6, align: 'center' },
    { key: 'date', header: '결제일자', width: 12, align: 'center', date: true },
    { key: 'worker', header: '팀원', width: 10, align: 'center' },
    { key: 'vendor', header: '상호명', width: 26, align: 'left' },
    { key: 'category', header: '계정과목', width: 10, align: 'center' }
  ];
  if (custom.site) columns.push({ key: 'site', header: '현장명', width: 18, align: 'left' });
  columns.push(
    { key: 'supply', header: '공급가액', width: 14, align: 'right', number: true },
    { key: 'vat', header: '부가세', width: 12, align: 'right', number: true },
    { key: 'total', header: '합계금액', width: 14, align: 'right', number: true, bold: true }
  );
  if (custom.payment) columns.push({ key: 'payment', header: '결제수단', width: 12, align: 'center' });
  columns.push(
    { key: 'memo', header: '비고', width: 24, align: 'left' },
    { key: 'file', header: '원본파일', width: 28, align: 'left' },
    { key: 'confirmedAt', header: '검수일시', width: 18, align: 'center' }
  );

  const ws = wb.addWorksheet('영수증장부', {
    views: [{ state: 'frozen', ySplit: 4 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 }
  });

  const lastCol = columns.length;
  const colLetter = (index) => ws.getColumn(index).letter;

  // 1) 제목
  ws.mergeCells(1, 1, 1, lastCol);
  const title = ws.getCell(1, 1);
  title.value = `${settings.companyName || ''} ${monthLabel(month)} 영수증 장부`;
  styleTitle(title, 16);
  ws.getRow(1).height = 30;

  // 2) 요약 줄
  ws.mergeCells(2, 1, 2, lastCol);
  const stamp = `${generatedAt.getFullYear()}-${String(generatedAt.getMonth() + 1).padStart(2, '0')}-${String(generatedAt.getDate()).padStart(2, '0')} ${String(generatedAt.getHours()).padStart(2, '0')}:${String(generatedAt.getMinutes()).padStart(2, '0')}`;
  const sub = ws.getCell(2, 1);
  sub.value = `${settings.teamName || '팀'} · ${categoryLabel || '전체 계정과목'} · ${workerLabel || '전체 팀원'} · 검수 완료 ${receipts.length}건 · 출력 ${stamp}`;
  sub.font = { name: FONT, size: 10, color: { argb: 'FF475569' } };
  sub.alignment = { vertical: 'middle' };
  ws.getRow(2).height = 20;

  // 3) 빈 줄
  ws.getRow(3).height = 6;

  // 4) 헤더
  const headerRow = ws.getRow(4);
  columns.forEach((col, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = col.header;
    cell.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: index >= 5 && index <= 7 ? ACCENT_FILL : HEADER_FILL } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = { top: { style: 'thin', color: { argb: LINE } }, bottom: { style: 'thin', color: { argb: LINE } }, left: { style: 'thin', color: { argb: LINE } }, right: { style: 'thin', color: { argb: LINE } } };
  });
  headerRow.height = 26;
  columns.forEach((col, index) => { ws.getColumn(index + 1).width = col.width; });

  // 5) 데이터
  const firstDataRow = 5;
  receipts.forEach((receipt, rowIndex) => {
    const row = ws.getRow(firstDataRow + rowIndex);
    const values = {
      no: rowIndex + 1,
      date: dateLabel(receipt.date),
      worker: receipt.worker || '',
      vendor: receipt.vendor || '',
      category: receipt.category || '',
      site: receipt.site || '',
      supply: Number(receipt.supply) || 0,
      vat: Number(receipt.vat) || 0,
      total: Number(receipt.total) || 0,
      payment: receipt.payment || '',
      memo: receipt.memo || '',
      file: receipt.originalName || '',
      confirmedAt: receipt.confirmedAt ? String(receipt.confirmedAt).slice(0, 16).replace('T', ' ') : ''
    };
    columns.forEach((col, colIndex) => {
      const cell = row.getCell(colIndex + 1);
      const parsedDate = col.date ? excelDate(values[col.key]) : null;
      cell.value = parsedDate || values[col.key];
      cell.font = { name: FONT, size: 10, bold: Boolean(col.bold) };
      cell.alignment = { vertical: 'middle', horizontal: col.align };
      if (parsedDate) cell.numFmt = 'yyyy-mm-dd';
      if (col.number) cell.numFmt = '#,##0';
      cell.border = { bottom: { style: 'hair', color: { argb: LINE } } };
    });
    row.height = 20;
  });

  // 6) 합계 행
  const totalRowIndex = firstDataRow + receipts.length;
  const totalRow = ws.getRow(totalRowIndex);
  const sumCols = columns.map((col, index) => ({ ...col, index })).filter((col) => col.number);
  ws.mergeCells(totalRowIndex, 1, totalRowIndex, 4);
  const totalLabel = totalRow.getCell(1);
  totalLabel.value = `합계 (${receipts.length}건)`;
  totalLabel.font = { name: FONT, size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  totalLabel.alignment = { vertical: 'middle', horizontal: 'right' };
  totalLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ACCENT_FILL } };

  const fillRow = (from, to, argb) => {
    for (let i = from; i <= to; i += 1) {
      const cell = totalRow.getCell(i);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } };
      if (!cell.font || !cell.font.bold) {
        cell.font = { name: FONT, size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      }
    }
  };
  fillRow(1, lastCol, ACCENT_FILL);

  sumCols.forEach((col) => {
    const letter = colLetter(col.index + 1);
    const cell = totalRow.getCell(col.index + 1);
    const cached = receipts.reduce((sum, receipt) => sum + (Number(receipt[col.key]) || 0), 0);
    cell.value = receipts.length
      ? { formula: `SUM(${letter}${firstDataRow}:${letter}${totalRowIndex - 1})`, result: cached }
      : 0;
    cell.numFmt = '#,##0';
    cell.alignment = { vertical: 'middle', horizontal: 'right' };
    cell.font = { name: FONT, size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
  });
  totalRow.height = 26;

  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: lastCol } };

  // 7) 월별 요약 시트
  const summary = wb.addWorksheet('월별요약', { pageSetup: { fitToPage: true, fitToWidth: 1, paperSize: 9 } });
  summary.getColumn(1).width = 18;
  summary.getColumn(2).width = 10;
  summary.getColumn(3).width = 16;
  summary.getColumn(4).width = 14;
  summary.getColumn(5).width = 16;

  summary.mergeCells('A1:E1');
  const sTitle = summary.getCell('A1');
  sTitle.value = `${settings.companyName || ''} ${monthLabel(month)} 요약`;
  styleTitle(sTitle, 14);
  summary.getRow(1).height = 26;
  summary.mergeCells('A2:E2');
  const sSub = summary.getCell('A2');
  sSub.value = `${settings.teamName || ''} · ${categoryLabel || '전체'} · ${workerLabel || '전체 팀원'} · ${receipts.length}건`;
  sSub.font = { name: FONT, size: 10, color: { argb: 'FF475569' } };

  const headerStyle = (cell) => {
    cell.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  };

  const dataFirst = 5;
  const dataLast = dataFirst + receipts.length - 1;

  summary.getRow(4).values = ['계정과목', '건수', '공급가액', '부가세', '합계금액'];
  for (let c = 1; c <= 5; c += 1) headerStyle(summary.getRow(4).getCell(c));

  const categories = settings.categories && settings.categories.length ? settings.categories : ['자재비', '식대', '유류비', '기타'];
  const ledgerSheet = `'영수증장부'`;
  const catCol = colLetter(columns.findIndex((c) => c.key === 'category') + 1);
  const supplyCol = colLetter(columns.findIndex((c) => c.key === 'supply') + 1);
  const vatCol = colLetter(columns.findIndex((c) => c.key === 'vat') + 1);
  const totalCol = colLetter(columns.findIndex((c) => c.key === 'total') + 1);

  categories.forEach((category, index) => {
    const row = summary.getRow(5 + index);
    const list = receipts.filter((receipt) => receipt.category === category);
    const sumOf = (key) => list.reduce((sum, receipt) => sum + (Number(receipt[key]) || 0), 0);
    const ref = `$A${5 + index}`;
    row.getCell(1).value = category;
    row.getCell(2).value = { formula: `COUNTIF(${ledgerSheet}!${catCol}${dataFirst}:${catCol}${Math.max(dataFirst, dataLast)},${ref})`, result: list.length };
    row.getCell(3).value = { formula: `SUMIF(${ledgerSheet}!${catCol}${dataFirst}:${catCol}${Math.max(dataFirst, dataLast)},${ref},${ledgerSheet}!${supplyCol}${dataFirst}:${supplyCol}${Math.max(dataFirst, dataLast)})`, result: sumOf('supply') };
    row.getCell(4).value = { formula: `SUMIF(${ledgerSheet}!${catCol}${dataFirst}:${catCol}${Math.max(dataFirst, dataLast)},${ref},${ledgerSheet}!${vatCol}${dataFirst}:${vatCol}${Math.max(dataFirst, dataLast)})`, result: sumOf('vat') };
    row.getCell(5).value = { formula: `SUMIF(${ledgerSheet}!${catCol}${dataFirst}:${catCol}${Math.max(dataFirst, dataLast)},${ref},${ledgerSheet}!${totalCol}${dataFirst}:${totalCol}${Math.max(dataFirst, dataLast)})`, result: sumOf('total') };
    for (let c = 1; c <= 5; c += 1) {
      const cell = row.getCell(c);
      cell.font = { name: FONT, size: 10 };
      cell.border = { bottom: { style: 'hair', color: { argb: LINE } } };
      if (c >= 3) { cell.numFmt = '#,##0'; cell.alignment = { horizontal: 'right' }; }
      if (c === 2) cell.alignment = { horizontal: 'center' };
    }
  });

  const catTotalRow = 5 + categories.length;
  const catRow = summary.getRow(catTotalRow);
  catRow.getCell(1).value = '계정과목 합계';
  const sumAll = (key) => receipts.reduce((sum, receipt) => sum + (Number(receipt[key]) || 0), 0);
  const catTotals = [receipts.length, sumAll('supply'), sumAll('vat'), sumAll('total')];
  for (let c = 2; c <= 5; c += 1) {
    const letter = colLetter(c);
    catRow.getCell(c).value = { formula: `SUM(${letter}5:${letter}${catTotalRow - 1})`, result: catTotals[c - 2] };
  }
  for (let c = 1; c <= 5; c += 1) {
    const cell = catRow.getCell(c);
    cell.font = { name: FONT, size: 10, bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT_FILL } };
    if (c >= 3) { cell.numFmt = '#,##0'; cell.alignment = { horizontal: 'right' }; }
  }

  // 팀원별
  const workerTitleRow = catTotalRow + 2;
  summary.mergeCells(`A${workerTitleRow}:E${workerTitleRow}`);
  const wt = summary.getCell(`A${workerTitleRow}`);
  wt.value = '팀원별 취합';
  wt.font = { name: FONT, size: 12, bold: true, color: { argb: 'FF0F172A' } };

  const workerHeader = summary.getRow(workerTitleRow + 1);
  workerHeader.values = ['팀원', '건수', '공급가액', '부가세', '합계금액'];
  for (let c = 1; c <= 5; c += 1) headerStyle(workerHeader.getCell(c));

  const workers = Array.from(new Set(receipts.map((r) => r.worker).filter(Boolean)));
  const configured = settings.teamMembers || [];
  const workerList = [...configured.filter((w) => workers.includes(w)), ...workers.filter((w) => !configured.includes(w))];
  const workerCol = colLetter(columns.findIndex((c) => c.key === 'worker') + 1);
  workerList.forEach((worker, index) => {
    const row = summary.getRow(workerTitleRow + 2 + index);
    const list = receipts.filter((receipt) => receipt.worker === worker);
    const sumOf = (key) => list.reduce((sum, receipt) => sum + (Number(receipt[key]) || 0), 0);
    const ref = `$A${workerTitleRow + 2 + index}`;
    row.getCell(1).value = worker;
    row.getCell(2).value = { formula: `COUNTIF(${ledgerSheet}!${workerCol}${dataFirst}:${workerCol}${Math.max(dataFirst, dataLast)},${ref})`, result: list.length };
    row.getCell(3).value = { formula: `SUMIF(${ledgerSheet}!${workerCol}${dataFirst}:${workerCol}${Math.max(dataFirst, dataLast)},${ref},${ledgerSheet}!${supplyCol}${dataFirst}:${supplyCol}${Math.max(dataFirst, dataLast)})`, result: sumOf('supply') };
    row.getCell(4).value = { formula: `SUMIF(${ledgerSheet}!${workerCol}${dataFirst}:${workerCol}${Math.max(dataFirst, dataLast)},${ref},${ledgerSheet}!${vatCol}${dataFirst}:${vatCol}${Math.max(dataFirst, dataLast)})`, result: sumOf('vat') };
    row.getCell(5).value = { formula: `SUMIF(${ledgerSheet}!${workerCol}${dataFirst}:${workerCol}${Math.max(dataFirst, dataLast)},${ref},${ledgerSheet}!${totalCol}${dataFirst}:${totalCol}${Math.max(dataFirst, dataLast)})`, result: sumOf('total') };
    for (let c = 1; c <= 5; c += 1) {
      const cell = row.getCell(c);
      cell.font = { name: FONT, size: 10 };
      cell.border = { bottom: { style: 'hair', color: { argb: LINE } } };
      if (c >= 3) { cell.numFmt = '#,##0'; cell.alignment = { horizontal: 'right' }; }
      if (c === 2) cell.alignment = { horizontal: 'center' };
    }
  });

  // 전체 합계
  const grandRowIndex = workerTitleRow + 2 + workerList.length + 1;
  summary.mergeCells(`A${grandRowIndex}:B${grandRowIndex}`);
  const grandLabel = summary.getCell(`A${grandRowIndex}`);
  grandLabel.value = '총 합계';
  grandLabel.font = { name: FONT, size: 11, bold: true, color: { argb: 'FF0F172A' } };
  grandLabel.alignment = { horizontal: 'right' };
  const grandValues = [
    { col: 3, value: receipts.reduce((sum, r) => sum + (Number(r.supply) || 0), 0) },
    { col: 4, value: receipts.reduce((sum, r) => sum + (Number(r.vat) || 0), 0) },
    { col: 5, value: receipts.reduce((sum, r) => sum + (Number(r.total) || 0), 0) }
  ];
  grandValues.forEach(({ col, value }) => {
    const cell = summary.getCell(grandRowIndex, col);
    cell.value = value;
    cell.numFmt = '#,##0';
    cell.font = { name: FONT, size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ACCENT_FILL } };
    cell.alignment = { horizontal: 'right' };
  });

  // 8) 사용 안내 시트
  const guide = wb.addWorksheet('사용안내');
  guide.getColumn(1).width = 4;
  guide.getColumn(2).width = 96;
  const lines = [
    ['영수증톡톡 세무사 전달용 장부'],
    [''],
    ['· 이 파일은 팀원이 폰으로 올린 영수증을 검수한 뒤 자동으로 만든 장부입니다.'],
    ['· 모든 금액은 숫자로 들어가 있어 합계·검산·피벗이 그대로 됩니다.'],
    ['· 부가세는 영수증에 적힌 매입세액을 그대로 옮겼습니다. (공급가액 + 부가세 = 합계금액)'],
    ['· 검수 완료된 영수증만 들어 있습니다. 아직 검수하지 않은 사진은 앱의 [검수] 탭에 남아 있습니다.'],
    ['· 원본 사진은 앱의 data/uploads 폴더에 그대로 보관됩니다. (파일명은 [원본파일] 열과 같습니다)'],
    [''],
    ['문의: ' + (settings.companyName || '') + ' ' + (settings.teamName || '')]
  ];
  lines.forEach((row, index) => {
    const cell = guide.getCell(index + 1, 2);
    cell.value = row[0] || '';
    cell.font = { name: FONT, size: index === 0 ? 13 : 10, bold: index === 0 };
    cell.alignment = { wrapText: true, vertical: 'middle' };
  });

  return wb;
}

async function writeBuffer(options) {
  const wb = buildWorkbook(options);
  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

module.exports = { buildWorkbook, writeBuffer, monthLabel };
