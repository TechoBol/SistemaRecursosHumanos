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
import {
  calculatePayrollTotals,
  getCompanyKey,
  getEmployeeFullName,
  buildIncidentsAndAdvancesMaps,
  buildEmployeeObservations,
  isContractEndingInPayrollPeriod,
  groupConsolidatedPayrolls,
  computeNetByContractType,
  formatContractSummaryLabel,
} from "./payrollClassification";

const COMPANY_LOCATION = "Cochabamba - Bolivia";
const MONEY_FORMAT = "#,##0.00";
const NET_SALARY_FORMAT = "#,##0.0";
const INTEGER_FORMAT = "#,##0";

const COMPANY_LOGOS = {
  TECHOBOL: { src: techobolLogo, extension: "png" },
  MEGADIS: { src: megadisLogo, extension: "png" },
  RHINOCONS: { src: rhinoconsLogo, extension: "jpeg" },
};

const rgbToArgb = ([r, g, b]) =>
  "FF" +
  [r, g, b]
    .map((val) => Math.max(0, Math.min(255, Number(val) || 0)).toString(16).padStart(2, "0").toUpperCase())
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

const buildTotalsExcelRow = (worksheet, totals, colors, label, level = "general") => {
  const isGeneral = level === "general";
  const isFiscal = level === "fiscal";
  const isDivision = level === "division";

  const fillColor = isDivision ? "FFF8FAFC" : colors.totalsBg;
  const labelTextColor = isDivision ? "FF475569" : colors.primaryDark;
  const fontSize = isGeneral ? 10 : isFiscal ? 9.5 : 9;

  const row = worksheet.addRow([
    label,
    "",
    "",
    "",
    "",
    Number(totals.baseSalary || 0),
    null,
    Number(totals.earnedSalary || 0),
    Number(totals.seniorityBonus || 0),
    Number(totals.otherBonuses || 0),
    Number(totals.grossPay || 0),
    "",
    Number(totals.afpDeduction || 0),
    Number(totals.absenceDeduction || 0),
    Number(totals.advanceDeduction || 0),
    Number(totals.totalDeductions || 0),
    Number(totals.netSalary || 0),
  ]);

  row.height = isGeneral ? 21 : isFiscal ? 19 : 18;
  worksheet.mergeCells(row.number, 1, row.number, 5);

  const cellBorder = makeBorder(colors.border, "thin");

  applyRowStyles(row, 1, 17, (col) => {
    const isLabelCols = col <= 5;
    const isGrossCol = col === 11;
    const isNetCol = col === 17;

    let cellFill = makeFill(fillColor);
    let textColor = isLabelCols ? labelTextColor : isGrossCol ? colors.primaryDark : colors.text;
    let cellFontSize = fontSize;

    if (isNetCol && (isGeneral || isFiscal)) {
      cellFill = makeFill(colors.liquidHighlightBg);
      textColor = isGeneral ? colors.liquidHighlightText : colors.primaryDark;
      cellFontSize = isGeneral ? 10.5 : 9.8;
    } else if (isNetCol) {
      textColor = colors.primaryDark;
    }

    return {
      fill: cellFill,
      font: {
        name: "Calibri",
        size: cellFontSize,
        bold: true,
        color: { argb: textColor },
      },
      alignment: {
        vertical: "middle",
        horizontal: "right",
      },
      border: cellBorder,
      numFmt:
        isNetCol
          ? NET_SALARY_FORMAT
          : col >= 6 && col !== 7 && col !== 12
            ? MONEY_FORMAT
            : undefined,
    };
  });

  return row;
};

