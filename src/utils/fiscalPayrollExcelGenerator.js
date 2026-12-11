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
const NET_SALARY_FORMAT = "#,##0.0";
const INTEGER_FORMAT = "#,##0";

const LEGAL_REPRESENTATIVE = {
  name: "RAMIRO LIMA HUARACHI",
  documentNumber: "3538458 OR",
  address: "Calle Barcelona s/n V. Pagador - Cochabamba",
};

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
      // Usar dimensiones por defecto si no hay entorno DOM completo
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
  const cleaned =
    String(name || "CIUDAD")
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

// 21 columnas idénticas al PDF de Planilla Fiscal
const COLUMN_WIDTHS = [
  6,   // 1. N°
  32,  // 2. APELLIDOS Y NOMBRES
  14,  // 3. CI
  14,  // 4. NAC.
  15,  // 5. FECHA DE NACIMIENTO
  9,   // 6. SEXO F/M
  26,  // 7. CARGO
  14,  // 8. FECHA DE INGRESO
  14,  // 9. HABER BÁSICO
  9,   // 10. DÍAS TRAB
  14,  // 11. SUELDO BÁSICO
  14,  // 12. BONOS -> ANTIGÜEDAD
  14,  // 13. BONOS -> OTROS BONOS
  14,  // 14. TOTAL GANADO
  14,  // 15. APORTE CNS 10%
  14,  // 16. DESCUENTOS -> GESTORA (AFP)
  14,  // 17. DESCUENTOS -> PERM. / FALTAS
  14,  // 18. DESCUENTOS -> ANTICIPOS
  14,  // 19. TOTAL DESC.
  15,  // 20. LÍQUIDO PAGABLE
  18,  // 21. FIRMA
];

const TOTAL_COLS = COLUMN_WIDTHS.length;

