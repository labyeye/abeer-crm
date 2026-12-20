export type ExportFormat = "pdf" | "xls" | "json";
export type PreviewSelection = { indices: number[]; format: ExportFormat };
export type PreviewRequest = {
  title: string;
  heads: string[];
  rows: string[][];
  format: ExportFormat;
  formats?: ExportFormat[];
  locked?: boolean;
  note?: string;
  resolve: (selection: PreviewSelection | null) => void;
};

export function chooseExport(options: Omit<PreviewRequest, "resolve">): Promise<PreviewSelection | null> {
  return new Promise(resolve => {
    window.dispatchEvent(new CustomEvent<PreviewRequest>("crm-export-preview", { detail: { ...options, resolve } }));
  });
}