export const exportConsolidatedPayrollExcel = async ({
  payrolls = [],
  company = null,
  periodMonth = new Date().getMonth() + 1,
  periodYear = new Date().getFullYear(),
  totals = null,
  incidents = [],
  advances = [],
}) => {
  const companyName = company?.name || "";
  const companyLegalName = company?.legalName || companyName;
  const companyTaxId = company?.taxId || "";
  const theme = getPayrollTheme(companyName);
  const colors = {
    primary: rgbToArgb(theme.primary),
    primaryDark: rgbToArgb(theme.primaryDark),
    subheaderBg: rgbToArgb(theme.subheaderBg),
    branchBg: rgbToArgb(theme.branchBg),
    branchText: rgbToArgb(theme.branchText),
    liquidHighlightBg: rgbToArgb(theme.liquidHighlightBg),
    liquidHighlightText: rgbToArgb(theme.liquidHighlightText),
    totalsBg: rgbToArgb(theme.totalsBg),
    text: rgbToArgb(theme.text),
    mutedText: rgbToArgb(theme.mutedText),
    border: rgbToArgb(theme.border),
    borderSoft: rgbToArgb(theme.borderSoft),
    white: rgbToArgb(theme.white),
  };

  const monthName = MONTH_NAMES[periodMonth] || "";
  const subtitle = `CORRESPONDIENTE AL MES DE ${monthName.toUpperCase()} ${periodYear}`;
  const timestamp = getFormattedUpdateTimestamp();
  const { incidentsMap, advancesMap } = buildIncidentsAndAdvancesMaps(incidents, advances);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sistema Recursos Humanos";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet("Planilla Consolidada", {
    views: [{ state: "frozen", ySplit: 7, showGridLines: true }],
    pageSetup: {
      orientation: "landscape",
      paperSize: 5, // Legal
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.35,
        right: 0.35,
        top: 0.45,
        bottom: 0.5,
        header: 0.25,
        footer: 0.25,
      },
    },
    headerFooter: {
      oddFooter: `&L${companyName} • Planilla Consolidada • ${monthName} ${periodYear}&RPágina &P de &N`,
    },
  });

  // 17 columnas con anchos calibrados
  worksheet.columns = [
    { width: 7.5 },  // 1: N° (espacio suficiente para contener el logo sin invadir la col B)
    { width: 34 },   // 2: APELLIDOS Y NOMBRES
    { width: 28 },   // 3: CARGO
    { width: 13 },   // 4: FECHA DE INGRESO
    { width: 14 },   // 5: TIPO CONTRATO
    { width: 14 },   // 6: HABER BÁSICO
    { width: 10 },   // 7: DÍAS TRAB.
    { width: 14 },   // 8: SUELDO BÁSICO
    { width: 14 },   // 9: ANTIGÜEDAD
    { width: 14 },   // 10: OTROS BONOS
    { width: 14 },   // 11: TOTAL GANADO
    { width: 38 },   // 12: OBSERVACIONES
    { width: 14 },   // 13: GESTORA (AFP)
    { width: 14 },   // 14: PERM. / FALTAS
    { width: 14 },   // 15: ANTICIPOS
    { width: 14 },   // 16: TOTAL DESC.
    { width: 16 },   // 17: LÍQUIDO PAGABLE
  ];

  // =========================================================================
  // ENCABEZADO DE EMPRESA, TÍTULO Y METADATA (Filas 1 a 5)
  // =========================================================================
  worksheet.getRow(1).height = 14;
  worksheet.getRow(2).height = 19;
  worksheet.getRow(3).height = 15;
  worksheet.getRow(4).height = 15;
  worksheet.getRow(5).height = 8;

  // Logo de empresa en A1:A4
  try {
    const logoAsset = await loadLogoAsset(companyName);
    if (logoAsset) {
      const imageId = workbook.addImage({
        buffer: logoAsset.buffer,
        extension: logoAsset.extension,
      });
      const maxW = 48;
      const maxH = 48;
      const scale = Math.min(maxW / logoAsset.width, maxH / logoAsset.height);
      worksheet.addImage(imageId, {
        tl: { col: 0.12, row: 0.65 },
        ext: {
          width: Math.round(logoAsset.width * scale),
          height: Math.round(logoAsset.height * scale),
        },
        editAs: "oneCell",
      });
    }
  } catch (logoErr) {
    console.warn("No se pudo incrustar el logo en Excel:", logoErr);
  }

  // Datos legales de empresa (B2:E4)
  worksheet.mergeCells("B2:E2");
  const companyNameCell = worksheet.getCell("B2");
  companyNameCell.value = companyLegalName || companyName;
  companyNameCell.font = { name: "Calibri", size: 12, bold: true, color: { argb: "FF0F172A" } };
  companyNameCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  worksheet.mergeCells("B3:E3");
  const nitCell = worksheet.getCell("B3");
  nitCell.value = companyTaxId ? `NIT ${companyTaxId}` : "";
  nitCell.font = { name: "Calibri", size: 9, color: { argb: colors.mutedText } };
  nitCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  worksheet.mergeCells("B4:E4");
  const locationCell = worksheet.getCell("B4");
  locationCell.value = COMPANY_LOCATION;
  locationCell.font = { name: "Calibri", size: 9, color: { argb: colors.mutedText } };
  locationCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  // Título central (F2:M4)
  worksheet.mergeCells("F2:M2");
  const titleCell = worksheet.getCell("F2");
  titleCell.value = "PLANILLA CONSOLIDADA DE SUELDOS";
  titleCell.font = { name: "Calibri", size: 14, bold: true, color: { argb: colors.primary } };
  titleCell.alignment = { vertical: "middle", horizontal: "center" };

  worksheet.mergeCells("F3:M3");
  const subtitleCell = worksheet.getCell("F3");
  subtitleCell.value = subtitle;
  subtitleCell.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: colors.mutedText } };
  subtitleCell.alignment = { vertical: "middle", horizontal: "center" };

  for (let col = 9; col <= 10; col++) {
    worksheet.getCell(4, col).border = {
      top: { style: "medium", color: { argb: colors.primary } },
    };
  }

  // Caja de generación (N2:Q4)
  worksheet.mergeCells("N2:Q2");
  worksheet.mergeCells("N3:Q3");
  worksheet.mergeCells("N4:Q4");

  const metaLabel = worksheet.getCell("N2");
  metaLabel.value = "Generado:";
  metaLabel.font = { name: "Calibri", size: 8.5, bold: true, color: { argb: colors.mutedText } };
  metaLabel.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  const metaDate = worksheet.getCell("N3");
  metaDate.value = timestamp.dateLine;
  metaDate.font = { name: "Calibri", size: 9, color: { argb: colors.text } };
  metaDate.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  const metaTime = worksheet.getCell("N4");
  metaTime.value = timestamp.timeLine;
  metaTime.font = { name: "Calibri", size: 8.5, color: { argb: colors.mutedText } };
  metaTime.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  for (let r = 2; r <= 4; r++) {
    for (let c = 14; c <= 17; c++) {
      const cell = worksheet.getCell(r, c);
      cell.fill = makeFill("FFFAFCFF");
      cell.border = {
        top: r === 2 ? { style: "thin", color: { argb: colors.borderSoft } } : undefined,
        bottom: r === 4 ? { style: "thin", color: { argb: colors.borderSoft } } : undefined,
        left: c === 14 ? { style: "thin", color: { argb: colors.borderSoft } } : undefined,
        right: c === 17 ? { style: "thin", color: { argb: colors.borderSoft } } : undefined,
      };
    }
  }

  // =========================================================================
  // CABECERA DE LA TABLA (Filas 6 y 7)
  // =========================================================================
  const headerRow1 = worksheet.getRow(6);
  const headerRow2 = worksheet.getRow(7);
  headerRow1.height = 20;
  headerRow2.height = 22;

  const row1Values = [
    "N°",
    "APELLIDOS Y NOMBRES",
    "CARGO",
    "FECHA\nDE INGRESO",
    "TIPO\nCONTRATO",
    "HABER\nBÁSICO",
    "DÍAS\nTRAB.",
    "SUELDO\nBÁSICO",
    "BONOS",
    "",
    "TOTAL\nGANADO",
    "OBSERVACIONES\n(FALTAS / PERMISOS / ANTICIPOS)",
    "DESCUENTOS",
    "",
    "",
    "TOTAL\nDESC.",
    "LÍQUIDO\nPAGABLE",
  ];
  row1Values.forEach((val, idx) => {
    headerRow1.getCell(idx + 1).value = val;
  });

  headerRow2.getCell(9).value = "ANTIGÜEDAD";
  headerRow2.getCell(10).value = "OTROS BONOS";
  headerRow2.getCell(13).value = "GESTORA (AFP)";
  headerRow2.getCell(14).value = "PERM. / FALTAS";
  headerRow2.getCell(15).value = "ANTICIPOS";

  [1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 16, 17].forEach((col) => {
    worksheet.mergeCells(6, col, 7, col);
  });
  worksheet.mergeCells(6, 9, 6, 10); // BONOS
  worksheet.mergeCells(6, 13, 6, 15); // DESCUENTOS

  const headerBorder = makeBorder(colors.white, "thin");
  applyRowStyles(headerRow1, 1, 17, (col) => ({
    fill: makeFill(col === 17 ? colors.primaryDark : colors.primary),
    font: { name: "Calibri", size: 9, bold: true, color: { argb: colors.white } },
    alignment: { vertical: "middle", horizontal: "center", wrapText: true },
    border: headerBorder,
  }));
  applyRowStyles(headerRow2, 1, 17, (col) => ({
    fill: makeFill(
      col === 17
        ? colors.primaryDark
        : col === 9 || col === 10 || col === 13 || col === 14 || col === 15
          ? colors.subheaderBg
          : colors.primary
    ),
    font: { name: "Calibri", size: 8.5, bold: true, color: { argb: colors.white } },
    alignment: { vertical: "middle", horizontal: "center", wrapText: true },
    border: headerBorder,
  }));

  // =========================================================================
  // CUERPO DE LA PLANILLA (Por empresa fiscal, categorías centrales y sucursales)
  // =========================================================================
  const fiscalGroups = groupConsolidatedPayrolls(payrolls, companyName);
  const cellBorder = makeBorder(colors.border, "thin");
  let index = 1;
  let zebraToggle = false;

  fiscalGroups.forEach(({ fiscalKey, divisions, fiscalTotals }) => {
    // Cabecera de Empresa Fiscal
    const fiscalRow = worksheet.addRow([`  EMPRESA FISCAL: ${fiscalKey}`]);
    fiscalRow.height = 20;
    worksheet.mergeCells(fiscalRow.number, 1, fiscalRow.number, 17);
    applyRowStyles(fiscalRow, 1, 17, {
      fill: makeFill(colors.subheaderBg),
      font: { name: "Calibri", size: 9.5, bold: true, color: { argb: colors.white } },
      alignment: { vertical: "middle", horizontal: "left" },
      border: cellBorder,
    });

    divisions.forEach((division) => {
      // Cabecera de División / Sucursal
      const divRow = worksheet.addRow([`    ${division.title.toUpperCase()}`]);
      divRow.height = 18;
      worksheet.mergeCells(divRow.number, 1, divRow.number, 17);
      applyRowStyles(divRow, 1, 17, {
        fill: makeFill(colors.branchBg),
        font: { name: "Calibri", size: 9, bold: true, color: { argb: colors.branchText } },
        alignment: { vertical: "middle", horizontal: "left" },
        border: cellBorder,
      });

      zebraToggle = false;
      division.payrolls.forEach((emp) => {
        const endsThisMonth = isContractEndingInPayrollPeriod(
          emp,
          periodMonth,
          periodYear
        );
        const observationsText = buildEmployeeObservations(
          emp,
          incidentsMap,
          advancesMap,
          periodMonth,
          periodYear
        );
        const obsLines = observationsText === "-" ? 1 : observationsText.split("\n").length;

        const empRow = worksheet.addRow([
          index++,
          getEmployeeFullName(emp).toUpperCase(),
          (emp.contractJobTitleName || emp.jobTitleName || "-").toUpperCase(),
          formatDatePdf(emp.hireDate),
          (emp.employeeType || "Fiscal").toUpperCase(),
          Number(emp.baseSalary || 0),
          Number(emp.workedDays ?? 30),
          Number(emp.earnedSalary || 0),
          Number(emp.seniorityBonus || 0),
          Number(emp.otherBonuses || 0),
          Number(emp.grossPay || 0),
          observationsText,
          Number(emp.afpDeduction || 0),
          Number(emp.absenceDeduction || 0),
          Number(emp.advanceDeduction || 0),
          Number(emp.totalDeductions || 0),
          Number(emp.netSalary || 0),
        ]);

        empRow.height = Math.max(18, obsLines * 12.5 + 5);
        const rowBg = zebraToggle ? "FFFDFEFF" : colors.white;
        zebraToggle = !zebraToggle;

        applyRowStyles(empRow, 1, 17, (col) => {
          const isName = col === 2;
          const isObs = col === 12;
          const isNet = col === 17;
          const isGross = col === 11;
          const isCenter = col === 1 || col === 4 || col === 5 || col === 7;
          const isLeft = isName || col === 3 || isObs;

          return {
            fill: makeFill((isName || isObs) && endsThisMonth ? "FFFFF4DA" : rowBg),
            font: {
              name: "Calibri",
              size: isObs ? 8 : 9,
              bold: isGross || isNet,
              color: {
                argb: isNet
                  ? colors.primaryDark
                  : isObs && observationsText === "-"
                    ? "FF94A3B8"
                    : isObs
                      ? "FF334155"
                      : colors.text,
              },
            },
            alignment: {
              vertical: "middle",
              horizontal: isLeft ? "left" : isCenter ? "center" : "right",
              wrapText: isObs || col === 2 || col === 3,
            },
            border: cellBorder,
            numFmt:
              col === 1 || col === 7
                ? INTEGER_FORMAT
                : isNet
                  ? NET_SALARY_FORMAT
                  : col >= 6 && col !== 12
                    ? MONEY_FORMAT
                    : undefined,
          };
        });
      });

      buildTotalsExcelRow(
        worksheet,
        division.totals,
        colors,
        `TOTAL ${division.title.toUpperCase()}`,
        "division"
      );
    });

    buildTotalsExcelRow(
      worksheet,
      fiscalTotals,
      colors,
      `TOTAL EMPRESA FISCAL: ${fiscalKey}`,
      "fiscal"
    );
  });

  // Total General
  const overallTotals = totals || calculatePayrollTotals(payrolls);
  buildTotalsExcelRow(worksheet, overallTotals, colors, "TOTAL GENERAL", "general");

  // =========================================================================
  // RESUMEN DE LÍQUIDO PAGABLE Y FIRMA DE GERENCIA GENERAL
  // =========================================================================
  const netByContractType = computeNetByContractType(payrolls);
  const summaryHeaderRow = worksheet.addRow([]);
  summaryHeaderRow.height = 10;

  const summaryStartRowNum = worksheet.rowCount + 1;
  const summaryRowsData = [
    { label: "RESUMEN DE LÍQUIDO PAGABLE", value: null, isHeader: true },
    {
      label: formatContractSummaryLabel("FISCAL", netByContractType.counts.FISCAL),
      value: netByContractType.FISCAL,
      isHeader: false,
      isTotal: false,
    },
    {
      label: formatContractSummaryLabel("CONSULTOR", netByContractType.counts.CONSULTOR),
      value: netByContractType.CONSULTOR,
      isHeader: false,
      isTotal: false,
    },
    {
      label: formatContractSummaryLabel("PROMOTOR", netByContractType.counts.PROMOTOR),
      value: netByContractType.PROMOTOR,
      isHeader: false,
      isTotal: false,
    },
    { label: "TOTAL LÍQUIDO PAGABLE", value: netByContractType.total, isHeader: false, isTotal: true },
  ];

  const summaryBorder = makeBorder(colors.borderSoft, "thin");

  summaryRowsData.forEach((item, offset) => {
    const rNum = summaryStartRowNum + offset;
    const r = worksheet.getRow(rNum);
    r.height = item.isHeader || item.isTotal ? 19 : 17;

    if (item.isHeader) {
      worksheet.mergeCells(rNum, 15, rNum, 17);
      r.getCell(15).value = item.label;
      applyRowStyles(r, 15, 17, {
        fill: makeFill(colors.liquidHighlightBg),
        font: { name: "Calibri", size: 9.5, bold: true, color: { argb: colors.primaryDark } },
        alignment: { vertical: "middle", horizontal: "left", indent: 1 },
        border: summaryBorder,
      });
    } else {
      worksheet.mergeCells(rNum, 15, rNum, 16);
      r.getCell(15).value = item.label;
      r.getCell(17).value = Number(item.value || 0);

      applyRowStyles(r, 15, 17, (col) => ({
        fill: item.isTotal ? makeFill(colors.liquidHighlightBg) : makeFill(colors.white),
        font: {
          name: "Calibri",
          size: item.isTotal ? 10 : 9,
          bold: item.isTotal || col < 17,
          color: { argb: item.isTotal ? colors.primaryDark : colors.text },
        },
        alignment: {
          vertical: "middle",
          horizontal: col === 17 ? "right" : "left",
          indent: col < 17 ? 1 : 0,
        },
        border: summaryBorder,
        numFmt: col === 17 ? NET_SALARY_FORMAT : undefined,
      }));
    }
  });

  // Firma del Gerente General (a la izquierda, alineada verticalmente con el resumen)
  const sigLineRowNum = summaryStartRowNum + 2;
  const sigNameRowNum = summaryStartRowNum + 3;
  const sigRoleRowNum = summaryStartRowNum + 4;

  worksheet.mergeCells(sigLineRowNum, 2, sigLineRowNum, 4);
  for (let c = 2; c <= 4; c++) {
    worksheet.getCell(sigLineRowNum, c).border = {
      bottom: { style: "thin", color: { argb: colors.primaryDark } },
    };
  }

  worksheet.mergeCells(sigNameRowNum, 2, sigNameRowNum, 4);
  const sigNameCell = worksheet.getCell(sigNameRowNum, 2);
  sigNameCell.value = "RAMIRO LIMA HUARACHI";
  sigNameCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: colors.primaryDark } };
  sigNameCell.alignment = { vertical: "middle", horizontal: "center" };

  worksheet.mergeCells(sigRoleRowNum, 2, sigRoleRowNum, 4);
  const sigRoleCell = worksheet.getCell(sigRoleRowNum, 2);
  sigRoleCell.value = "Gerente General";
  sigRoleCell.font = { name: "Calibri", size: 9, italic: true, color: { argb: colors.text } };
  sigRoleCell.alignment = { vertical: "middle", horizontal: "center" };

  // Descargar archivo .xlsx
  const sanitizedCompanyName = (companyName || "empresa")
    .replace(/[^a-zA-Z0-9]/g, "_")
    .toLowerCase();

  const fileName =
    `${sanitizedCompanyName}_consolidado_${periodYear}_${String(
      periodMonth
    ).padStart(2, "0")}.xlsx`;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
