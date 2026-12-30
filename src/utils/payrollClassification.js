/**
 * Configuración y utilidades de cargos para la Planilla Consolidada.
 *
 * Se definen 5 divisiones centrales fijas en orden de prioridad:
 *  1. CENTRAL GERENTES
 *  2. CENTRAL JEFE DE AREA
 *  3. CENTRAL JEFES DE REGION
 *  4. JEFES DE SECTOR
 *  5. CENTRAL TECNICOS
 *
 * Cualquier cargo que NO coincida con ninguna de estas 5 divisiones
 * será agrupado automáticamente por su respectiva sucursal.
 */

export const CONSOLIDATED_JOB_CATEGORIES = [
  {
    key: "CENTRAL_GERENTES",
    title: "CENTRAL GERENTES",
    jobs: [
      "GERENTE DE CONTROL",
      "GERENTE GENERAL",
      "GERENTE GENERAL COMERCIAL",
      "SUBGERENTE TÉCNICO",
    ],
  },
  {
    key: "CENTRAL_JEFE_DE_AREA",
    title: "CENTRAL JEFE DE AREA",
    jobs: [
      "JEFE DE CONTABILIDAD",
      "JEFE DE FINANZAS",
      "JEFE DE RECURSOS HUMANOS",
      "JEFE DE SUPERVISIÓN Y CONTROL REGION OCCIDENTE",
      "JEFE DE SUPERVISIÓN Y CONTROL REGION ORIENTE - TROPICO",
      "JEFE DE VENTAS Y LOGISTICA",
      "JEFE DE VENTAS Y OPERACIONES",
    ],
  },
  {
    key: "CENTRAL_JEFES_DE_REGION",
    title: "CENTRAL JEFES DE REGION",
    jobs: [
      "ADMINISTRACION DE SUPERVISION Y CONTROL - COCHABAMBA",
      "ADMINISTRADOR DE MARKETING VENTAS Y OPERACIONES",
      "ADMINISTRADOR DE SUPERVISION Y CONTROL - OCCIDENTE",
      "ADMINISTRADOR DE SUPERVISION Y CONTROL - ORIENTE",
      "ADMINISTRADOR TECNICO REGIONAL",

      "JEFE DE REGION",
      "JEFES DE REGION",
      "JEFE REGIONAL",
      "JEFE DE ZONA",
      "SUPERVISOR REGIONAL",
    ],
  },
  {
    key: "JEFES_DE_SECTOR",
    title: "JEFES DE SECTOR",
    jobs: [
      "JEFE DE SECTOR",
      "JEFES DE SECTOR",
      "SUPERVISOR DE SECTOR",
      "ENCARGADO DE SECTOR",
    ],
  },
  {
    key: "CENTRAL_TECNICOS",
    title: "CENTRAL TECNICOS",
    jobs: [
      /*"AUXILIAR DE ALMACEN",
      "AUXILIAR DE MANTENIMIENTO", xxxxxx
      "AUXILIAR DE MANTENIMIENTO DE INFRAESTRUCTURA Y MAQUINARIA",
      "AUXILIAR DE OPERACIONES",*/ // esto va en SUCURSALES
      "ADMINISTRADOR DE VENTAS Y OPERACIONES REGIONAL",
      "ADMINISTRADOR OPERATIVO DE MARKETING E INNOVACION - COCHABAMBA",
      "ADMINISTRADOR OPERATIVO DE MARKETING E INNOVACION - OCCIDENTE",
      "ADMINISTRADOR OPERATIVO DE MARKETING E INNOVACION - ORIENTE",
      "AUXILIAR DE MANTENIMIENTO",
      "AUXILIAR DE SISTEMAS",
      "ENCARGADO DE SISTEMAS",
      "TECNICO DE ACTIVOS FIJOS",
      "TECNICO DE COMPRAS",
      "TECNICO DE CONTABILIDAD",
      "TECNICO DE CONTROL DE BOBINAS",
      "TECNICO DE FINANZAS",
      "TECNICO DE INVENTARIOS",
      "TECNICO DE LOGISTICA E INVENTARIOS",
      "TECNICO DE LOGISTICA Y DISTRIBUCION",
      "TECNICO DE MANTENIMIENTO",
      "TECNICO DE MARKETING E INNOVACION",
      "TECNICO DE RECURSOS HUMANOS",
      "TECNICO EN COMERCIO EXTERIOR Y COMPRAS",
      "TESORERO",
    ],
  },
];

