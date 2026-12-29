import jsPDF from "jspdf";

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const UNITS = [
  "",
  "uno",
  "dos",
  "tres",
  "cuatro",
  "cinco",
  "seis",
  "siete",
  "ocho",
  "nueve",
];

const TEENS = [
  "diez",
  "once",
  "doce",
  "trece",
  "catorce",
  "quince",
  "dieciséis",
  "diecisiete",
  "dieciocho",
  "diecinueve",
];

const TENS = [
  "",
  "diez",
  "veinte",
  "treinta",
  "cuarenta",
  "cincuenta",
  "sesenta",
  "setenta",
  "ochenta",
  "noventa",
];

const HUNDREDS = [
  "",
  "ciento",
  "doscientos",
  "trescientos",
  "cuatrocientos",
  "quinientos",
  "seiscientos",
  "setecientos",
  "ochocientos",
  "novecientos",
];

const convertGroup = (n) => {
  if (n === 0) return "";
  if (n === 100) return "cien";

  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  let result = hundreds > 0 ? HUNDREDS[hundreds] : "";

  if (rest === 0) return result;
  if (result) result += " ";

  if (rest < 10) {
    result += UNITS[rest];
  } else if (rest < 20) {
    result += TEENS[rest - 10];
  } else if (rest < 30) {
    if (rest === 20) {
      result += "veinte";
    } else {
      const unit = rest - 20;
      const veintis = [
        "",
        "veintiuno",
        "veintidós",
        "veintitrés",
        "veinticuatro",
        "veinticinco",
        "veintiséis",
        "veintisiete",
        "veintiocho",
        "veintinueve",
      ];
      result += veintis[unit];
    }
  } else {
    const ten = Math.floor(rest / 10);
    const unit = rest % 10;
    result += TENS[ten];
    if (unit > 0) {
      result += ` y ${UNITS[unit]}`;
    }
  }

  return result;
};

const integerToWordsEs = (num) => {
  if (num === 0) return "cero";

  const millions = Math.floor(num / 1_000_000);
  const thousands = Math.floor((num % 1_000_000) / 1000);
  const remainder = num % 1000;

  const parts = [];

  if (millions > 0) {
    parts.push(millions === 1 ? "un millón" : `${convertGroup(millions)} millones`);
  }

  if (thousands > 0) {
    parts.push(thousands === 1 ? "mil" : `${convertGroup(thousands)} mil`);
  }

  if (remainder > 0) {
    parts.push(convertGroup(remainder));
  }

  return parts.join(" ").trim();
};

const numberToAmountWordsEs = (value = 0) => {
  const numeric = Number(value) || 0;
  const fixed = Math.abs(numeric).toFixed(2);
  const [intPartStr, decPartStr] = fixed.split(".");
  const intPart = Number(intPartStr);
  const words = integerToWordsEs(intPart);
  const capitalized = words.charAt(0).toUpperCase() + words.slice(1);
  return `${capitalized} ${decPartStr}/100`;
};

const formatAmountNumber = (value = 0) => {
  const numeric = Number(value) || 0;
  return `${numeric.toFixed(2)}-`;
};

const parseAdvanceDateParts = (dateStr = "") => {
  const parts = String(dateStr).split("T")[0].split("-");
  if (parts.length !== 3) {
    return { day: "", month: "", year: "" };
  }
  const [year, monthNum, day] = parts;
  const monthIdx = Number(monthNum) - 1;
  return {
    day: String(Number(day)).padStart(2, "0"),
    month: MONTH_NAMES[monthIdx] || "",
    year,
  };
};

const toDateKey = (value) => {
  if (!value) return "";
  return String(value).split("T")[0];
};

const resolveContractForAdvance = (employee, advanceDate) => {
  const contracts = Array.isArray(employee?.contracts) ? employee.contracts : [];
  if (contracts.length === 0) return null;

  const targetDate = toDateKey(advanceDate);
  if (targetDate) {
    const matched = contracts.find((contract) => {
      const hire = toDateKey(contract.hireDate);
      const end = toDateKey(contract.endDate);
      if (hire && targetDate < hire) return false;
      if (end && targetDate > end) return false;
      return true;
    });
    if (matched) return matched;
  }

  return contracts.find((c) => c.isActive) || contracts[0];
};