export const exportFiscalPayrollExcel = async ({
  payrolls = [],
  company,
  periodMonth,
  periodYear,
}) => {
  const companyName = company?.name || "TECHO-BOL S.R.L.";
  const companyLegalName = company?.legalName || companyName;
  const companyTaxId = company?.taxId || "";
  const roeNumber = company?.roeNumber || "-";
  const theme = getPayrollTheme(companyName);
  const monthName = (MONTH_NAMES[(periodMonth || 1) - 1] || "MES").toUpperCase();
  const timestamp = getFormattedUpdateTimestamp();

  const colors = {
    primary: rgbToArgb(theme.primary),
    primaryDark: rgbToArgb(theme.primaryDark),
    subheaderBg: rgbToArgb(theme.subheaderBg),
    totalsBg: rgbToArgb(theme.totalsBg),
    liquidHighlightBg: rgbToArgb(theme.liquidHighlightBg),
    liquidHighlightText: rgbToArgb(theme.liquidHighlightText),
    text: rgbToArgb(theme.text),
    mutedText: rgbToArgb(theme.mutedText),
    border: rgbToArgb(theme.border),
    borderSoft: rgbToArgb(theme.borderSoft),
    white: "FFFFFFFF",
    zebra: "FFFAFBFD",
  };

  const workbook = new ExcelJS.Workbook();
  workbook.creator = companyLegalName;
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

  // Agrupar empleados por ciudad igual que el PDF Fiscal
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

    let healthInsuranceNumber = "-";
    if (Array.isArray(company?.healthInsurances) && company.healthInsurances.length > 0) {
      const match = company.healthInsurances.find(
        (hi) => hi.city?.name?.trim().toLowerCase() === cityName.trim().toLowerCase()
      );
      if (match?.employerNumber) {
        healthInsuranceNumber = match.employerNumber;
      }
    }

    const sheetName = sanitizeSheetName(cityName, usedSheetNames);
    const worksheet = workbook.addWorksheet(sheetName, {
      views: [{ state: "frozen", ySplit: 8 }],
      pageSetup: {
        orientation: "landscape",
        paperSize: 5, // Legal
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    COLUMN_WIDTHS.forEach((w, idx) => {
      worksheet.getColumn(idx + 1).width = w;
    });

    // Encabezado institucional (Filas 1-5)
    worksheet.getRow(1).height = 8;
    worksheet.getRow(2).height = 22;
    worksheet.getRow(3).height = 17;
    worksheet.getRow(4).height = 16;
    worksheet.getRow(5).height = 18;
    worksheet.getRow(6).height = 8;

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

    worksheet.mergeCells(2, 2, 2, 7);
    const compNameCell = worksheet.getCell(2, 2);
    compNameCell.value = companyLegalName.toUpperCase();
    compNameCell.font = { name: "Calibri", size: 13, bold: true, color: { argb: colors.text } };
    compNameCell.alignment = { vertical: "middle", horizontal: "left" };

    worksheet.mergeCells(3, 2, 3, 7);
    const nitCell = worksheet.getCell(3, 2);
    nitCell.value = companyTaxId ? `NIT ${companyTaxId}` : "";
    nitCell.font = { name: "Calibri", size: 9, color: { argb: colors.mutedText } };
    nitCell.alignment = { vertical: "middle", horizontal: "left" };

    worksheet.mergeCells(4, 2, 4, 7);
    const locCell = worksheet.getCell(4, 2);
    locCell.value = COMPANY_LOCATION;
    locCell.font = { name: "Calibri", size: 9, color: { argb: colors.mutedText } };
    locCell.alignment = { vertical: "middle", horizontal: "left" };

    worksheet.mergeCells(2, 8, 2, 16);
    const titleCell = worksheet.getCell(2, 8);
    titleCell.value = `PLANILLA FISCAL DE SUELDOS - ${cityName}`;
    titleCell.font = {
      name: "Calibri",
      size: 13,
      bold: true,
      color: { argb: colors.primary },
    };
    titleCell.alignment = { vertical: "middle", horizontal: "center" };

    worksheet.mergeCells(3, 8, 3, 16);
    const subtitleCell = worksheet.getCell(3, 8);
    subtitleCell.value = `CORRESPONDIENTE AL MES DE ${monthName} ${periodYear}`;
    subtitleCell.font = {
      name: "Calibri",
      size: 9.5,
      bold: true,
      color: { argb: colors.mutedText },
    };
    subtitleCell.alignment = { vertical: "middle", horizontal: "center" };

    // Datos de registro patronal (ROE y Caja de Salud) igual que en el PDF
    worksheet.mergeCells(5, 2, 5, 10);
    const roeCell = worksheet.getCell(5, 2);
    roeCell.value = `Nº IDENTIFICADOR EMPLEADOR (MIN. TRABAJO): ${roeNumber}`;
    roeCell.font = { name: "Calibri", size: 8.5, bold: true, color: { argb: colors.primaryDark } };
    roeCell.alignment = { vertical: "middle", horizontal: "left" };

    worksheet.mergeCells(5, 11, 5, TOTAL_COLS);
    const cnsRegCell = worksheet.getCell(5, 11);
    cnsRegCell.value = `Nº DE EMPLEADOR (CAJA DE SALUD): ${healthInsuranceNumber}`;
    cnsRegCell.font = { name: "Calibri", size: 8.5, bold: true, color: { argb: colors.primaryDark } };
    cnsRegCell.alignment = { vertical: "middle", horizontal: "right" };

    worksheet.mergeCells(2, 17, 2, TOTAL_COLS);
    const genCell = worksheet.getCell(2, 17);
    genCell.value = `Generado: ${timestamp.dateLine}   ${timestamp.timeLine}`;
    genCell.font = { name: "Calibri", size: 8.5, color: { argb: colors.mutedText } };
    genCell.alignment = { vertical: "middle", horizontal: "right" };

    for (let c = 1; c <= TOTAL_COLS; c++) {
      worksheet.getCell(5, c).border = {
        bottom: { style: "medium", color: { argb: colors.primary } },
      };
    }

    // Cabecera de tabla en 2 filas (Filas 7 y 8) idéntica al PDF Fiscal
    const headerRow1 = worksheet.getRow(7);
    const headerRow2 = worksheet.getRow(8);
    headerRow1.height = 20;
    headerRow2.height = 20;

    headerRow1.getCell(1).value = "N°";
    headerRow1.getCell(2).value = "APELLIDOS Y NOMBRES";
    headerRow1.getCell(3).value = "CI";
    headerRow1.getCell(4).value = "NAC.";
    headerRow1.getCell(5).value = "FECHA DE\nNACIMIENTO";
    headerRow1.getCell(6).value = "SEXO\nF/M";
    headerRow1.getCell(7).value = "CARGO";
    headerRow1.getCell(8).value = "FECHA\nDE INGRESO";
    headerRow1.getCell(9).value = "HABER\nBÁSICO";
    headerRow1.getCell(10).value = "DÍAS\nTRAB";
    headerRow1.getCell(11).value = "SUELDO\nBÁSICO";
    headerRow1.getCell(12).value = "BONOS";
    headerRow1.getCell(14).value = "TOTAL\nGANADO";
    headerRow1.getCell(15).value = "APORTE\nCNS 10%";
    headerRow1.getCell(16).value = "DESCUENTOS";
    headerRow1.getCell(19).value = "TOTAL\nDESC.";
    headerRow1.getCell(20).value = "LÍQUIDO\nPAGABLE";
    headerRow1.getCell(21).value = "FIRMA";

    headerRow2.getCell(12).value = "ANTIGÜEDAD";
    headerRow2.getCell(13).value = "OTROS BONOS";
    headerRow2.getCell(16).value = "GESTORA (AFP)";
    headerRow2.getCell(17).value = "PERM. / FALTAS";
    headerRow2.getCell(18).value = "ANTICIPOS";

    // RowSpan 2 para columnas simples, ColSpan para BONOS (12-13) y DESCUENTOS (16-18)
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 19, 20, 21].forEach((col) => {
      worksheet.mergeCells(7, col, 8, col);
    });
    worksheet.mergeCells(7, 12, 7, 13);
    worksheet.mergeCells(7, 16, 7, 18);

    applyRowStyles(headerRow1, 1, TOTAL_COLS, (col) => ({
      fill: makeFill(col === 20 ? colors.primaryDark : colors.primary),
      font: { name: "Calibri", size: 8.5, bold: true, color: { argb: colors.white } },
      alignment: { vertical: "middle", horizontal: "center", wrapText: true },
      border: headerBorder,
    }));

    applyRowStyles(headerRow2, 1, TOTAL_COLS, (col) => ({
      fill: makeFill(
        col === 20
          ? colors.primaryDark
          : [12, 13, 16, 17, 18].includes(col)
          ? colors.subheaderBg
          : colors.primary
      ),
      font: { name: "Calibri", size: 8.5, bold: true, color: { argb: colors.white } },
      alignment: { vertical: "middle", horizontal: "center", wrapText: true },
      border: headerBorder,
    }));

    // Acumuladores de totales por ciudad
    const cityTotals = {
      baseSalary: 0,
      earnedSalary: 0,
      seniorityBonus: 0,
      otherBonuses: 0,
      grossPay: 0,
      cns: 0,
      afpDeduction: 0,
      absenceDeduction: 0,
      advanceDeduction: 0,
      totalDeductions: 0,
      netSalary: 0,
    };

    cityPayrolls.forEach((employee, idx) => {
      const baseSalary = Number(employee.baseSalary || 0);
      const workedDays = Number(employee.workedDays ?? 30);
      const earnedSalary = Number(employee.earnedSalary || 0);
      const seniorityBonus = Number(employee.seniorityBonus || 0);
      const otherBonuses = Number(employee.otherBonuses || 0);
      const grossPay = Number(employee.grossPay || 0);
      const cns = Number((grossPay * 0.1).toFixed(2));
      const afpDeduction = Number(employee.afpDeduction || 0);
      const absenceDeduction = Number(employee.absenceDeduction || 0);
      const advanceDeduction = Number(employee.advanceDeduction || 0);
      const totalDeductions = Number(employee.totalDeductions || 0);
      const netSalary = Number(employee.netSalary || 0);

      cityTotals.baseSalary += baseSalary;
      cityTotals.earnedSalary += earnedSalary;
      cityTotals.seniorityBonus += seniorityBonus;
      cityTotals.otherBonuses += otherBonuses;
      cityTotals.grossPay += grossPay;
      cityTotals.cns += cns;
      cityTotals.afpDeduction += afpDeduction;
      cityTotals.absenceDeduction += absenceDeduction;
      cityTotals.advanceDeduction += advanceDeduction;
      cityTotals.totalDeductions += totalDeductions;
      cityTotals.netSalary += netSalary;

      const ciFull = employee.employeeDocumentNumber
        ? `${employee.employeeDocumentNumber}${
            employee.employeeCiExtension ? ` ${employee.employeeCiExtension}` : ""
          }`
        : "-";
      const nationality = (employee.employeeNationality || "BOLIVIANA").toUpperCase();
      const birthDate = employee.employeeBirthDate
        ? formatDatePdf(employee.employeeBirthDate)
        : "-";
      const gender = employee.employeeGender
        ? employee.employeeGender.toUpperCase().startsWith("F")
          ? "F"
          : "M"
        : "-";

      const dataRow = worksheet.addRow([
        idx + 1,
        getEmployeeFullName(employee).toUpperCase(),
        ciFull,
        nationality,
        birthDate,
        gender,
        (employee.contractJobTitleName || "-").toUpperCase(),
        formatDatePdf(employee.hireDate),
        baseSalary,
        workedDays,
        earnedSalary,
        seniorityBonus,
        otherBonuses,
        grossPay,
        cns,
        afpDeduction,
        absenceDeduction,
        advanceDeduction,
        totalDeductions,
        netSalary,
        "",
      ]);
      dataRow.height = 20;

      const rowFill = idx % 2 === 1 ? makeFill(colors.zebra) : makeFill(colors.white);
      applyRowStyles(dataRow, 1, TOTAL_COLS, (col) => {
        const isLeft = col === 2 || col === 7;
        const isRightMoney =
          col === 9 || (col >= 11 && col <= 20);
        const isNetCol = col === 20;
        const isGrossCol = col === 14;

        return {
          fill: rowFill,
          font: {
            name: "Calibri",
            size: 9,
            bold: isNetCol || isGrossCol,
            color: { argb: isNetCol ? colors.primaryDark : colors.text },
          },
          alignment: {
            vertical: "middle",
            horizontal: isLeft ? "left" : isRightMoney ? "right" : "center",
            wrapText: col === 2 || col === 7,
          },
          border: cellBorder,
          numFmt:
            col === 10
              ? INTEGER_FORMAT
              : isNetCol
              ? NET_SALARY_FORMAT
              : isRightMoney
              ? MONEY_FORMAT
              : undefined,
        };
      });
    });

    // Fila de totales (TOTAL GENERAL) con colSpan 8 igual al PDF Fiscal
    const totalRow = worksheet.addRow([
      "TOTAL GENERAL",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      Number(cityTotals.baseSalary.toFixed(2)),
      "",
      Number(cityTotals.earnedSalary.toFixed(2)),
      Number(cityTotals.seniorityBonus.toFixed(2)),
      Number(cityTotals.otherBonuses.toFixed(2)),
      Number(cityTotals.grossPay.toFixed(2)),
      Number(cityTotals.cns.toFixed(2)),
      Number(cityTotals.afpDeduction.toFixed(2)),
      Number(cityTotals.absenceDeduction.toFixed(2)),
      Number(cityTotals.advanceDeduction.toFixed(2)),
      Number(cityTotals.totalDeductions.toFixed(2)),
      Number(cityTotals.netSalary.toFixed(2)),
      "",
    ]);
    totalRow.height = 22;
    worksheet.mergeCells(totalRow.number, 1, totalRow.number, 8);

    applyRowStyles(totalRow, 1, TOTAL_COLS, (col) => {
      const isNet = col === 20;
      const isHighlightText = col <= 8 || col === 14;
      return {
        fill: makeFill(isNet ? colors.liquidHighlightBg : colors.totalsBg),
        font: {
          name: "Calibri",
          size: isNet ? 10 : 9,
          bold: true,
          color: {
            argb: isNet
              ? colors.liquidHighlightText
              : isHighlightText
              ? colors.primaryDark
              : colors.text,
          },
        },
        alignment: {
          vertical: "middle",
          horizontal: col === 10 || col === 21 ? "center" : "right",
        },
        border: cellBorder,
        numFmt: isNet
          ? NET_SALARY_FORMAT
          : col === 9 || (col >= 11 && col <= 19)
          ? MONEY_FORMAT
          : undefined,
      };
    });

    // Bloque de firma del representante legal debajo de cada ciudad (igual que el PDF Fiscal)
    const sigValueRowIdx = totalRow.number + 3;
    const sigLabelRowIdx = sigValueRowIdx + 1;
    const sigAddrRowIdx = sigLabelRowIdx + 2;

    worksheet.getRow(sigValueRowIdx).height = 18;
    worksheet.getRow(sigLabelRowIdx).height = 16;
    worksheet.getRow(sigAddrRowIdx).height = 16;

    // Col 1: Nombre del representante legal (Cols 3..8)
    worksheet.mergeCells(sigValueRowIdx, 3, sigValueRowIdx, 8);
    worksheet.mergeCells(sigLabelRowIdx, 3, sigLabelRowIdx, 8);
    const sigNameCell = worksheet.getCell(sigValueRowIdx, 3);
    sigNameCell.value = LEGAL_REPRESENTATIVE.name;
    sigNameCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: colors.primaryDark } };
    sigNameCell.alignment = { vertical: "middle", horizontal: "center" };

    const sigNameLabel = worksheet.getCell(sigLabelRowIdx, 3);
    sigNameLabel.value = "NOMBRE DEL EMPLEADOR O REPRESENTANTE LEGAL";
    sigNameLabel.font = { name: "Calibri", size: 8.5, color: { argb: colors.primaryDark } };
    sigNameLabel.alignment = { vertical: "middle", horizontal: "center" };

    // Col 2: N° de documento de identidad (Cols 10..14)
    worksheet.mergeCells(sigValueRowIdx, 10, sigValueRowIdx, 14);
    worksheet.mergeCells(sigLabelRowIdx, 10, sigLabelRowIdx, 14);
    const sigDocCell = worksheet.getCell(sigValueRowIdx, 10);
    sigDocCell.value = LEGAL_REPRESENTATIVE.documentNumber;
    sigDocCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: colors.primaryDark } };
    sigDocCell.alignment = { vertical: "middle", horizontal: "center" };

    const sigDocLabel = worksheet.getCell(sigLabelRowIdx, 10);
    sigDocLabel.value = "N° DE DOCUMENTO DE IDENTIDAD";
    sigDocLabel.font = { name: "Calibri", size: 8.5, color: { argb: colors.primaryDark } };
    sigDocLabel.alignment = { vertical: "middle", horizontal: "center" };

    // Col 3: Firma (Cols 16..20)
    worksheet.mergeCells(sigValueRowIdx, 16, sigValueRowIdx, 20);
    worksheet.mergeCells(sigLabelRowIdx, 16, sigLabelRowIdx, 20);
    const sigSpaceLabel = worksheet.getCell(sigLabelRowIdx, 16);
    sigSpaceLabel.value = "FIRMA";
    sigSpaceLabel.font = { name: "Calibri", size: 8.5, color: { argb: colors.primaryDark } };
    sigSpaceLabel.alignment = { vertical: "middle", horizontal: "center" };

    // Líneas horizontales debajo de los valores
    [
      [3, 8],
      [10, 14],
      [16, 20],
    ].forEach(([startC, endC]) => {
      for (let c = startC; c <= endC; c++) {
        worksheet.getCell(sigValueRowIdx, c).border = {
          bottom: { style: "thin", color: { argb: colors.primaryDark } },
        };
      }
    });

    // Dirección del representante legal centrada debajo
    worksheet.mergeCells(sigAddrRowIdx, 3, sigAddrRowIdx, 20);
    const sigAddrCell = worksheet.getCell(sigAddrRowIdx, 3);
    sigAddrCell.value = `Dirección del representante legal: ${LEGAL_REPRESENTATIVE.address}`;
    sigAddrCell.font = { name: "Calibri", size: 9, bold: true, color: { argb: colors.primaryDark } };
    sigAddrCell.alignment = { vertical: "middle", horizontal: "center" };
  });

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