/**
 * Normaliza una cadena quitando acentos/diacríticos, convirtiendo a mayúsculas
 * y eliminando espacios adicionales.
 */
export const normalizeJobTitle = (title = "") =>
  (title || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();

/**
 * Determina si el cargo de un empleado pertenece a alguna de las 5 categorías centrales.
 * Retorna la categoría coincidente o null si debe clasificarse por sucursal.
 */
export const findJobCategory = (jobTitle = "") => {
  if (!jobTitle) return null;
  const normalizedTitle = normalizeJobTitle(jobTitle);
  if (!normalizedTitle) return null;

  for (const category of CONSOLIDATED_JOB_CATEGORIES) {
    const isMatch = category.jobs.some((job) => {
      const normalizedConfigJob = normalizeJobTitle(job);
      if (!normalizedConfigJob) return false;
      return (
        normalizedTitle === normalizedConfigJob ||
        normalizedTitle.startsWith(normalizedConfigJob + " ") ||
        normalizedTitle.endsWith(" " + normalizedConfigJob) ||
        normalizedTitle.includes(" " + normalizedConfigJob + " ") ||
        normalizedTitle.includes(normalizedConfigJob)
      );
    });

    if (isMatch) {
      return category;
    }
  }

  return null;
};

/**
 * Retorna el orden de las empresas fiscales según la empresa consolidada seleccionada:
 * - TECHOBOL: 1. TECHOBOL, 2. MEGADIS, 3. RHINOCONS
 * - RHINOCONS: 1. RHINOCONS, 2. MEGADIS, 3. TECHOBOL
 * - MEGADIS: 1. MEGADIS, 2. TECHOBOL, 3. RHINOCONS
 */
export const getFiscalOrderForConsolidated = (consolidatedCompanyKey = "") => {
  const key = (consolidatedCompanyKey || "").toUpperCase();
  if (key.includes("RHINOCONS")) {
    return ["RHINOCONS", "MEGADIS", "TECHOBOL"];
  }
  if (key.includes("MEGADIS")) {
    return ["MEGADIS", "TECHOBOL", "RHINOCONS"];
  }
  return ["TECHOBOL", "MEGADIS", "RHINOCONS"];
};

/**
 * Formatea el título de una sucursal para que siempre comience con "SUCURSAL [NOMBRE]"
 */
export const formatBranchTitle = (branchName = "") => {
  const trimmed = (branchName || "CENTRAL").trim();
  if (trimmed.toUpperCase().startsWith("SUCURSAL")) {
    return trimmed.toUpperCase();
  }
  return `SUCURSAL ${trimmed.toUpperCase()}`;
};

/**
 * Calcula los totales sumando las columnas numéricas de un listado de empleados de planilla.
 */
export const calculatePayrollTotals = (payrolls = []) =>
  payrolls.reduce(
    (acc, row) => ({
      baseSalary: acc.baseSalary + Number(row.baseSalary || 0),
      earnedSalary: acc.earnedSalary + Number(row.earnedSalary || 0),
      seniorityBonus: acc.seniorityBonus + Number(row.seniorityBonus || 0),
      otherBonuses: acc.otherBonuses + Number(row.otherBonuses || 0),
      grossPay: acc.grossPay + Number(row.grossPay || 0),
      afpDeduction: acc.afpDeduction + Number(row.afpDeduction || 0),
      absenceDeduction: acc.absenceDeduction + Number(row.absenceDeduction || 0),
      advanceDeduction: acc.advanceDeduction + Number(row.advanceDeduction || 0),
      totalDeductions: acc.totalDeductions + Number(row.totalDeductions || 0),
      netSalary: acc.netSalary + Number(row.netSalary || 0),
    }),
    {
      baseSalary: 0,
      earnedSalary: 0,
      seniorityBonus: 0,
      otherBonuses: 0,
      grossPay: 0,
      afpDeduction: 0,
      absenceDeduction: 0,
      advanceDeduction: 0,
      totalDeductions: 0,
      netSalary: 0,
    }
  );

{/** Filtros del personal para excel */}
export const getCompanyKey = (companyName = "") => {
  const name = companyName.toLowerCase();
  if (name.includes("megadis")) return "MEGADIS";
  if (name.includes("rhinocons")) return "RHINOCONS";
  return "TECHOBOL";
};

export const getEmployeeFullName = (employee) => {
  if (employee?.employeeLastNames) {
    return `${employee.employeeLastNames} ${employee.employeeFirstNames || ""}`.trim();
  }
  return employee?.employeeName || "-";
};

export const sortEmployeesByName = (employees = []) =>
  [...employees].sort((a, b) =>
    getEmployeeFullName(a).localeCompare(getEmployeeFullName(b), "es", {
      sensitivity: "base",
    })
  );

const formatSlashDate = (dateVal) => {
  if (!dateVal) return "";
  const str = typeof dateVal === "string" ? dateVal.split("T")[0] : "";
  const parts = str.split("-");
  if (parts.length === 3) {
    return `${parts[2].padStart(2, "0")}/${parts[1].padStart(2, "0")}/${parts[0]}`;
  }
  return str;
};

const formatObservationMoney = (amount) =>
  new Intl.NumberFormat("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);

/**
 * Indexa incidencias y anticipos por employeeId para acceso O(1).
 */
export const buildIncidentsAndAdvancesMaps = (incidents = [], advances = []) => {
  const incidentsMap = {};
  if (Array.isArray(incidents)) {
    incidents.forEach((inc) => {
      const empId = inc.employeeId;
      if (!incidentsMap[empId]) incidentsMap[empId] = [];
      incidentsMap[empId].push(inc);
    });
  }

  const advancesMap = {};
  if (Array.isArray(advances)) {
    advances.forEach((adv) => {
      const empId = adv.employeeId;
      if (!advancesMap[empId]) advancesMap[empId] = [];
      advancesMap[empId].push(adv);
    });
  }

  return { incidentsMap, advancesMap };
};

/**
 * Extrae la fecha en formato YYYY-MM-DD sin conversión de zona horaria.
 */
const extractIsoDate = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value.split("T")[0];
  if (value instanceof Date && !isNaN(value.getTime())) {
    return value.toISOString().split("T")[0];
  }
  return "";
};

/**
 * Verifica si una fecha (YYYY-MM-DD o ISO) pertenece al período (año/mes)
 * y al rango de fechas del contrato asociado a una fila de planilla (hireDate..endDate).
 */
export const isDateWithinPayrollContract = (dateValue, payroll) => {
  const dateStr = extractIsoDate(dateValue);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !payroll) return false;

  if (payroll.year && payroll.month) {
    const [y, m] = dateStr.split("-").map(Number);
    if (y !== Number(payroll.year) || m !== Number(payroll.month)) {
      return false;
    }
  }

  const hireDateStr = extractIsoDate(payroll.hireDate);
  const endDateStr = extractIsoDate(payroll.endDate);

  if (hireDateStr && dateStr < hireDateStr) return false;
  if (endDateStr && dateStr > endDateStr) return false;

  return true;
};

