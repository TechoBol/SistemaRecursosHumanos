import ExcelJS from "exceljs";
import techobolLogo from "../assets/logotechobol.png";
import megadisLogo from "../assets/logomegadis.png";
import rhinoconsLogo from "../assets/logorhinocons.jpeg";
import {
  MONTH_NAMES,
  getPayrollTheme,
  formatDatePdf,
  getFormattedUpdateTimestamp,
} from "../components/ui/PayrollPDF.styles";
import { getCompanyKey, getEmployeeFullName } from "./payrollClassification";

const COMPANY_LOCATION = "Cochabamba - Bolivia";
const MONEY_FORMAT = "#,##0.00";
const INTEGER_FORMAT = "#,##0";

const COMPANY_LOGOS = {
  TECHOBOL: { src: techobolLogo, extension: "png" },
  MEGADIS: { src: megadisLogo, extension: "png" },
  RHINOCONS: { src: rhinoconsLogo, extension: "jpeg" },
};

const rgbToArgb = ([r, g, b]) =>
  "FF" +
  [r, g, b]
    .map((val) =>
      Math.max(0, Math.min(255, Number(val) || 0))
        .toString(16)
        .padStart(2, "0")
        .toUpperCase()
    )
    .join("");

const makeFill = (argb) => ({
  type: "pattern",
  pattern: "solid",
  fgColor: { argb },
});

const makeBorder = (argb, style = "thin") => ({
  top: { style, color: { argb } },
  bottom: { style, color: { argb } },
  left: { style, color: { argb } },
  right: { style, color: { argb } },
});

const dataUrlToBytes = (dataUrl) => {
  const base64 = dataUrl.split(",")[1] || "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const loadLogoAsset = async (companyName) => {
  const companyKey = getCompanyKey(companyName);
  const logo = COMPANY_LOGOS[companyKey];
  if (!logo?.src) return null;

  let buffer;
  if (typeof logo.src === "string" && logo.src.startsWith("data:")) {
    buffer = dataUrlToBytes(logo.src);
  } else {
    const response = await fetch(logo.src);
    buffer = new Uint8Array(await response.arrayBuffer());
  }

  let width = 120;
  let height = 120;
  if (typeof Image !== "undefined") {
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = logo.src;
      });
      width = img.naturalWidth || img.width || 120;
      height = img.naturalHeight || img.height || 120;
    } catch {
      // Usar dimensiones por defecto si no hay entorno DOM
    }
  }

  return {
    buffer,
    extension: logo.extension,
    width,
    height,
  };
};

const applyRowStyles = (row, startCol, endCol, styleFactory) => {
  for (let col = startCol; col <= endCol; col++) {
    const cell = row.getCell(col);
    const styles = typeof styleFactory === "function" ? styleFactory(col) : styleFactory;
    if (styles.fill) cell.fill = styles.fill;
    if (styles.font) cell.font = styles.font;
    if (styles.alignment) cell.alignment = styles.alignment;
    if (styles.border) cell.border = styles.border;
    if (styles.numFmt) cell.numFmt = styles.numFmt;
  }
};

