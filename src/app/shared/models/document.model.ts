export type DocumentContext =
  | {
      scope: 'claim';
      claimId: number;
    }
  | {
      scope: 'contract';
      contractId: number;
    }
  | {
      scope: 'placement';
      contractId: number;
      panelId: number;
    }
  | {
      scope: 'receipt';
      receiptId: number;
    };

export interface DocumentListItem {
  idDocument: number;
  fileName: string;
  mimeType: string;
  fileSize: number | null;
  documentType: string;
  confidentialityLevel?: string|null;
  createdAt: string;
  createdByName: string | null;
  downloadUrl?: string | null;
}

export interface DocumentUploadRequest {
  documentType?: string;
  confidentialityLevel?: string;
  fileName: string;
  mimeType: string;
  contentBase64: string;
}

export interface DocumentDownload {
  blob: Blob;
  fileName: string | null;
}