const drawReceiptCopy = ({
  doc,
  x,
  y,
  width,
  height,
  companyLegalName,
  companyAddress,
  receiptNumber,
  amountFormatted,
  amountWords,
  day,
  month,
  year,
  concept,
  employeeName,
  contractJobTitle,
}) => {
  const blueText = [31, 78, 121];
  const blackText = [20, 20, 20];
  const borderColor = [40, 40, 40];

  // Outer box
  doc.setDrawColor(...borderColor);
  doc.setLineWidth(0.45);
  doc.rect(x, y, width, height);

  doc.setLineWidth(0.2);
  doc.rect(x + 1.2, y + 1.2, width - 2.4, height - 2.4);

  const innerX = x + 6;
  const innerRight = x + width - 6;
  const innerWidth = innerRight - innerX;

  // Top-left company info box
  const companyBoxW = 54;
  const companyBoxH = 17;
  const companyBoxY = y + 5;
  doc.setLineWidth(0.35);
  doc.rect(innerX, companyBoxY, companyBoxW, companyBoxH);

  doc.setTextColor(...blueText);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  const companyTitleLines = companyLegalName
    ? doc.splitTextToSize(companyLegalName, companyBoxW - 4)
    : [];
  let companyTextY = companyBoxY + 5;
  if (companyTitleLines.length > 0) {
    doc.text(companyTitleLines.slice(0, 2), innerX + companyBoxW / 2, companyTextY, {
      align: "center",
    });
    companyTextY += Math.min(companyTitleLines.length, 2) * 3.6;
  }

  if (companyAddress) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7.2);
    const addressLines = doc.splitTextToSize(companyAddress, companyBoxW - 4);
    doc.text(addressLines.slice(0, 2), innerX + companyBoxW / 2, companyTextY + 0.5, {
      align: "center",
    });
  }

  // Top-right receipt number box
  const numBoxW = 36;
  const numBoxH = 7;
  const numBoxX = innerRight - numBoxW;
  const numBoxY = y + 5;
  doc.setLineWidth(0.35);
  doc.rect(numBoxX, numBoxY, numBoxW, numBoxH);
  doc.setTextColor(...blackText);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(`N°  ${receiptNumber}`, numBoxX + numBoxW / 2, numBoxY + 4.8, {
    align: "center",
  });

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13.5);
  doc.setTextColor(...blackText);
  doc.text("RECIBO DE ANTICIPOS", x + width / 2, y + 27.5, { align: "center" });

  // Amount & Date row
  const row1Y = y + 36.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...blueText);
  doc.text("Bs.", innerX, row1Y);
  doc.text(amountFormatted, innerX + 10, row1Y);
  doc.setDrawColor(...borderColor);
  doc.setLineWidth(0.25);
  doc.line(innerX, row1Y + 1.5, innerX + 58, row1Y + 1.5);

  // Date grid: DIA | 30 | MES | Septiembre | AÑO | 2026
  const dateCols = [
    { label: "DIA", w: 12, isHeader: true },
    { label: day, w: 13, isHeader: false },
    { label: "MES", w: 13, isHeader: true },
    { label: month, w: 28, isHeader: false },
    { label: "AÑO", w: 13, isHeader: true },
    { label: year, w: 15, isHeader: false },
  ];
  const dateTotalW = dateCols.reduce((sum, c) => sum + c.w, 0);
  let curDateX = innerRight - dateTotalW;
  const dateBoxY = row1Y - 4.8;
  const dateBoxH = 6.2;

  dateCols.forEach((col) => {
    doc.rect(curDateX, dateBoxY, col.w, dateBoxH);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    doc.setTextColor(...(col.isHeader ? blackText : blueText));
    doc.text(String(col.label || ""), curDateX + col.w / 2, dateBoxY + 4.3, {
      align: "center",
    });
    curDateX += col.w;
  });

  // Son:
  const sonY = y + 46.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...blackText);
  doc.text("Son:", innerX, sonY);
  doc.setTextColor(...blueText);
  doc.text(amountWords, innerX + 18, sonY);
  doc.line(innerX + 16, sonY + 1.4, innerRight, sonY + 1.4);

  // Nombre o razón social del empleador:
  const employerY = y + 57;
  const rightFieldX = innerX + 76;
  doc.setTextColor(...blackText);
  doc.text("Nombre o razón social del empleador:", innerX, employerY);
  doc.setTextColor(...blueText);
  if (companyLegalName) {
    doc.text(companyLegalName, (rightFieldX + innerRight) / 2, employerY, {
      align: "center",
    });
  }
  doc.line(rightFieldX, employerY + 1.4, innerRight, employerY + 1.4);

  // Concepto:
  const conceptY = y + 66.5;
  doc.setTextColor(...blackText);
  doc.text("Concepto:", innerX, conceptY);
  doc.setTextColor(...blueText);
  doc.text(concept, (rightFieldX + innerRight) / 2, conceptY, {
    align: "center",
  });
  doc.line(rightFieldX, conceptY + 1.4, innerRight, conceptY + 1.4);

  // Trabajador: ... Cargo: ...
  const workerY = y + 76;
  const workerLineStart = innerX + 20;
  const workerLineEnd = innerX + 94;
  const cargoLabelX = innerX + 98;
  const cargoLineStart = innerX + 112;

  doc.setTextColor(...blackText);
  doc.text("Trabajador:", innerX, workerY);
  doc.setTextColor(...blueText);
  doc.text(employeeName, (workerLineStart + workerLineEnd) / 2, workerY, {
    align: "center",
    maxWidth: workerLineEnd - workerLineStart - 2,
  });
  doc.line(workerLineStart, workerY + 1.4, workerLineEnd, workerY + 1.4);

  doc.setTextColor(...blackText);
  doc.text("Cargo:", cargoLabelX, workerY);
  doc.setTextColor(...blueText);
  if (contractJobTitle) {
    doc.text(contractJobTitle, (cargoLineStart + innerRight) / 2, workerY, {
      align: "center",
      maxWidth: innerRight - cargoLineStart - 2,
    });
  }
  doc.line(cargoLineStart, workerY + 1.4, innerRight, workerY + 1.4);

  // Signatures
  const sigLineY = y + 96;
  const sigW = 58;
  const leftSigX = innerX + 14;
  const rightSigX = innerRight - sigW - 10;

  doc.setDrawColor(...borderColor);
  doc.setLineWidth(0.3);
  doc.line(leftSigX, sigLineY, leftSigX + sigW, sigLineY);
  doc.line(rightSigX, sigLineY, rightSigX + sigW, sigLineY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...blackText);
  doc.text("Entregue conforme", leftSigX + sigW / 2, sigLineY + 4.5, {
    align: "center",
  });
  doc.text("CI........................................", leftSigX + 8, sigLineY + 9.2);

  doc.text("Recibí conforme", rightSigX + sigW / 2, sigLineY + 4.5, {
    align: "center",
  });
  doc.text("CI........................................", rightSigX + 8, sigLineY + 9.2);
};