/**
 * Verifica si la fecha de fin de contrato del empleado pertenece al mes y año de la planilla.
 */
export const isContractEndingInPayrollPeriod = (
  payroll,
  periodMonth,
  periodYear
) => {
  const endDateStr = extractIsoDate(payroll?.endDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDateStr)) return false;

  const targetYear = Number(periodYear || payroll?.year);
  const targetMonth = Number(periodMonth || payroll?.month);
  if (!targetYear || !targetMonth) return false;

  const [endYear, endMonth] = endDateStr.split("-").map(Number);
  return endYear === targetYear && endMonth === targetMonth;
};

const getTerminationTypeLabel = (terminationType) => {
  if (terminationType === "SERVICE_COMPLETION") {
    return "Culminación de servicio";
  }
  if (terminationType === "DISMISSAL") {
    return "Desvinculación";
  }
  return "Fin de contrato";
};

/**
 * Construye el texto detallado de observaciones (faltas, permisos, anticipos y fin de contrato del mes)
 * filtrando por el rango de fechas del contrato cuando se recibe la fila de planilla.
 */
export const buildEmployeeObservations = (
  employeeOrId,
  incidentsMap,
  advancesMap,
  periodMonth,
  periodYear
) => {
  const isPayrollObj = typeof employeeOrId === "object" && employeeOrId !== null;
  const employeeId = isPayrollObj ? employeeOrId.employeeId : employeeOrId;
  const rawIncidents = incidentsMap[employeeId] || [];
  const rawAdvances = advancesMap[employeeId] || [];

  const empIncidents = isPayrollObj
    ? rawIncidents.filter((inc) =>
        isDateWithinPayrollContract(inc.date || inc.incidentDate, employeeOrId)
      )
    : rawIncidents;
  const empAdvances = isPayrollObj
    ? rawAdvances.filter((adv) =>
        isDateWithinPayrollContract(adv.date || adv.advanceDate, employeeOrId)
      )
    : rawAdvances;
  const lines = [];

  empIncidents.forEach((inc) => {
    const isAbsence =
      inc.type === "absence" ||
      inc.type === "ABSENCE" ||
      String(inc.type).toLowerCase().includes("falta");
    const isPermission =
      inc.type === "permission" ||
      inc.type === "PERMISSION" ||
      String(inc.type).toLowerCase().includes("permiso");

    if (isAbsence || isPermission) {
      const label = isAbsence ? "Falta" : "Permiso";
      const isHalf =
        inc.duration === "halfDay" ||
        inc.durationType === "HALF_DAY" ||
        String(inc.duration).toLowerCase().includes("half");
      const dayText = isHalf ? "0.5 dia" : "1 dia";
      const dateFormatted = formatSlashDate(inc.date || inc.incidentDate);
      lines.push(`${label} de ${dayText} en ${dateFormatted}`);
    }
  });

  empAdvances.forEach((adv) => {
    const isDebt =
      adv.type === "debt" ||
      adv.type === "DEBT" ||
      String(adv.type).toLowerCase().includes("deuda");
    const advConcept = isDebt ? "reposicion" : "adelanto";
    const amountFormatted = formatObservationMoney(adv.amount);
    const dateFormatted = formatSlashDate(adv.date || adv.advanceDate);
    lines.push(`Anticipo (${advConcept}) Bs ${amountFormatted} en ${dateFormatted}`);
  });

  if (
    isPayrollObj &&
    isContractEndingInPayrollPeriod(employeeOrId, periodMonth, periodYear)
  ) {
    const terminationLabel = getTerminationTypeLabel(employeeOrId.terminationType);
    const endDateFormatted = formatSlashDate(employeeOrId.endDate);
    lines.push(`${terminationLabel} (${endDateFormatted})`);
  }

  return lines.length > 0 ? lines.join("\n").toUpperCase() : "-";
};

