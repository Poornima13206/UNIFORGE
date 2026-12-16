import { Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';

export interface TableColumn {
  header: string;
  key: string;
  width?: number;
}

@Injectable()
export class ExportsService {
  async buildExcelBuffer(
    sheetName: string,
    columns: TableColumn[],
    rows: Array<Record<string, string | number | null | undefined>>,
  ): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(sheetName);
    sheet.columns = columns.map((c) => ({
      header: c.header,
      key: c.key,
      width: c.width ?? 22,
    }));

    for (const row of rows) {
      sheet.addRow(row);
    }

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true };

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  async buildPdfBuffer(params: {
    title: string;
    subtitle?: string;
    sections: Array<{
      heading: string;
      lines: string[];
    }>;
  }): Promise<Buffer> {
    const pdfModule = (await import('pdfkit')) as {
      default?: typeof import('pdfkit');
    } & typeof import('pdfkit');
    const PDFDocument = pdfModule.default ?? pdfModule;

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 48, size: 'A4' });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err: Error) => reject(err));

      doc.fontSize(18).text(params.title, { align: 'left' });
      if (params.subtitle) {
        doc.moveDown(0.3).fontSize(10).text(params.subtitle);
      }
      doc.moveDown(1);

      for (const section of params.sections) {
        doc.fontSize(13).text(section.heading, { underline: true });
        doc.moveDown(0.3);
        doc.fontSize(10);
        for (const line of section.lines) {
          doc.text(line);
        }
        doc.moveDown(0.8);
      }

      doc.end();
    });
  }
}
