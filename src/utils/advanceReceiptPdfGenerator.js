import jsPDF from "jspdf";
import techobolLogo from "../assets/logotechobol.png";
import megadisLogo from "../assets/logomegadis.png";
import rhinoconsLogo from "../assets/logorhinocons.jpeg";
import {
  MONTH_NAMES,
  formatMoneyPdf,
  getPayrollTheme,
} from "../components/ui/PayrollPDF.styles";

const COMPANY_LOGOS = {
  TECHOBOL: {
    src: techobolLogo,
    format: "PNG",
  },
  MEGADIS: {
    src: megadisLogo,
    format: "PNG",
  },
  RHINOCONS: {
    src: rhinoconsLogo,
    format: "JPEG",
  },
};

const getCompanyKey = (companyName = "") => {
  const name = String(companyName).toLowerCase();
  if (name.includes("megadis")) return "MEGADIS";
  if (name.includes("rhinocons")) return "RHINOCONS";
  if (name.includes("techo")) return "TECHOBOL";
  return null;
};

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });

const getCompanyLogo = async (companyName) => {
  const key = getCompanyKey(companyName);
  if (!key) return null;
  const logo = COMPANY_LOGOS[key];
  try {
    const image = await loadImage(logo.src);
    return {
      image,
      format: logo.format,
    };
  } catch {
    return null;
  }
};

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
  return `${capitalized} ${decPartStr}/100 bolivianos`;
};