export const generateAdvanceReceiptPdf = ({ record, employee }) => {
  if (!record || !employee) return;

  const contract = resolveContractForAdvance(employee, record.date);
  const companyLegalName =
    contract?.contractCompany?.legalName ||
    contract?.contractCompany?.name ||
    "";
  const companyAddress = contract?.contractCompany?.address || "";
  const contractJobTitle = contract?.contractJobTitle?.name || "";

  const firstName = employee.firstName || employee.firstNames || "";
  const lastName = employee.lastName || employee.lastNames || "";
  const employeeName = `${firstName} ${lastName}`.trim() || "-";

  const receiptNumber = String(record.id || 0).padStart(7, "0");
  const amountFormatted = formatAmountNumber(record.amount);
  const amountWords = numberToAmountWordsEs(record.amount);
  const { day, month, year } = parseAdvanceDateParts(record.date);
  const concept = record.type === "debt" ? "Deuda" : "Anticipo de salario";

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "letter",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const boxWidth = pageWidth - marginX * 2;
  const boxHeight = 116;

  // Mitad superior (Empresa)
  drawReceiptCopy({
    doc,
    x: marginX,
    y: 12,
    width: boxWidth,
    height: boxHeight,
    companyLegalName,
    companyAddress,
    receiptNumber,
    amountFormatted,
    amountWords,
    day,
    month,
    year,
    concept,
    employeeName,
    contractJobTitle,
  });

  // Mitad inferior (Empleado)
  drawReceiptCopy({
    doc,
    x: marginX,
    y: 148,
    width: boxWidth,
    height: boxHeight,
    companyLegalName,
    companyAddress,
    receiptNumber,
    amountFormatted,
    amountWords,
    day,
    month,
    year,
    concept,
    employeeName,
    contractJobTitle,
  });

  const safeEmployeeName = employeeName
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");

  doc.save(`recibo_anticipo_${receiptNumber}_${safeEmployeeName || "empleado"}.pdf`);
};
