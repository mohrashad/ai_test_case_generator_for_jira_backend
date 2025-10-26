import OpenAI from 'openai';
import { TestCase } from './types';
import { appConfig } from './config';
import dotenv from 'dotenv';

dotenv.config();

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function generateTestCasesOpenAI(
  issues: { summary: string; description: string; issueType: string; sprint: string; priority: string; key: string }[],
  model: string = 'gpt-5'  // Default to efficient model; can be 'gpt-3.5-turbo' or 'gpt-4o'
): Promise<TestCase[]> {
  const testCases: TestCase[] = [];
  let index = 1;
  for (const issue of issues) {
    try {
      const prompt = `
        You are a test case generator for Jira issues. Generate 1-3 test cases for the given issue in a structured JSON format to minimize token usage. Each test case should include:
        - testCaseId: A unique identifier (e.g., "TC-${issue.key}-${index++}").
        - issueKey: The Jira issue key (provided).
        - testStep: A concise description of the test step (max 50 words).
        - expectedResult: The expected outcome (max 50 words).
        - priority: The issue's priority or "Medium" if not specified.
        Return a JSON array, keeping responses short and relevant.
        
        Issue Key: ${issue.key}
        Summary: ${issue.summary}
        Description: ${issue.description || 'No description provided'}
        Issue Type: ${issue.issueType}
        Sprint: ${issue.sprint || 'None'}
        Priority: ${issue.priority || 'Medium'}
        
        Example output:
        [
          {
            "testCaseId": "TC-ISSUEKEY-1",
            "issueKey": "ISSUEKEY",
            "testStep": "Short step description",
            "expectedResult": "Short expected outcome",
            "priority": "High"
          }
        ]
      `;
      const response = await openai.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: 'You are a test case generator that responds in structured JSON.' },
          { role: 'user', content: prompt },
        ],
        temperature: appConfig.temperature,
        max_tokens: 512,  // Efficient limit
      });

      const generated = response.choices[0].message.content || '';
      let parsedTestCases;
      try {
        parsedTestCases = JSON.parse(generated);
      } catch (parseError) {
        console.error('JSON parse error for issue', issue.key, parseError);
        parsedTestCases = [];
      }

      testCases.push(
        ...parsedTestCases.map((tc: any, index: number) => ({
          testCaseId: tc.testCaseId || `TC-${issue.key}-${index + 1}`,
          issueKey: tc.issueKey || issue.key,
          testStep: tc.testStep || 'Placeholder test step',
          expectedResult: tc.expectedResult || 'Placeholder result',
          priority: tc.priority || issue.priority || 'Medium',
        }))
      );
    } catch (error) {
      console.error('OpenAI API error for issue', issue.key, error);
      testCases.push({
        testCaseId: `TC-${issue.key}-fallback`,
        issueKey: issue.key,
        testStep: `Placeholder test step for: ${issue.summary}`,
        expectedResult: 'Placeholder result',
        priority: issue.priority || 'Medium',
      });
    }
  }
  return testCases;
}