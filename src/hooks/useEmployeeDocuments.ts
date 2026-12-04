import { useState, useEffect, useCallback } from "react";
import { useLoginStore } from "../components/store/loginStore";
import {
  getEmployeeDocumentsApi,
  createEmployeeDocumentApi,
  deleteEmployeeDocumentApi,
  uploadEmployeeDocumentFileApi,
  getEmployeeDocumentUrlApi,
} from "../services/EmployeeDocumentService";

// Debe coincidir con los tipos que acepta el backend (presign-upload).
const ALLOWED_CONTENT_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];

type DocumentType =
  | "RESUME"
  | "IDENTITY_DOCUMENT"
  | "CERTIFICATE"
  | "OTHER";

export const useEmployeeDocuments = (employeeId: number) => {
  const { token, isLoggedIn } = useLoginStore();
  const [documents, setDocuments] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchDocuments = useCallback(async () => {
    if (!isLoggedIn || !token || !employeeId) return;

    setIsLoading(true);

    try {
      const data = await getEmployeeDocumentsApi(token, employeeId);
      if (data) {
        setDocuments(data);
      }
    } catch (error) {
      console.error("Error en useEmployeeDocuments al obtener documentos:", error);
    } finally {
      setIsLoading(false);
    }
  }, [token, isLoggedIn, employeeId]);

  const validateFile = (file: File) => {
    if (!ALLOWED_CONTENT_TYPES.includes(file.type)) {
      throw new Error("El archivo debe ser un PDF o una imagen PNG, JPG o WEBP.");
    }
  };

  const uploadAndCreateDocument = async (file: File, documentType: DocumentType) => {
    if (!token || !employeeId) return null;
    setIsLoading(true);
    try {
      // 1. Validar tipo de archivo
      validateFile(file);
      // 2. Subir mediante URL firmada por el backend (el backend elige la clave)
      const key = await uploadEmployeeDocumentFileApi(token, employeeId, documentType, file);
      // 3. Guardar referencia en BD
      const response = await createEmployeeDocumentApi(token, employeeId, {
        documentType,
        name: file.name,
        fileUrl: key,
      });
      // 4. Refrescar documentos
      if (response) {
        await fetchDocuments();
        return response;
      }
      return null;
    } catch (error) {
      console.error("Error en useEmployeeDocuments al subir documento:", error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  // Recibe el id del documento registrado (no la clave de S3).
  const getSignedFileUrl = async (documentId: number) => {
    if (!token || !documentId) return null;
    try {
      return await getEmployeeDocumentUrlApi(token, documentId);
    } catch (error) {
      console.error("Error al obtener URL del documento:", error);
      return null;
    }
  };

  const deleteDocument = async (id: number) => {
    if (!token) return false;
    setIsLoading(true);
    try {
      const response = await deleteEmployeeDocumentApi(token, id);
      if (response) {
        await fetchDocuments();
        return true;
      }
      return false;
    } catch (error) {
      console.error("Error en useEmployeeDocuments al eliminar documento:", error);
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  return {
    documents,
    isLoading,
    fetchDocuments,
    uploadAndCreateDocument,
    getSignedFileUrl,
    deleteDocument,
  };
};