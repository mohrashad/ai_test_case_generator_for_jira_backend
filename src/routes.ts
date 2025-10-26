import path from 'path';
import ExcelJS from 'exceljs';
import passport from 'passport';
import PDFDocument from 'pdfkit';
import { appConfig } from './config';
import { json2csv } from 'json-2-csv';
import { JiraService } from './jiraService';
import { TestCase, JiraIssue } from './types';
import { generateTestCases } from './grokService';
import express, { Request, Response } from 'express';
import { generateTestCasesOpenAI } from './openai.service';
import { Document, Packer, Paragraph, Table, TableCell, TableRow, WidthType } from 'docx';

const router = express.Router();
router.get('/auth/jira', passport.authenticate('jira'));
router.get('/auth/jira/callback', passport.authenticate('jira', { failureRedirect: '/' }), (req: Request, res: Response) => {
  res.redirect('http://localhost:4173/generator');
});

router.get('/check-auth', (req: Request, res: Response) => {
  if (req.user) {
    res.json({ authenticated: true });
  } else {
    res.json({ authenticated: false });
  }
});

router.use((req: Request, res: Response, next) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  next();
});

router.get('/projects', async (req: Request, res: Response) => {
  const { accessToken, cloudId } = req.user as { accessToken: string; cloudId: string };
  const service = new JiraService(accessToken, cloudId);
  const projects = await service.getProjects();
  res.json(projects);
});

router.get('/issue-types/:projectId', async (req: Request, res: Response) => {
  const { accessToken, cloudId } = req.user as { accessToken: string; cloudId: string };
  const service = new JiraService(accessToken, cloudId);
  const issueTypes = await service.getIssueTypes(req.params.projectId);
  res.json(issueTypes);
});

router.get('/boards/:projectId', async (req: Request, res: Response) => {
  const { accessToken, cloudId } = req.user as { accessToken: string; cloudId: string };
  const service = new JiraService(accessToken, cloudId);
  try {
    const boards = await service.getBoards(req.params.projectId);
    res.json(boards);
  } catch (error) {
    console.error(error);

    res.status(500).json({ error: 'Failed to fetch boards' });
  }
});

router.get('/sprints/:boardId', async (req: Request, res: Response) => {
  const { accessToken, cloudId } = req.user as { accessToken: string; cloudId: string };
  const service = new JiraService(accessToken, cloudId);
  try {
    const state = req.query.state as string | undefined;
    const sprints = await service.getSprints(parseInt(req.params.boardId), state);
    res.json(sprints);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch sprints', details: error.message });
  }
});

router.get('/priorities', async (req: Request, res: Response) => {
  const { accessToken, cloudId } = req.user as { accessToken: string; cloudId: string };
  const service = new JiraService(accessToken, cloudId);
  try {
    const priorities = await service.getPriorities();
    res.json(priorities);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch priorities', details: error.message });
  }
});

router.post('/generate', async (req: Request<{ jql: string; model?: string }>, res: Response) => {
  const { accessToken, cloudId } = req.user as { accessToken: string; cloudId: string };
  const service = new JiraService(accessToken, cloudId);
  try {
    const issues: JiraIssue[] = await service.searchIssues(req.body.jql);
    const model = req.body.model || appConfig.defaultModel;
    const testCases = await generateTestCases(
      issues.map((i) => ({
        summary: i.fields.summary,
        description: i.fields.description || '',
        issueType: i.fields.issuetype?.name || '',
        sprint: i.fields.sprint?.name || '',
        priority: i.fields.priority?.name || '',
        key: i.key,
      })),
      model
    );
    res.json(testCases);
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ error: error.message });
  };
});