const parseAdvanceDateParts = (dateStr = "") => {
  const parts = String(dateStr).split("T")[0].split("-");
  if (parts.length !== 3) {
    return { day: "", month: "", year: "" };
  }
  const [year, monthNum, day] = parts;
  const monthIdx = Number(monthNum);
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
  copyLabel,
  theme,
  logo,
  companyLegalName,
  companyTaxId,
  companyAddress,
  receiptNumber,
  amountFormatted,
  amountWords,
  day,
  month,
  year,
  concept,
  employeeName,
  employeeCi,
  contractJobTitle,
}) => {
  const darkText = [15, 23, 42];
  const labelText = [51, 65, 85];
  const mutedText = [100, 116, 139];
  const boxBorder = [203, 213, 225];
  const lineGray = [203, 213, 225];
  const sigLineGray = [148, 163, 184];

  // Outer card border
  doc.setDrawColor(...boxBorder);
  doc.setLineWidth(0.35);
  doc.rect(x, y, width, height);

  const innerX = x + 7;
  const innerRight = x + width - 7;

  // Header left: Logo + Company Legal Name + NIT + Address
  const headerTopY = y + 6;
  const logoSize = 13;
  let companyTextX = innerX;

  if (logo?.image) {
    const imgRatio = logo.image.width / logo.image.height || 1;
    let drawW = logoSize;
    let drawH = logoSize;
    if (imgRatio > 1) {
      drawH = logoSize / imgRatio;
    } else {
      drawW = logoSize * imgRatio;
    }
    const logoOffsetY = headerTopY + (logoSize - drawH) / 2;
    doc.addImage(logo.image, logo.format, innerX, logoOffsetY, drawW, drawH);
    companyTextX = innerX + logoSize + 4;
  }

  let infoY = headerTopY + 3.5;
  if (companyLegalName) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...darkText);
    doc.text(companyLegalName, companyTextX, infoY);
    infoY += 4.3;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(...mutedText);

  if (companyTaxId) {
    doc.text(`NIT ${companyTaxId}`, companyTextX, infoY);
    infoY += 3.8;
  }

  if (companyAddress) {
    const addressLines = doc.splitTextToSize(companyAddress, 85);
    doc.text(addressLines.slice(0, 2), companyTextX, infoY);
  }

  // Header right: Copy label + N.º 0000055
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...mutedText);
  doc.text(copyLabel, innerRight, headerTopY + 2.5, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(...darkText);
  doc.text(`N.º ${receiptNumber}`, innerRight, headerTopY + 7.5, {
    align: "right",
  });

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13.5);
  doc.setTextColor(...theme.primary);
  doc.text("RECIBO DE ANTICIPO", x + width / 2, y + 27.5, { align: "center" });

  // Amount & Date row
  const row1Y = y + 38.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...labelText);
  doc.text("Bs.", innerX, row1Y);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...darkText);
  doc.text(amountFormatted, innerX + 10, row1Y);

  doc.setDrawColor(...lineGray);
  doc.setLineWidth(0.3);
  doc.line(innerX + 8, row1Y + 1.6, innerX + 44, row1Y + 1.6);

  // Date fields: Día [30] Mes [Septiembre] Año [2026]
  const dateY = row1Y;
  const yearLineEnd = innerRight;
  const yearLineStart = yearLineEnd - 17;
  const yearLabelX = yearLineStart - 8;

  const monthLineEnd = yearLabelX - 4;
  const monthLineStart = monthLineEnd - 29;
  const monthLabelX = monthLineStart - 9;

  const dayLineEnd = monthLabelX - 4;
  const dayLineStart = dayLineEnd - 13;
  const dayLabelX = dayLineStart - 8;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...labelText);
  doc.text("Día", dayLabelX, dateY);
  doc.text("Mes", monthLabelX, dateY);
  doc.text("Año", yearLabelX, dateY);

  doc.setTextColor(...darkText);
  doc.setFontSize(9.5);
  doc.text(day, (dayLineStart + dayLineEnd) / 2, dateY, { align: "center" });
  doc.text(month, (monthLineStart + monthLineEnd) / 2, dateY, { align: "center" });
  doc.text(year, (yearLineStart + yearLineEnd) / 2, dateY, { align: "center" });

  doc.line(dayLineStart, dateY + 1.6, dayLineEnd, dateY + 1.6);
  doc.line(monthLineStart, dateY + 1.6, monthLineEnd, dateY + 1.6);
  doc.line(yearLineStart, dateY + 1.6, yearLineEnd, dateY + 1.6);

  // Son:
  const sonY = y + 49;
  const sonLineStart = innerX + 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...labelText);
  doc.text("Son:", innerX, sonY);
  doc.setTextColor(...darkText);
  doc.text(amountWords, sonLineStart + 2, sonY, {
    maxWidth: innerRight - sonLineStart - 3,
  });
  doc.line(sonLineStart, sonY + 1.6, innerRight, sonY + 1.6);

  // Nombre o razón social del empleador:
  const employerY = y + 59.5;
  const rightFieldX = innerX + 74;
  doc.setTextColor(...labelText);
  doc.text("Nombre o razón social del empleador:", innerX, employerY);
  doc.setTextColor(...darkText);
  if (companyLegalName) {
    doc.text(companyLegalName, rightFieldX + 2, employerY, {
      maxWidth: innerRight - rightFieldX - 3,
    });
  }
  doc.line(rightFieldX, employerY + 1.6, innerRight, employerY + 1.6);

  // Concepto:
  const conceptY = y + 69;
  doc.setTextColor(...labelText);
  doc.text("Concepto:", innerX, conceptY);
  doc.setTextColor(...darkText);
  doc.text(concept, rightFieldX + 2, conceptY);
  doc.line(rightFieldX, conceptY + 1.6, innerRight, conceptY + 1.6);

  // Trabajador: ... Cargo: ...
  const workerY = y + 78.5;
  const workerLineStart = innerX + 21;
  const workerLineEnd = innerX + 88;
  const cargoLabelX = innerX + 94;
  const cargoLineStart = innerX + 108;

  doc.setTextColor(...labelText);
  doc.text("Trabajador:", innerX, workerY);
  doc.setTextColor(...darkText);
  doc.text(employeeName, workerLineStart + 2, workerY, {
    maxWidth: workerLineEnd - workerLineStart - 3,
  });
  doc.line(workerLineStart, workerY + 1.6, workerLineEnd, workerY + 1.6);

  doc.setTextColor(...labelText);
  doc.text("Cargo:", cargoLabelX, workerY);
  doc.setTextColor(...darkText);
  if (contractJobTitle) {
    doc.text(contractJobTitle, cargoLineStart + 2, workerY, {
      maxWidth: innerRight - cargoLineStart - 3,
    });
  }
  doc.line(cargoLineStart, workerY + 1.6, innerRight, workerY + 1.6);

  // Signatures
  const sigLineY = y + 97;
  const sigW = 58;
  const leftSigX = innerX + 12;
  const rightSigX = innerRight - sigW - 12;

  doc.setDrawColor(...sigLineGray);
  doc.setLineWidth(0.35);
  doc.line(leftSigX, sigLineY, leftSigX + sigW, sigLineY);
  doc.line(rightSigX, sigLineY, rightSigX + sigW, sigLineY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...labelText);
  doc.text("Entregué conforme", leftSigX + sigW / 2, sigLineY + 4.5, {
    align: "center",
  });
  doc.text("Recibí conforme", rightSigX + sigW / 2, sigLineY + 4.5, {
    align: "center",
  });

  doc.setFontSize(8.2);
  doc.setTextColor(...mutedText);
  doc.setDrawColor(...lineGray);
  doc.setLineWidth(0.28);

  doc.text("C.I.:", leftSigX + 11, sigLineY + 9.5);
  doc.line(leftSigX + 19, sigLineY + 11, leftSigX + 47, sigLineY + 11);

  doc.text("C.I.:", rightSigX + 11, sigLineY + 9.5);
  if (employeeCi) {
    doc.setTextColor(...darkText);
    doc.text(employeeCi, rightSigX + 33, sigLineY + 9.5, { align: "center" });
  }
  doc.line(rightSigX + 19, sigLineY + 11, rightSigX + 47, sigLineY + 11);
};