/**
 * Agrupa y ordena la planilla consolidada por empresa fiscal (según empresa consolidada),
 * categorías centrales fijas y sucursales alfabéticas, ordenando empleados por nombre.
 */
export const groupConsolidatedPayrolls = (payrolls = [], consolidatedCompanyName = "") => {
  const consolidatedKey = getCompanyKey(consolidatedCompanyName);
  const orderedFiscalKeys = getFiscalOrderForConsolidated(consolidatedKey);

  const payrollsByFiscal = {};
  payrolls.forEach((p) => {
    const fiscalKey = getCompanyKey(p.contractCompanyName);
    if (!payrollsByFiscal[fiscalKey]) {
      payrollsByFiscal[fiscalKey] = [];
    }
    payrollsByFiscal[fiscalKey].push(p);
  });

  const existingFiscalKeys = Object.keys(payrollsByFiscal);
  const keysToProcess = [
    ...orderedFiscalKeys.filter((k) => existingFiscalKeys.includes(k)),
    ...existingFiscalKeys.filter((k) => !orderedFiscalKeys.includes(k)),
  ];

  return keysToProcess
    .filter((fiscalKey) => (payrollsByFiscal[fiscalKey] || []).length > 0)
    .map((fiscalKey) => {
      const fiscalPayrolls = payrollsByFiscal[fiscalKey];
      const centralEmployees = [];
      const branchEmployeesMap = {};

      fiscalPayrolls.forEach((p) => {
        const category = findJobCategory(p.jobTitleName);
        if (category) {
          centralEmployees.push({ payroll: p, category });
        } else {
          const branchKey = (p.branchName || "SIN SUCURSAL").trim();
          if (!branchEmployeesMap[branchKey]) {
            branchEmployeesMap[branchKey] = [];
          }
          branchEmployeesMap[branchKey].push(p);
        }
      });

      const divisions = [];

      CONSOLIDATED_JOB_CATEGORIES.forEach((cat) => {
        const emps = centralEmployees
          .filter((item) => item.category.key === cat.key)
          .map((item) => item.payroll);
        if (emps.length > 0) {
          divisions.push({
            title: cat.title || cat.name || "",
            payrolls: sortEmployeesByName(emps),
            totals: calculatePayrollTotals(emps),
          });
        }
      });

      const sortedBranchKeys = Object.keys(branchEmployeesMap).sort((a, b) =>
        a.localeCompare(b, "es", { sensitivity: "base" })
      );

      sortedBranchKeys.forEach((branchName) => {
        const emps = branchEmployeesMap[branchName];
        divisions.push({
          title: formatBranchTitle(branchName),
          payrolls: sortEmployeesByName(emps),
          totals: calculatePayrollTotals(emps),
        });
      });

      return {
        fiscalKey,
        fiscalPayrolls,
        divisions,
        fiscalTotals: calculatePayrollTotals(fiscalPayrolls),
      };
    });
};