const sanitizeSheetName = (name, existingNames) => {
  const cleaned = String(name || "CIUDAD")
    .replace(/[\\/*?:[\]]/g, "")
    .trim()
    .slice(0, 31) || "PLANILLA";

  let candidate = cleaned;
  let counter = 2;
  while (existingNames.has(candidate)) {
    const suffix = ` (${counter})`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }
  existingNames.add(candidate);
  return candidate;
};

const COLUMNS = [
  { header: "Nro", width: 6, align: "center" },
  { header: "Tipo de documento de identidad", width: 15, align: "center" },
  { header: "Número de documento de identidad", width: 17, align: "center" },
  { header: "Lugar de expedición", width: 12, align: "center" },
  { header: "Fecha de nacimiento", width: 14, align: "center" },
  { header: "Apellidos", width: 24, align: "left" },
  { header: "Nombres", width: 24, align: "left" },
  { header: "País de nacionalidad", width: 16, align: "center" },
  { header: "Sexo", width: 8, align: "center" },
  { header: "¿Aporta a la AFP?", width: 12, align: "center" },
  { header: "Fecha de ingreso", width: 14, align: "center" },
  { header: "Fecha de retiro", width: 14, align: "center" },
  { header: "Motivo retiro", width: 14, align: "center" },
  { header: "Caja de salud", width: 12, align: "center" },
  { header: "AFP a la que aporta", width: 13, align: "center" },
  { header: "Sucursal o ubicación adicional", width: 18, align: "center" },
  { header: "Clasificación laboral", width: 14, align: "center" },
  { header: "Cargo contrato", width: 28, align: "left" },
  { header: "Modalidad de contrato", width: 14, align: "center" },
  { header: "Tipo contrato", width: 12, align: "center" },
  { header: "Días pagados", width: 12, align: "center", numFmt: INTEGER_FORMAT },
  { header: "Horas pagadas", width: 12, align: "center", numFmt: INTEGER_FORMAT },
  { header: "Haber Básico", width: 15, align: "right", numFmt: MONEY_FORMAT },
  { header: "Bono de antigüedad", width: 16, align: "right", numFmt: MONEY_FORMAT },
  { header: "Otros bonos", width: 14, align: "right", numFmt: MONEY_FORMAT },
  { header: "Aporte Caja Salud", width: 16, align: "right", numFmt: MONEY_FORMAT },
  { header: "Aporte AFP", width: 14, align: "right", numFmt: MONEY_FORMAT },
  { header: "Otros descuentos", width: 16, align: "right", numFmt: MONEY_FORMAT },
];

const TOTAL_COLS = COLUMNS.length;

const formatContractJobTitle = (employee) => {
  const raw = employee.contractJobTitleName;
  if (!raw || String(raw).trim().toLowerCase() === "sin cargo") {
    return "";
  }
  return String(raw).trim().toUpperCase();
};

const formatGender = (gender) => {
  if (!gender) return "";
  return String(gender).trim().toUpperCase().startsWith("F") ? "F" : "M";
};

export const exportFiscalPayrollExcel = async ({
  payrolls = [],
  company,
  periodMonth,
  periodYear,
}) => {
  const companyName = company?.name || "TECHO-BOL S.R.L.";
  const companyNit = company?.nit || "388711026";
  const theme = getPayrollTheme(companyName);
  const monthName = MONTH_NAMES[(periodMonth || 1) - 1] || "MES";
  const timestamp = getFormattedUpdateTimestamp();

  const colors = {
    primary: rgbToArgb(theme.primary),
    primaryDark: rgbToArgb(theme.primaryDark),
    totalsBg: rgbToArgb(theme.totalsBg),
    text: rgbToArgb(theme.text),
    mutedText: rgbToArgb(theme.mutedText),
    border: rgbToArgb(theme.border),
    white: "FFFFFFFF",
    zebra: "FFFAFBFD",
  };

  const workbook = new ExcelJS.Workbook();
  workbook.creator = companyName;
  workbook.created = new Date();

  let logoAsset = null;
  let logoId = null;
  try {
    logoAsset = await loadLogoAsset(companyName);
    if (logoAsset?.buffer) {
      logoId = workbook.addImage({
        buffer: logoAsset.buffer,
        extension: logoAsset.extension,
      });
    }
  } catch (err) {
    console.warn("No se pudo cargar el logo para el Excel fiscal:", err);
  }

  // Agrupar por ciudad igual que el PDF Fiscal
  const groupsByCity = {};
  payrolls.forEach((p) => {
    const cityName = (p.cityName || "SIN CIUDAD").trim().toUpperCase();
    if (!groupsByCity[cityName]) {
      groupsByCity[cityName] = [];
    }
    groupsByCity[cityName].push(p);
  });

  const sortedCities = Object.keys(groupsByCity).sort((a, b) =>
    a.localeCompare(b, "es", { sensitivity: "base" })
  );

  const usedSheetNames = new Set();
  const cellBorder = makeBorder(colors.border, "thin");
  const headerBorder = makeBorder(colors.white, "thin");

  sortedCities.forEach((cityName) => {
    const cityPayrolls = [...groupsByCity[cityName]].sort((a, b) =>
      getEmployeeFullName(a).localeCompare(getEmployeeFullName(b), "es", {
        sensitivity: "base",
      })
    );

    const sheetName = sanitizeSheetName(cityName, usedSheetNames);
    const worksheet = workbook.addWorksheet(sheetName, {
      views: [{ state: "frozen", ySplit: 6 }],
      pageSetup: {
        orientation: "landscape",
        paperSize: 5, // Legal
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    COLUMNS.forEach((col, idx) => {
      worksheet.getColumn(idx + 1).width = col.width;
    });

    // Encabezado institucional (Filas 1-4)
    worksheet.getRow(1).height = 8;
    worksheet.getRow(2).height = 22;
    worksheet.getRow(3).height = 17;
    worksheet.getRow(4).height = 16;
    worksheet.getRow(5).height = 8;

    if (logoId !== null && logoAsset) {
      const maxW = 36;
      const maxH = 44;
      const scale = Math.min(maxW / logoAsset.width, maxH / logoAsset.height);
      worksheet.addImage(logoId, {
        tl: { col: 0.15, row: 1.05 },
        ext: {
          width: Math.round(logoAsset.width * scale),
          height: Math.round(logoAsset.height * scale),
        },
        editAs: "oneCell",
      });
    }

    worksheet.mergeCells(2, 2, 2, 10);
    const compNameCell = worksheet.getCell(2, 2);
    compNameCell.value = companyName.toUpperCase();
    compNameCell.font = { name: "Calibri", size: 13, bold: true, color: { argb: colors.text } };
    compNameCell.alignment = { vertical: "middle", horizontal: "left" };

    worksheet.mergeCells(3, 2, 3, 10);
    const nitCell = worksheet.getCell(3, 2);
    nitCell.value = `NIT ${companyNit}`;
    nitCell.font = { name: "Calibri", size: 9, color: { argb: colors.mutedText } };
    nitCell.alignment = { vertical: "middle", horizontal: "left" };

    worksheet.mergeCells(4, 2, 4, 10);
    const locCell = worksheet.getCell(4, 2);
    locCell.value = COMPANY_LOCATION;
    locCell.font = { name: "Calibri", size: 9, color: { argb: colors.mutedText } };
    locCell.alignment = { vertical: "middle", horizontal: "left" };

    worksheet.mergeCells(2, 11, 2, TOTAL_COLS);
    const titleCell = worksheet.getCell(2, 11);
    titleCell.value = `PLANILLA FISCAL DE SUELDOS - ${cityName}`;
    titleCell.font = {
      name: "Calibri",
      size: 13,
      bold: true,
      color: { argb: colors.primaryDark },
    };
    titleCell.alignment = { vertical: "middle", horizontal: "right" };

    worksheet.mergeCells(3, 11, 3, TOTAL_COLS);
    const subtitleCell = worksheet.getCell(3, 11);
    subtitleCell.value = `CORRESPONDIENTE AL MES DE ${monthName} ${periodYear}`;
    subtitleCell.font = {
      name: "Calibri",
      size: 9.5,
      bold: true,
      color: { argb: colors.mutedText },
    };
    subtitleCell.alignment = { vertical: "middle", horizontal: "right" };

    worksheet.mergeCells(4, 11, 4, TOTAL_COLS);
    const genCell = worksheet.getCell(4, 11);
    genCell.value = `Generado: ${timestamp.dateLine}   ${timestamp.timeLine}`;
    genCell.font = { name: "Calibri", size: 8.5, color: { argb: colors.mutedText } };
    genCell.alignment = { vertical: "middle", horizontal: "right" };

    for (let c = 1; c <= TOTAL_COLS; c++) {
      worksheet.getCell(4, c).border = {
        bottom: { style: "medium", color: { argb: colors.primary } },
      };
    }

    // Encabezado de tabla (Fila 6)
    const headerRow = worksheet.getRow(6);
    headerRow.height = 32;
    COLUMNS.forEach((col, idx) => {
      headerRow.getCell(idx + 1).value = col.header;
    });
    applyRowStyles(headerRow, 1, TOTAL_COLS, () => ({
      fill: makeFill(colors.primary),
      font: { name: "Calibri", size: 9, bold: true, color: { argb: colors.white } },
      alignment: { vertical: "middle", horizontal: "center", wrapText: true },
      border: headerBorder,
    }));

    // Acumuladores de totales por ciudad
    const totals = {
      baseSalary: 0,
      seniorityBonus: 0,
      otherBonuses: 0,
      cns: 0,
      afpDeduction: 0,
      totalDeductions: 0,
    };

    cityPayrolls.forEach((emp, idx) => {
      const baseSalary = Number(emp.baseSalary || 0);
      const seniorityBonus = Number(emp.seniorityBonus || 0);
      const otherBonuses = Number(emp.otherBonuses || 0);
      const cns = Number((Number(emp.grossPay || 0) * 0.1).toFixed(2));
      const afpDeduction = Number(emp.afpDeduction || 0);
      const totalDeductions = Number(emp.totalDeductions || 0);

      totals.baseSalary += baseSalary;
      totals.seniorityBonus += seniorityBonus;
      totals.otherBonuses += otherBonuses;
      totals.cns += cns;
      totals.afpDeduction += afpDeduction;
      totals.totalDeductions += totalDeductions;

      const rowValues = [
        idx + 1,
        emp.employeeDocumentNumber ? "CI" : "",
        emp.employeeDocumentNumber || "",
        (emp.employeeCiExtension || "").toUpperCase(),
        emp.employeeBirthDate ? formatDatePdf(emp.employeeBirthDate) : "",
        (emp.employeeLastNames || "").toUpperCase(),
        (emp.employeeFirstNames || "").toUpperCase(),
        (emp.employeeNationality || "BOLIVIANA").toUpperCase(),
        formatGender(emp.employeeGender),
        1,
        emp.hireDate ? formatDatePdf(emp.hireDate) : "",
        emp.endDate ? formatDatePdf(emp.endDate) : "",
        "",
        1,
        3,
        "",
        5,
        formatContractJobTitle(emp),
        1,
        1,
        Number(emp.workedDays ?? 30),
        8,
        baseSalary,
        seniorityBonus,
        otherBonuses,
        cns,
        afpDeduction,
        totalDeductions,
      ];

      const dataRow = worksheet.addRow(rowValues);
      dataRow.height = 20;
      const rowFill = idx % 2 === 1 ? makeFill(colors.zebra) : makeFill(colors.white);

      applyRowStyles(dataRow, 1, TOTAL_COLS, (colIdx) => {
        const colDef = COLUMNS[colIdx - 1];
        return {
          fill: rowFill,
          font: { name: "Calibri", size: 9, color: { argb: colors.text } },
          alignment: {
            vertical: "middle",
            horizontal: colDef.align || "center",
            wrapText: colIdx === 6 || colIdx === 7 || colIdx === 18,
          },
          border: cellBorder,
          numFmt: colDef.numFmt,
        };
      });
    });

    // Fila de totales de la ciudad
    const totalRow = worksheet.addRow([
      `TOTAL ${cityName}`,
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      Number(totals.baseSalary.toFixed(2)),
      Number(totals.seniorityBonus.toFixed(2)),
      Number(totals.otherBonuses.toFixed(2)),
      Number(totals.cns.toFixed(2)),
      Number(totals.afpDeduction.toFixed(2)),
      Number(totals.totalDeductions.toFixed(2)),
    ]);
    totalRow.height = 21;
    worksheet.mergeCells(totalRow.number, 1, totalRow.number, 22);
    applyRowStyles(totalRow, 1, TOTAL_COLS, (colIdx) => ({
      fill: makeFill(colors.totalsBg),
      font: { name: "Calibri", size: 9.5, bold: true, color: { argb: colors.primaryDark } },
      alignment: {
        vertical: "middle",
        horizontal: colIdx <= 22 ? "right" : "right",
      },
      border: cellBorder,
      numFmt: colIdx >= 23 ? MONEY_FORMAT : undefined,
    }));
  });

  // Descargar archivo
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const sanitizedCompanyName = (companyName || "empresa")
    .replace(/[^a-zA-Z0-9]/g, "_")
    .toLowerCase();
  const fileName = `${sanitizedCompanyName}_fiscal_${periodYear}_${String(
    periodMonth
  ).padStart(2, "0")}.xlsx`;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
};