export const generateAdvanceReceiptPdf = async ({ record, employee }) => {
  if (!record || !employee) return;

  const contract = resolveContractForAdvance(employee, record.date);
  const companyNameForTheme =
    contract?.contractCompany?.name ||
    contract?.contractCompany?.legalName ||
    "";
  const companyLegalName =
    contract?.contractCompany?.legalName ||
    contract?.contractCompany?.name ||
    "";
  const companyTaxId = contract?.contractCompany?.taxId || "";
  const companyAddress = contract?.contractCompany?.address || "";
  const contractJobTitle = contract?.contractJobTitle?.name || "";

  const theme = companyNameForTheme
    ? getPayrollTheme(companyNameForTheme)
    : { primary: [30, 41, 59] };
  const logo = companyNameForTheme
    ? await getCompanyLogo(companyNameForTheme)
    : null;

  const firstName = employee.firstName || employee.firstNames || "";
  const lastName = employee.lastName || employee.lastNames || "";
  const employeeName = `${firstName} ${lastName}`.trim() || "-";

  const docNum = employee.ci || employee.documentNumber || "";
  const ciExt = employee.ciExtension || "";
  const employeeCi = docNum ? `${docNum}${ciExt ? ` ${ciExt}` : ""}` : "";

  const receiptNumber = String(record.id || 0).padStart(7, "0");
  const amountFormatted = formatMoneyPdf(record.amount);
  const amountWords = numberToAmountWordsEs(record.amount);
  const { day, month, year } = parseAdvanceDateParts(record.date);
  const concept = "Anticipo de salario";

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "letter",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const boxWidth = pageWidth - marginX * 2;
  const boxHeight = 114;

  // Mitad superior (Original · Empresa)
  drawReceiptCopy({
    doc,
    x: marginX,
    y: 12,
    width: boxWidth,
    height: boxHeight,
    copyLabel: "ORIGINAL · EMPRESA",
    theme,
    logo,
    companyLegalName,
    companyTaxId,
    companyAddress,
    receiptNumber,
    amountFormatted,
    amountWords,
    day,
    month,
    year,
    concept,
    employeeName,
    employeeCi,
    contractJobTitle,
  });

  // Línea punteada de corte en el centro
  const cutY = 139.7;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.setLineDashPattern([2, 2], 0);
  doc.line(marginX, cutY, pageWidth - marginX, cutY);
  doc.setLineDashPattern([], 0);

  // Mitad inferior (Copia · Trabajador)
  drawReceiptCopy({
    doc,
    x: marginX,
    y: 153,
    width: boxWidth,
    height: boxHeight,
    copyLabel: "COPIA · TRABAJADOR",
    theme,
    logo,
    companyLegalName,
    companyTaxId,
    companyAddress,
    receiptNumber,
    amountFormatted,
    amountWords,
    day,
    month,
    year,
    concept,
    employeeName,
    employeeCi,
    contractJobTitle,
  });

  const safeEmployeeName = employeeName
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");

  doc.save(`recibo_anticipo_${receiptNumber}_${safeEmployeeName || "empleado"}.pdf`);
};