router.post('/export', async (req: Request<{ testCases: TestCase[]; format?: 'json' | 'csv' | 'xlsx' | 'docx' | 'pdf' }>, res: Response) => {
  const { testCases, format = appConfig.defaultExportFormat } = req.body;
  try {
    if (format === 'json') {
      res.header('Content-Type', 'application/json').json(testCases);
    } else if (format === 'csv') {
      const csv = json2csv(testCases);
      res.header('Content-Type', 'text/csv').header('Content-Disposition', 'attachment; filename="test-cases.csv"').send(csv);
    } else if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('اختبارات الحالة');
      worksheet.columns = [
        { header: 'معرف حالة الاختبار', key: 'testCaseId', width: 20 },
        { header: 'مفتاح المشكلة', key: 'issueKey', width: 15 },
        { header: 'خطوة الاختبار', key: 'testStep', width: 40 },
        { header: 'النتيجة المتوقعة', key: 'expectedResult', width: 40 },
        { header: 'الأولوية', key: 'priority', width: 15 },
      ];
      worksheet.getRow(1).font = { bold: true, name: 'Amiri', size: 12 };
      worksheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };
      testCases.forEach((tc: TestCase) => {
        worksheet.addRow({
          testCaseId: tc.testCaseId,
          issueKey: tc.issueKey,
          testStep: tc.testStep,
          expectedResult: tc.expectedResult,
          priority: tc.priority,
        });
      });
      worksheet.eachRow((row, rowNumber) => {
        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' },
          };
          cell.font = { name: 'Amiri', size: 11 };
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        });
      });
      const buffer = await workbook.xlsx.writeBuffer();
      res.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        .header('Content-Disposition', 'attachment; filename="test-cases.xlsx"')
        .send(buffer);
    } else if (format === 'docx') {
      const doc = new Document({
        sections: [{
          children: [
            new Paragraph({
              text: 'اختبارات الحالة',
              heading: 'Heading1',
              alignment: 'center',
            }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    new TableCell({ children: [new Paragraph({ text: 'معرف حالة الاختبار', })], }),
                    new TableCell({ children: [new Paragraph({ text: 'مفتاح المشكلة', })], }),
                    new TableCell({ children: [new Paragraph({ text: 'خطوة الاختبار', })], }),
                    new TableCell({ children: [new Paragraph({ text: 'النتيجة المتوقعة', })], }),
                    new TableCell({ children: [new Paragraph({ text: 'الأولوية', })], }),
                  ],
                }),
                ...testCases.map(
                  (tc: { testCaseId: any; issueKey: any; testStep: any; expectedResult: any; priority: any; }) =>
                    new TableRow({
                      children: [
                        new TableCell({ children: [new Paragraph(tc.testCaseId)] }),
                        new TableCell({ children: [new Paragraph(tc.issueKey)] }),
                        new TableCell({ children: [new Paragraph(tc.testStep)] }),
                        new TableCell({ children: [new Paragraph(tc.expectedResult)] }),
                        new TableCell({ children: [new Paragraph(tc.priority)] }),
                      ],
                    })
                ),
              ],
            }),
          ],
        }],
      });
      const buffer = await Packer.toBuffer(doc);
      res.header('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
        .header('Content-Disposition', 'attachment; filename="test-cases.docx"')
        .send(buffer);
    } else if (format === 'pdf') {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      res.header('Content-Type', 'application/pdf')
        .header('Content-Disposition', 'attachment; filename="test-cases.pdf"');
      doc.pipe(res);

      // خط Amiri
      const fontPath = path.join(__dirname, '../fonts/Amiri-Regular.ttf');
      doc.registerFont('Amiri', fontPath);
      doc.font('Amiri');

      // عنوان
      doc.fontSize(18).text('اختبارات الحالة', { align: 'center' });
      doc.moveDown(1.5);

      const separator = '-'.repeat(55);

      testCases.forEach((tc: TestCase, idx: number) => {
        if (idx > 0) doc.moveDown(0.5);
        doc.fontSize(12)
          .text(separator)
          .text(`معرف حالة الاختبار : ${tc.testCaseId}`)
          .text(`مفتاح المشكلة      : ${tc.issueKey}`)
          .text(`خطوة الاختبار      : ${tc.testStep}`)
          .text(`النتيجة المتوقعة   : ${tc.expectedResult}`)
          .text(`الأولوية           : ${tc.priority}`)
          .text(separator);
      });

      doc.end();
    } else {
      res.status(400).json({ error: 'Invalid export format' });
    }
  } catch (error: any) {
    console.error(error);

    res.status(500).json({ error: `Failed to export test cases: ${error.message}` });
  }
});

export default router;