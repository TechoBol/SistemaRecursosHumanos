import { useEffect, useState, useMemo } from "react";
import { X, Gift } from "lucide-react";
import { useLoginStore } from "../store/loginStore";
import { getAttendanceIncidentsApi } from "../../services/AttendanceIncidentService";
import { getEmployeeAdvancesApi } from "../../services/EmployeeAdvanceService";
import {
  ModalOverlay,
  ModalContainer,
  ModalHeader,
  ModalTitle,
  ModalCloseButton,
  ModalContent,
  ModalActions,
  CancelButton,
  ModalBlock,
  ModalBlockTitle,
  ModalSubtitle,
  ModalTableCard,
  ModalTable,
  ModalTableHead,
  ModalTableHeaderCell,
  ModalTableRow,
  ModalEmptyCell,
  ModalTotalBar,
  ModalBadge,
  ModalInfoCard,
  ModalInfoIcon,
  ModalInfoColumn,
  ModalInfoDivider,
  ModalResultBar,
  ModalLoading,
} from "../ui/Modal.styles";

// =============== UTILIDADES ===============
const formatMoney = (amount = 0) => {
  const formatted = new Intl.NumberFormat("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);
  return `Bs ${formatted}`;
};

const formatDate = (dateStr) => {
  if (!dateStr) return "-";
  const [y, m, d] = String(dateStr).split("T")[0].split("-");
  if (!y || !m || !d) return "-";
  return `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
};

const getIncidentInfo = (type) => {
  const t = String(type || "").toLowerCase();
  if (t === "permission" || t === "permiso") {
    return {label: "Permiso", bg: "#dcfce7", color: "#166534"};
  }
  if (t === "absence" || t === "falta") {
    return {label: "Falta", bg: "#fee2e2", color: "#991b1b"};
  }
  if (t === "lateness" || t === "atraso") {
    return {label: "Atraso", bg: "#fef3c7",color: "#b45309"};
  }
  return {label: type || "Incidencia", bg: "#f1f5f9", color: "#334155"};
};

// =============== CÁLCULO DEL BONO DE ANTIGÜEDAD ===============
const parseLocalDate = (dateStr) => {
  if (!dateStr) return null;
  const [y, m, d] = String(dateStr).split("T")[0].split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
};

const getPayrollDayForModal = (date) => {
  const day = date.getDate();
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  if (lastDay < 30 && day === lastDay) {
    return 30;
  }
  return Math.min(day, 30);
};

const getSeniorityDetails = (payroll, referenceDate = new Date()) => {
  if (!payroll) return null;

  const hasValidWorkedDays =
    payroll.workedDays !== null &&
    payroll.workedDays !== undefined &&
    !Number.isNaN(Number(payroll.workedDays));
  const totalWorkedDays = hasValidWorkedDays ? Math.max(0, Number(payroll.workedDays)) : 30;
  const computableDays = Math.min(totalWorkedDays, 30);

  if (payroll.employeeType === "Consultor" || payroll.employeeType === "Promotor") {
    return {
      hireDateFormatted: payroll.hireDate ? formatDate(payroll.hireDate) : "-",
      milestoneLabel: "Cumple 2 años:",
      milestoneDate: "-",
      percentage: "0%",
      daysWithoutBonus: hasValidWorkedDays ? computableDays : "-",
      daysWithBonus: hasValidWorkedDays ? 0 : "-",
      calculatedBonus: 0,
      isConsultant: true,
    };
  }

  const hireDate = parseLocalDate(payroll.hireDate);
  const currentYear = Number(payroll.year);
  const currentMonth = Number(payroll.month);

  if (!hireDate || !currentYear || !currentMonth || !hasValidWorkedDays) {
    return {
      hireDateFormatted: hireDate ? formatDate(payroll.hireDate) : "-",
      milestoneLabel: "Cumple 2 años:",
      milestoneDate: "-",
      percentage: "0%",
      daysWithoutBonus: "-",
      daysWithBonus: "-",
      calculatedBonus: payroll.seniorityBonus ?? 0,
    };
  }

  const formatD = (d) =>
    `${String(d.getDate()).padStart(2, "0")}/` +
    `${String(d.getMonth() + 1).padStart(2, "0")}/` +
    `${d.getFullYear()}`;

  const hireDateFormatted = formatD(hireDate);
  const anniversary2 = new Date(hireDate.getFullYear() + 2, hireDate.getMonth(), hireDate.getDate());
  const anniversary5 = new Date(hireDate.getFullYear() + 5, hireDate.getMonth(), hireDate.getDate());

  // La nueva regla (incluye el día del aniversario y tope día 30) rige desde noviembre de 2026
  const usesNewRule =
    currentYear > 2026 || (currentYear === 2026 && currentMonth >= 11);

  const periodEnd = new Date(currentYear, currentMonth, 0);
  const todayNorm = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const evalDate = todayNorm > periodEnd ? periodEnd : todayNorm;

  const endDate = parseLocalDate(payroll.endDate);
  const endedBeforePeriod =
    endDate &&
    (endDate.getFullYear() < currentYear ||
      (endDate.getFullYear() === currentYear && endDate.getMonth() < currentMonth - 1));

  if (endedBeforePeriod || computableDays === 0) {
    return {
      hireDateFormatted,
      milestoneLabel: "Cumple 2 años:",
      milestoneDate: formatD(anniversary2),
      percentage: "0%",
      daysWithoutBonus: computableDays,
      daysWithBonus: 0,
      calculatedBonus: payroll.seniorityBonus ?? 0,
    };
  }

  let effectiveDate = endDate && endDate < evalDate ? endDate : evalDate;
  const isClosed = ["CLOSED", "PAID", "APPROVED"].includes(payroll.status);
  if (isClosed && computableDays < getPayrollDayForModal(effectiveDate)) {
    effectiveDate = new Date(
      currentYear,
      currentMonth - 1,
      Math.min(computableDays, periodEnd.getDate())
    );
  }

  const baseSalary = Number(payroll.baseSalary) || 0;
  const storedBonus = payroll.seniorityBonus != null ? Number(payroll.seniorityBonus) : null;

  // Si un registro histórico cerrado (sep/oct 2026) no coincide con el monto esperado, evitar mostrar días inexactos
  const validateHistoricalDays = (expectedHistoricalBonus, result) => {
    if (
      !usesNewRule &&
      isClosed &&
      baseSalary > 0 &&
      storedBonus !== null &&
      Math.abs(storedBonus - expectedHistoricalBonus) > 0.05
    ) {
      return {
        ...result,
        daysWithoutBonus: "-",
        daysWithBonus: "-",
      };
    }
    return result;
  };

  // Aún no cumple 2 años en la fecha efectiva de evaluación
  if (effectiveDate < anniversary2) {
    return validateHistoricalDays(0, {
      hireDateFormatted,
      milestoneLabel: "Cumple 2 años:",
      milestoneDate: formatD(anniversary2),
      percentage: "0%",
      daysWithoutBonus: computableDays,
      daysWithBonus: 0,
      calculatedBonus: payroll.seniorityBonus ?? 0,
    });
  }

  // Cumple 2 años durante este período (0% -> 5%)
  if (anniversary2.getFullYear() === currentYear && anniversary2.getMonth() === currentMonth - 1) {
    let daysWithBonus;
    if (usesNewRule) {
      const endDay = Math.min(getPayrollDayForModal(effectiveDate), computableDays);
      const startDay = Math.min(anniversary2.getDate(), 30);
      daysWithBonus = Math.max(0, Math.min(endDay - startDay + 1, computableDays));
    } else {
      daysWithBonus = Math.max(
        0,
        Math.min(effectiveDate.getDate() - anniversary2.getDate(), computableDays)
      );
    }
    const daysWithoutBonus = Math.max(0, computableDays - daysWithBonus);
    const fullBonus5 = baseSalary * 0.05 * 3;
    const expectedHistorical = Number(((fullBonus5 / 30) * daysWithBonus).toFixed(2));

    return validateHistoricalDays(expectedHistorical, {
      hireDateFormatted,
      milestoneLabel: "Cumple 2 años:",
      milestoneDate: formatD(anniversary2),
      percentage: "5%",
      daysWithoutBonus,
      daysWithBonus,
      calculatedBonus: payroll.seniorityBonus ?? 0,
    });
  }

  // Entre 2 y 5 años en la fecha efectiva de evaluación
  if (effectiveDate < anniversary5) {
    const fullBonus5 = baseSalary * 0.05 * 3;
    const expectedDays = usesNewRule ? computableDays : Math.min(getPayrollDayForModal(effectiveDate), computableDays);
    const expectedHistorical = Number(((fullBonus5 / 30) * expectedDays).toFixed(2));

    return validateHistoricalDays(expectedHistorical, {
      hireDateFormatted,
      milestoneLabel: "Cumple 5 años:",
      milestoneDate: formatD(anniversary5),
      percentage: "5%",
      daysWithoutBonus: 0,
      daysWithBonus: computableDays,
      calculatedBonus: payroll.seniorityBonus ?? 0,
    });
  }

  // Cumple 5 años durante este período (5% -> 11%)
  if (anniversary5.getFullYear() === currentYear && anniversary5.getMonth() === currentMonth - 1) {
    let daysAt11;
    if (usesNewRule) {
      const totalPayrollDays = Math.min(getPayrollDayForModal(effectiveDate), computableDays);
      const startDay = Math.min(anniversary5.getDate(), 30);
      daysAt11 = Math.max(0, Math.min(totalPayrollDays - startDay + 1, computableDays));
    } else {
      daysAt11 = Math.max(
        0,
        Math.min(effectiveDate.getDate() - anniversary5.getDate(), computableDays)
      );
    }
    const daysAt5 = Math.max(0, computableDays - daysAt11);
    const fullBonus5 = baseSalary * 0.05 * 3;
    const fullBonus11 = baseSalary * 0.11 * 3;
    const expectedHistorical = Number(
      ((fullBonus5 / 30) * daysAt5 + (fullBonus11 / 30) * daysAt11).toFixed(2)
    );

    return validateHistoricalDays(expectedHistorical, {
      hireDateFormatted,
      milestoneLabel: "Cumple 5 años:",
      milestoneDate: formatD(anniversary5),
      percentage: "11%",
      daysWithoutBonus: daysAt5,
      daysWithBonus: daysAt11,
      calculatedBonus: payroll.seniorityBonus ?? 0,
      customDaysLabels: {
        without: "Días al 5%:",
        with: "Días al 11%:",
      },
    });
  }

  // 5 años o más
  const fullBonus11 = baseSalary * 0.11 * 3;
  const expectedDays = usesNewRule ? computableDays : Math.min(getPayrollDayForModal(effectiveDate), computableDays);
  const expectedHistorical = Number(((fullBonus11 / 30) * expectedDays).toFixed(2));

  return validateHistoricalDays(expectedHistorical, {
    hireDateFormatted,
    milestoneLabel: "Cumplió 5 años:",
    milestoneDate: formatD(anniversary5),
    percentage: "11%",
    daysWithoutBonus: 0,
    daysWithBonus: computableDays,
    calculatedBonus: payroll.seniorityBonus ?? 0,
  });
};

// =============== COMPONENTE PRINCIPAL ===============
const PayrollDetailModal = ({ isOpen, payroll = null, onClose }) => {
  const { token } = useLoginStore();
  const [incidents, setIncidents] = useState([]);
  const [advances, setAdvances] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  // =============== CARGA DE DATOS ===============
  useEffect(() => {
    if (!isOpen || !payroll?.employeeId || !token) {
      setIncidents([]);
      setAdvances([]);
      return;
    }

    let isMounted = true;
    setIsLoading(true);

    Promise.all([
      getAttendanceIncidentsApi(token, payroll.employeeId),
      getEmployeeAdvancesApi(token, payroll.employeeId),
    ])
      .then(([incidentsData, advancesData]) => {
        if (!isMounted) return;
        setIncidents(incidentsData || []);
        setAdvances(advancesData || []);
      })
      .catch((err) => {
        console.error("Error al obtener detalles de cálculo:", err);
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, payroll?.employeeId, token]);

  // =============== FILTRADO POR PERÍODO ===============
  const periodIncidents = useMemo(() => {
    if (!payroll || !incidents.length) return [];
    return incidents.filter((inc) => {
      if (!inc.date) return false;
      const [y, m] = inc.date.split("T")[0].split("-").map(Number);
      return (y === Number(payroll.year) && m === Number(payroll.month));
    });
  }, [incidents, payroll]);

  const periodAdvances = useMemo(() => {
    if (!payroll || !advances.length) return [];
    return advances.filter((adv) => {
      if (!adv.date) return false;
      const [y, m] = adv.date.split("T")[0].split("-").map(Number);
      return (y === Number(payroll.year) && m === Number(payroll.month));
    });
  }, [advances, payroll]);

  const seniorityDetails = useMemo(() => getSeniorityDetails(payroll), [payroll]);

  if (!isOpen || !payroll) return null;

  // =============== TOTALES ===============
  const totalIncidentsDiscount = periodIncidents.reduce(
    (acc, inc) => acc + (Number(inc.discount) || 0),
    0
  );

  const totalAdvancesAmount = periodAdvances.reduce(
    (acc, adv) => acc + (Number(adv.amount) || 0),
    0
  );

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  // =============== VISTA ===============
  return (
    <ModalOverlay $zIndex={1600} onMouseDown={handleOverlayClick}>
      <ModalContainer $maxWidth="680px" role="dialog" aria-modal="true">
        {/* ENCABEZADO */}
        <ModalHeader>
          <div>
            <ModalTitle>Detalles de cálculo de nómina</ModalTitle>
            <ModalSubtitle>{payroll.employeeName} · CI:{" "} {payroll.employeeDocumentNumber || "S/N"}</ModalSubtitle>
          </div>
          <ModalCloseButton type="button" onClick={onClose} aria-label="Cerrar modal">
            <X size={21} />
          </ModalCloseButton>
        </ModalHeader>

        {/* CONTENIDO */}
        <ModalContent $padding="20px 22px" $mobilePadding="16px" $gap="22px">
          {isLoading ? (
            <ModalLoading>
              <span>Cargando detalles de cálculo...</span>
            </ModalLoading>
          ) : (
            <>
              {/* SECCIÓN 1: PERMISOS Y FALTAS */}
              <ModalBlock>
                <ModalBlockTitle>Permisos y faltas</ModalBlockTitle>
                <ModalTableCard>
                  <ModalTable>
                    <ModalTableHead>
                      <tr>
                        <ModalTableHeaderCell $width="35%">Tipo</ModalTableHeaderCell>
                        <ModalTableHeaderCell $width="35%">Fecha</ModalTableHeaderCell>
                        <ModalTableHeaderCell $width="30%">Descuento</ModalTableHeaderCell>
                      </tr>
                    </ModalTableHead>
                    <tbody>
                      {periodIncidents.length > 0 ? (
                        periodIncidents.map((inc, index) => {
                          const badge = getIncidentInfo(inc.type);
                          return (
                            <ModalTableRow key={inc.id || index}>
                              <td>
                                <ModalBadge $bg={badge.bg} $color={badge.color}>{badge.label}</ModalBadge>
                              </td>
                              <td>{formatDate(inc.date)}</td>
                              <td>{formatMoney(inc.discount)}</td>
                            </ModalTableRow>
                          );
                        })
                      ) : (
                        <tr>
                          <ModalEmptyCell colSpan={3}>No se registraron permisos ni faltas en este período.</ModalEmptyCell>
                        </tr>
                      )}
                    </tbody>
                  </ModalTable>
                  <ModalTotalBar $variant="success">
                    <span className="total-label">Total:</span>
                    <span className="total-value">
                      {formatMoney(
                        totalIncidentsDiscount > 0
                          ? totalIncidentsDiscount
                          : payroll.absenceDeduction || 0
                      )}
                    </span>
                  </ModalTotalBar>
                </ModalTableCard>
              </ModalBlock>

              {/* SECCIÓN 2: ANTICIPOS */}
              <ModalBlock>
                <ModalBlockTitle>Anticipos del mes</ModalBlockTitle>
                <ModalTableCard>
                  <ModalTable>
                    <ModalTableHead>
                      <tr>
                        <ModalTableHeaderCell $width="35%">Fecha</ModalTableHeaderCell>
                        <ModalTableHeaderCell $width="40%">Concepto</ModalTableHeaderCell>
                        <ModalTableHeaderCell $width="25%">Monto</ModalTableHeaderCell>
                      </tr>
                    </ModalTableHead>
                    <tbody>
                      {periodAdvances.length > 0 ? (
                        periodAdvances.map((adv, index) => (
                          <ModalTableRow key={adv.id || index}>
                            <td>{formatDate(adv.date)}</td>
                            <td>{adv.notes || "Adelanto salarial"}</td>
                            <td>{formatMoney(adv.amount)}</td>
                          </ModalTableRow>
                        ))
                      ) : (
                        <tr>
                          <ModalEmptyCell colSpan={3}>No se registraron anticipos en este período.</ModalEmptyCell>
                        </tr>
                      )}
                    </tbody>
                  </ModalTable>
                  <ModalTotalBar $variant="info">
                    <span className="total-label">Total:</span>
                    <span className="total-value">
                      {formatMoney(
                        totalAdvancesAmount > 0
                          ? totalAdvancesAmount
                          : payroll.advanceDeduction || 0
                      )}
                    </span>
                  </ModalTotalBar>
                </ModalTableCard>
              </ModalBlock>

              {/* SECCIÓN 3: BONO DE ANTIGÜEDAD */}
              <ModalBlock>
                <ModalBlockTitle>Bono de antigüedad</ModalBlockTitle>
                {seniorityDetails && (
                  <ModalInfoCard>
                    <ModalInfoIcon>
                      <Gift size={32} />
                    </ModalInfoIcon>

                    <ModalInfoColumn $flex={1.2} $gap="6px">
                      <div className="item">
                        <span className="label">Fecha de ingreso:</span>
                        <span className="val">{seniorityDetails.hireDateFormatted}</span>
                      </div>
                      <div className="item">
                        <span className="label">{seniorityDetails.milestoneLabel}</span>
                        <span className="val">{seniorityDetails.milestoneDate}</span>
                      </div>
                      <div className="item">
                        <span className="label">Porcentaje aplicado:</span>
                        <span className="val">{seniorityDetails.percentage}</span>
                      </div>
                    </ModalInfoColumn>

                    <ModalInfoDivider />

                    <ModalInfoColumn $spread>
                      <div className="item">
                        <span className="label">{seniorityDetails.customDaysLabels ?.without || "Días sin bono:"}</span>
                        <span className="val">{seniorityDetails.daysWithoutBonus}</span>
                      </div>
                      <div className="item">
                        <span className="label">{seniorityDetails.customDaysLabels ?.with || "Días con bono:"}</span>
                        <span className="val">{seniorityDetails.daysWithBonus}</span>
                      </div>
                      <ModalResultBar>
                        <span className="label">Bono calculado:</span>
                        <span className="amount">
                          {formatMoney(payroll.seniorityBonus || seniorityDetails.calculatedBonus || 0)}
                        </span>
                      </ModalResultBar>
                    </ModalInfoColumn>
                  </ModalInfoCard>
                )}
              </ModalBlock>
            </>
          )}
        </ModalContent>

        {/* ACCIONES */}
        <ModalActions $compact $divided>
          <CancelButton type="button" onClick={onClose}>
            Cerrar
          </CancelButton>
        </ModalActions>
      </ModalContainer>
    </ModalOverlay>
  );
};

export default PayrollDetailModal;