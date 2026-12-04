import { errorToast, successToast } from "./toasts";

/* OBTENER DOCUMENTOS DE UN EMPLEADO */
export const getEmployeeDocumentsApi = async (token: string, employeeId: number) => {
  try {
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN}/employee-document/get-documents/${employeeId}`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        }
      }
    );

    if (!response.ok) {
      errorToast("No se pudieron obtener los documentos del empleado.");
      return null;
    }

    return await response.json();
  } catch (error) {
    console.error("Error al obtener documentos del empleado:", error);
    errorToast("Error de conexión al obtener los documentos.");
    return null;
  }
};

/* REGISTRAR UN NUEVO DOCUMENTO DE UN EMPLEADO */
export const createEmployeeDocumentApi = async (
  token: string,
  employeeId: number,
  docData: { documentType: string; name: string; fileUrl: string }
) => {
  try {
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN}/employee-document/create-document/${employeeId}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(docData)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      errorToast(data.message || "No se pudo registrar el documento.");
      return null;
    }

    successToast("Documento registrado correctamente.");
    return data.data || data;
  } catch (error) {
    console.error("Error al registrar documento del empleado:", error);
    errorToast("Error de conexión al registrar el documento.");
    return null;
  }
};

/* SUBIR UN ARCHIVO AL ALMACENAMIENTO
 * El backend autoriza al usuario, elige la clave del objeto y devuelve una URL
 * firmada de corta duración. El navegador nunca tiene credenciales de S3. */
export const uploadEmployeeDocumentFileApi = async (
  token: string,
  employeeId: number,
  documentType: string,
  file: File
): Promise<string> => {
  const presignResponse = await fetch(
    `${import.meta.env.VITE_API_DOMAIN}/employee-document/presign-upload/${employeeId}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ documentType, contentType: file.type })
    }
  );

  const presignData = await presignResponse.json().catch(() => ({}));

  if (!presignResponse.ok || !presignData.url || !presignData.key) {
    errorToast(presignData.message || "No se pudo preparar la subida del documento.");
    throw new Error(presignData.message || "No se pudo preparar la subida del documento");
  }

  // El Content-Type debe coincidir con el que firmó el backend.
  const uploadResponse = await fetch(presignData.url, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": file.type }
  });

  if (!uploadResponse.ok) {
    errorToast("Error al subir el documento del empleado.");
    throw new Error("Error al subir el documento del empleado");
  }

  return presignData.key as string;
};

/* OBTENER URL TEMPORAL PARA VER UN DOCUMENTO REGISTRADO */
export const getEmployeeDocumentUrlApi = async (token: string, documentId: number) => {
  try {
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN}/employee-document/presign-download/${documentId}`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        }
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.url) {
      errorToast(data.message || "No se pudo obtener el documento.");
      return null;
    }

    return data.url as string;
  } catch (error) {
    console.error("Error al obtener URL del documento:", error);
    errorToast("Error de conexión al obtener el documento.");
    return null;
  }
};

/* ELIMINAR UN DOCUMENTO DE UN EMPLEADO */
export const deleteEmployeeDocumentApi = async (token: string, id: number) => {
  try {
    const response = await fetch(
      `${import.meta.env.VITE_API_DOMAIN}/employee-document/delete-document/${id}`,
      {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        }
      }
    );

    const data = await response.json();

    if (!response.ok) {
      errorToast(data.message || "No se pudo eliminar el documento.");
      return null;
    }

    successToast("Documento eliminado correctamente.");
    return data;
  } catch (error) {
    console.error("Error al eliminar documento del empleado:", error);
    errorToast("Error de conexión al eliminar el documento.");
    return null;
  }
};