/**
 * Calcula los totales de líquido pagable y cantidad de personas desglosados por tipo de contrato.
 */
export const computeNetByContractType = (payrolls = []) => {
  const netByContractType = {
    CONSULTOR: 0,
    PROMOTOR: 0,
    FISCAL: 0,
  };
  const countByContractType = {
    CONSULTOR: 0,
    PROMOTOR: 0,
    FISCAL: 0,
  };

  payrolls.forEach((p) => {
    const rawType = (p.employeeType || "Fiscal").trim().toUpperCase();
    const net = Number(p.netSalary || 0);
    if (rawType.includes("CONSULT")) {
      netByContractType.CONSULTOR += net;
      countByContractType.CONSULTOR += 1;
    } else if (rawType.includes("PROMOT")) {
      netByContractType.PROMOTOR += net;
      countByContractType.PROMOTOR += 1;
    } else {
      netByContractType.FISCAL += net;
      countByContractType.FISCAL += 1;
    }
  });

  return {
    ...netByContractType,
    counts: countByContractType,
    totalCount: payrolls.length,
    total:
      netByContractType.CONSULTOR +
      netByContractType.PROMOTOR +
      netByContractType.FISCAL,
  };
};

export const formatContractSummaryLabel = (label, count = 0) =>
  `${label} (${count} ${count === 1 ? "persona" : "personas"})`;
